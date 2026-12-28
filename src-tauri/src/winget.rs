//! Talks to winget through its COM API, the way Microsoft's own tools do. No command line, no parsing of tables.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use windows::Win32::System::Com::{CLSCTX, CLSCTX_LOCAL_SERVER, CoCreateInstance};
use windows::core::{GUID, HSTRING, IInspectable, Interface, Ref, Result};
use windows_future::{AsyncOperationProgressHandler, AsyncStatus, IAsyncOperationWithProgress};

use crate::classify::is_system;
use crate::error::{AppError, ErrorCode, Outcome};
use crate::icons::IconSource;
use crate::model::{Details, InstalledApp, JobKind, JobRequest, Scope, SearchHit, SearchResult};
use crate::queue::{Control, Finished, Progress};
use crate::{list, rank};

#[allow(non_snake_case, non_upper_case_globals, non_camel_case_types, dead_code, clippy::all)]
mod api {
    include!(concat!(env!("OUT_DIR"), "/winget.rs"));
}

use api::*;

/// The community catalog every winget knows.
const COMMUNITY: &str = "winget";
const SEARCH_WINDOW: u32 = 300;
const SEARCH_SHOWN: usize = 60;
const PARALLEL: usize = 8;

const PACKAGE_MANAGER: GUID = GUID::from_u128(0xC53A4F16_787E_42A4_B304_29EFFB4BF597);
const FIND_OPTIONS: GUID = GUID::from_u128(0x572DED96_9C60_4526_8F92_EE7D91D38C1A);
const COMPOSITE_OPTIONS: GUID = GUID::from_u128(0x526534B8_7E46_47C8_8416_B1685C327D37);
const MATCH_FILTER: GUID = GUID::from_u128(0xD02C9DAF_99DC_429C_B503_4E504E4AB000);
const INSTALL_OPTIONS: GUID = GUID::from_u128(0x1095F097_EB96_453B_B4E6_1613637F3B14);
const UNINSTALL_OPTIONS: GUID = GUID::from_u128(0xE1D9A11E_9F85_4D87_9C17_2B93143ADB8D);

impl From<windows::core::Error> for AppError {
    fn from(error: windows::core::Error) -> Self {
        Self::from_hresult(error.code().0)
    }
}

fn create<T: Interface>(class: &GUID) -> Result<T> {
    // An app started as administrator only sees the per-user registration of winget with this flag.
    const ALLOW_LOWER_TRUST_REGISTRATION: CLSCTX = CLSCTX(0x0400_0000);
    unsafe {
        CoCreateInstance::<_, IInspectable>(class, None, CLSCTX_LOCAL_SERVER)
            .or_else(|_| CoCreateInstance(class, None, CLSCTX_LOCAL_SERVER | ALLOW_LOWER_TRUST_REGISTRATION))?
            .cast()
    }
}

struct Source {
    id: String,
    name: String,
    reference: PackageCatalogReference,
}

pub struct Winget {
    manager: PackageManager,
}

impl Winget {
    /// Cheap (about 2 ms), and the winget service may restart at any time, so nobody keeps one of these.
    pub fn connect() -> Result<Self> {
        Ok(Self {
            manager: create(&PACKAGE_MANAGER)?,
        })
    }

    pub fn version(&self) -> Option<String> {
        text(self.manager.Version())
    }

    /// The community catalog and what the user or the company added. Not the Microsoft Store, which wants its terms
    /// accepted and the region sent, and nothing marked as "explicit" like the font catalog.
    fn sources(&self) -> Result<Vec<Source>> {
        let catalogs = self.manager.GetPackageCatalogs()?;
        let mut sources = Vec::new();
        for index in 0..catalogs.Size()? {
            let reference = catalogs.GetAt(index)?;
            let info = reference.Info()?;
            let name = info.Name()?.to_string();
            let own = info.Origin()? == PackageCatalogOrigin::User && !info.Explicit().unwrap_or(false);
            if name == COMMUNITY || own {
                // Older versions of winget don't know this property.
                _ = reference.SetAcceptSourceAgreements(true);
                sources.push(Source {
                    id: info.Id()?.to_string(),
                    name,
                    reference,
                });
            }
        }
        if sources.is_empty() {
            let reference = self.manager.GetPredefinedPackageCatalog(PredefinedPackageCatalog::OpenWindowsCatalog)?;
            let info = reference.Info()?;
            sources.push(Source {
                id: info.Id()?.to_string(),
                name: info.Name()?.to_string(),
                reference,
            });
        }
        Ok(sources)
    }

    fn source(&self, name: &str) -> std::result::Result<Source, AppError> {
        self.sources()?
            .into_iter()
            .find(|source| source.name == name)
            .ok_or(AppError::new(ErrorCode::NotFound))
    }

    /// Installed apps combined with the sources. A source that is down must not hide what is installed.
    fn combined(&self, sources: &[Source], behavior: CompositeSearchBehavior) -> std::result::Result<PackageCatalog, AppError> {
        let with = |sources: &[Source]| -> std::result::Result<PackageCatalog, AppError> {
            let options: CreateCompositePackageCatalogOptions = create(&COMPOSITE_OPTIONS)?;
            for source in sources {
                options.Catalogs()?.Append(&source.reference)?;
            }
            options.SetCompositeSearchBehavior(behavior)?;
            open(&self.manager.CreateCompositePackageCatalog(&options)?)
        };
        with(sources).or_else(|error| match sources.iter().position(|source| source.name == COMMUNITY) {
            Some(index) if sources.len() > 1 => with(&sources[index..=index]),
            _ => Err(error),
        })
    }

    pub fn search(&self, query: &str, locale: &str) -> std::result::Result<SearchResult, AppError> {
        let query = query.trim();
        let (mut hits, mut truncated, mut failure) = (Vec::new(), false, None);
        for source in self.sources()? {
            let found = open(&source.reference).and_then(|catalog| {
                let options: FindPackagesOptions = create(&FIND_OPTIONS)?;
                options.Selectors()?.Append(&filter(
                    PackageMatchField::CatalogDefault,
                    PackageFieldMatchOption::ContainsCaseInsensitive,
                    query,
                )?)?;
                options.SetResultLimit(SEARCH_WINDOW)?;
                find(&catalog, &options)
            });
            match found {
                Ok(found) => {
                    truncated |= found.WasLimitExceeded()?;
                    let matches = found.Matches()?;
                    for index in 0..matches.Size()? {
                        let package = matches.GetAt(index)?.CatalogPackage()?;
                        hits.push(SearchHit {
                            id: package.Id()?.to_string(),
                            name: package.Name()?.to_string(),
                            catalog: source.name.clone(),
                        });
                    }
                }
                Err(error) => failure = Some(error),
            }
        }
        if let Some(error) = failure.filter(|_| hits.is_empty()) {
            return Err(error);
        }
        rank::rank(&mut hits, query, locale);
        truncated |= hits.len() > SEARCH_SHOWN;
        hits.truncate(SEARCH_SHOWN);
        Ok(SearchResult { hits, truncated })
    }

    pub fn latest_versions(&self, hits: &[SearchHit]) -> std::result::Result<HashMap<String, String>, AppError> {
        let mut versions = HashMap::new();
        for source in self.sources()? {
            let ids: Vec<_> = hits.iter().filter(|hit| hit.catalog == source.name).map(|hit| hit.id.as_str()).collect();
            if ids.is_empty() {
                continue;
            }
            let catalog = open(&source.reference)?;
            let found = parallel(&ids, |id| {
                let version = by_id(&catalog, id).ok()??.AvailableVersions().ok()?.GetAt(0).ok()?;
                Some((id.to_string(), version.Version().ok()?.to_string()))
            });
            versions.extend(found.into_iter().flatten());
        }
        Ok(versions)
    }

    pub fn installed(&self) -> std::result::Result<Vec<(InstalledApp, IconSource)>, AppError> {
        let sources = self.sources()?;
        let catalog = self.combined(&sources, CompositeSearchBehavior::LocalCatalogs)?;
        let matches = find(&catalog, &create(&FIND_OPTIONS)?)?.Matches()?;
        let packages = (0..matches.Size()?)
            .map(|index| matches.GetAt(index)?.CatalogPackage())
            .collect::<Result<Vec<_>>>()?;
        let apps = parallel(&packages, |package| installed_app(package, &sources).ok());
        Ok(apps.into_iter().flatten().collect())
    }

    /// The catalog winget downloaded may be some hours old; this fetches the newest one.
    pub fn refresh(&self) -> std::result::Result<(), AppError> {
        for source in self.sources()? {
            // Not every version of winget can do this. Then it updates the catalog by itself when it is connected.
            if let Ok(operation) = source.reference.RefreshPackageCatalogAsync() {
                let result = wait(&operation, Duration::from_secs(60), || {})?;
                let error = result.ExtendedErrorCode()?;
                if source.name == COMMUNITY && error.is_err() {
                    return Err(AppError::from_hresult(error.0));
                }
            }
        }
        Ok(())
    }

    /// The package as winget sees it on this PC: what is installed, and what the source offers.
    fn package(&self, id: &str, catalog: Option<&str>) -> std::result::Result<CatalogPackage, AppError> {
        let (sources, behavior) = match catalog {
            Some(name) => (vec![self.source(name)?], CompositeSearchBehavior::RemotePackagesFromAllCatalogs),
            None => (self.sources()?, CompositeSearchBehavior::LocalCatalogs),
        };
        by_id(&self.combined(&sources, behavior)?, id)?.ok_or(AppError::new(ErrorCode::NotFound))
    }

    fn installed_package(&self, id: &str) -> std::result::Result<Option<CatalogPackage>, AppError> {
        by_id(&self.combined(&self.sources()?, CompositeSearchBehavior::LocalCatalogs)?, id)
    }

    pub fn details(&self, id: &str, catalog: Option<&str>, locale: &str) -> std::result::Result<Details, AppError> {
        let package = self.package(id, catalog)?;
        let installed = package.InstalledVersion().ok();
        let mut details = Details {
            id: package.Id()?.to_string(),
            name: package.Name()?.to_string(),
            catalog: catalog.map(Into::into),
            installed: installed.as_ref().and_then(|version| known(version.Version())),
            update: package.IsUpdateAvailable().unwrap_or(false),
            versions: versions(&package)?
                .into_iter()
                .map(|version| version.Version().map(|version| version.to_string()))
                .collect::<Result<_>>()?,
            ..Details::default()
        };
        details.latest = details.versions.first().cloned();
        if let Some(installed) = &installed {
            details.publisher = publisher(installed);
            details.installer_type = text(installed.GetMetadata(PackageVersionMetadataField::InstallerType));
            details.scope = scope(installed);
        }
        let Ok(newest) = package.DefaultInstallVersion() else { return Ok(details) };
        if let Ok(about) = newest
            .GetCatalogPackageMetadata2(&HSTRING::from(locale))
            .or_else(|_| newest.GetCatalogPackageMetadata())
        {
            details.name = text(about.PackageName()).unwrap_or(details.name);
            details.publisher = text(about.Publisher()).or(details.publisher);
            details.publisher_url = text(about.PublisherUrl());
            details.description = text(about.Description()).or_else(|| text(about.ShortDescription()));
            details.homepage = text(about.PackageUrl());
            details.support_url = text(about.PublisherSupportUrl());
            details.privacy_url = text(about.PrivacyUrl());
            details.license = text(about.License());
            details.license_url = text(about.LicenseUrl());
            details.release_notes = text(about.ReleaseNotes());
            details.release_notes_url = text(about.ReleaseNotesUrl());
            if let Ok(tags) = about.Tags() {
                details.tags = (0..tags.Size()?).filter_map(|index| text(tags.GetAt(index))).collect();
            }
        }
        if let Ok(installer) = create(&INSTALL_OPTIONS).and_then(|options: InstallOptions| newest.GetApplicableInstaller(&options)) {
            details.installer_type = Some(installer_name(installer.InstallerType()?).into());
            let machine = installer.Scope()? == PackageInstallerScope::System;
            details.scope = details.scope.or(match installer.Scope()? {
                PackageInstallerScope::User => Some(Scope::User),
                PackageInstallerScope::System => Some(Scope::Machine),
                _ => None,
            });
            details.elevation = match installer.ElevationRequirement().unwrap_or_default() {
                ElevationRequirement::ElevationRequired | ElevationRequirement::ElevatesSelf => true,
                ElevationRequirement::ElevationProhibited => false,
                _ => machine,
            };
        }
        Ok(details)
    }

    fn execute(&self, request: &JobRequest, control: &Control, log: &HSTRING) -> std::result::Result<Outcome, AppError> {
        let progress: Arc<Mutex<Option<Progress>>> = Arc::default();
        let report = || {
            if let Some(progress) = progress.lock().ok().and_then(|mut progress| progress.take()) {
                control.report(progress);
            }
        };
        if request.kind == JobKind::Uninstall {
            let package = self.installed_package(&request.id)?.ok_or(AppError::new(ErrorCode::NotFound))?;
            let options: UninstallOptions = create(&UNINSTALL_OPTIONS)?;
            options.SetPackageUninstallMode(PackageUninstallMode::Silent)?;
            options.SetLogOutputPath(log)?;
            let result = wait(&self.manager.UninstallPackageAsync(&package, &options)?, Duration::MAX, || {})?;
            let ok = result.Status()? == UninstallResultStatus::Ok;
            return Ok(Outcome::of(
                ok,
                result.ExtendedErrorCode()?.0,
                result.UninstallerErrorCode()?,
                result.RebootRequired()?,
            ));
        }

        let package = match request.kind {
            JobKind::Upgrade => self.installed_package(&request.id)?.ok_or(AppError::new(ErrorCode::NotFound))?,
            _ => self.package(&request.id, Some(request.catalog.as_deref().unwrap_or(COMMUNITY)))?,
        };
        let options: InstallOptions = create(&INSTALL_OPTIONS)?;
        options.SetPackageInstallMode(PackageInstallMode::Silent)?;
        options.SetAcceptPackageAgreements(true)?;
        options.SetLogOutputPath(log)?;
        if let Some(wanted) = &request.version {
            let version = versions(&package)?
                .into_iter()
                .find(|version| version.Version().is_ok_and(|version| version == wanted.as_str()));
            options.SetPackageVersionId(&version.ok_or(AppError::new(ErrorCode::NotFound))?)?;
        }
        let operation = match request.kind {
            JobKind::Upgrade => {
                _ = options.SetAllowUpgradeToUnknownVersion(true);
                self.manager.UpgradePackageAsync(&package, &options)?
            }
            _ => self.manager.InstallPackageAsync(&package, &options)?,
        };
        let latest = progress.clone();
        operation.SetProgress(&AsyncOperationProgressHandler::new(move |_, update: Ref<InstallProgress>| {
            if let Ok(mut latest) = latest.lock() {
                *latest = Some(install_progress(&update));
            }
            Ok(())
        }))?;
        let mut cancelled = false;
        let result = wait(&operation, Duration::MAX, || {
            report();
            if control.cancelled() && !cancelled {
                cancelled = true;
                _ = operation.Cancel();
            }
        })?;
        let ok = result.Status()? == InstallResultStatus::Ok;
        Ok(Outcome::of(
            ok,
            result.ExtendedErrorCode()?.0,
            result.InstallerErrorCode()?,
            result.RebootRequired()?,
        ))
    }

    /// `winget export` for the apps a person would call apps.
    pub fn export(&self) -> std::result::Result<list::AppList, AppError> {
        let apps = self.installed()?;
        let mut sources = Vec::new();
        for source in self.sources()? {
            let mut ids: Vec<_> = apps
                .iter()
                .map(|(app, _)| app)
                .filter(|app| !app.system && app.catalog.as_ref() == Some(&source.name))
                .map(|app| &app.id)
                .collect();
            ids.sort();
            ids.dedup();
            let info = source.reference.Info()?;
            sources.push(list::Source {
                packages: ids
                    .into_iter()
                    .map(|id| list::Package {
                        package_identifier: id.clone(),
                    })
                    .collect(),
                source_details: list::SourceDetails {
                    argument: info.Argument()?.to_string(),
                    identifier: source.id,
                    name: source.name,
                    r#type: info.Type()?.to_string(),
                },
            });
        }
        sources.retain(|source| !source.packages.is_empty());
        Ok(list::AppList {
            schema: list::SCHEMA.into(),
            creation_date: String::new(),
            sources,
            win_get_version: self.version().unwrap_or_default(),
        })
    }

    /// Which of these ids exist, with their proper spelling and name.
    pub fn look_up(&self, ids: &[(String, String)]) -> std::result::Result<Vec<Option<SearchHit>>, AppError> {
        let sources = self.sources()?;
        let mut catalogs = HashMap::new();
        for source in &sources {
            if ids.iter().any(|(_, name)| *name == source.name) {
                catalogs.insert(source.name.as_str(), open(&source.reference)?);
            }
        }
        Ok(parallel(ids, |(id, source)| {
            let package = by_id(catalogs.get(source.as_str())?, id).ok()??;
            Some(SearchHit {
                id: package.Id().ok()?.to_string(),
                name: package.Name().ok()?.to_string(),
                catalog: source.clone(),
            })
        }))
    }
}

/// Runs one job and tells how it ended.
pub fn run(request: &JobRequest, control: &Control, log: PathBuf) -> Finished {
    let attempt = || Winget::connect()?.execute(request, control, &HSTRING::from(log.as_path()));
    let outcome = attempt().unwrap_or_else(|error| match &error.detail {
        // The refused administrator prompt and our own cancel arrive as an error of the call.
        Some(detail) if detail == "0x800704C7" => Outcome::Cancelled,
        _ if error.code == ErrorCode::ConnectionLost => after_lost_connection(request, error),
        _ => Outcome::Failed(error),
    });
    Finished {
        outcome,
        log: log.exists().then_some(log),
    }
}

/// winget stops in the middle of a job when it updates itself. The job went on, so look at what became of it.
fn after_lost_connection(request: &JobRequest, error: AppError) -> Outcome {
    let start = Instant::now();
    while start.elapsed() < Duration::from_secs(60) {
        std::thread::sleep(Duration::from_secs(3));
        let Ok(found) = Winget::connect()
            .map_err(AppError::from)
            .and_then(|winget| winget.installed_package(&request.id))
        else {
            continue;
        };
        let done = match (request.kind, found) {
            (JobKind::Uninstall, found) => found.is_none(),
            (JobKind::Install, found) => found.is_some(),
            (JobKind::Upgrade, Some(package)) => !package.IsUpdateAvailable().unwrap_or(true),
            (JobKind::Upgrade, None) => false,
        };
        if done {
            return Outcome::Done { reboot: false };
        }
    }
    Outcome::Failed(error)
}

fn open(reference: &PackageCatalogReference) -> std::result::Result<PackageCatalog, AppError> {
    let result = reference.Connect()?;
    match result.Status()? {
        ConnectResultStatus::Ok => Ok(result.PackageCatalog()?),
        // Without a catalog the first connection downloads it, so the usual reason is a missing connection.
        status => Err(match result.ExtendedErrorCode() {
            Ok(error) if error.is_err() => AppError::from_hresult(error.0),
            _ => AppError::unknown(format!("connect {}", status.0)),
        }),
    }
}

fn find(catalog: &PackageCatalog, options: &FindPackagesOptions) -> std::result::Result<FindPackagesResult, AppError> {
    let found = catalog.FindPackages(options)?;
    match found.Status()? {
        FindPackagesResultStatus::Ok => Ok(found),
        status => Err(match found.ExtendedErrorCode() {
            Ok(error) if error.is_err() => AppError::from_hresult(error.0),
            _ => AppError::unknown(format!("find {}", status.0)),
        }),
    }
}

fn filter(field: PackageMatchField, option: PackageFieldMatchOption, value: &str) -> Result<PackageMatchFilter> {
    let filter: PackageMatchFilter = create(&MATCH_FILTER)?;
    filter.SetField(field)?;
    filter.SetOption(option)?;
    filter.SetValue(&HSTRING::from(value))?;
    Ok(filter)
}

fn by_id(catalog: &PackageCatalog, id: &str) -> std::result::Result<Option<CatalogPackage>, AppError> {
    let options: FindPackagesOptions = create(&FIND_OPTIONS)?;
    options
        .Selectors()?
        .Append(&filter(PackageMatchField::Id, PackageFieldMatchOption::EqualsCaseInsensitive, id)?)?;
    let matches = find(catalog, &options)?.Matches()?;
    Ok(if matches.Size()? == 0 {
        None
    } else {
        Some(matches.GetAt(0)?.CatalogPackage()?)
    })
}

fn versions(package: &CatalogPackage) -> Result<Vec<PackageVersionId>> {
    let versions = package.AvailableVersions()?;
    (0..versions.Size()?).map(|index| versions.GetAt(index)).collect()
}

fn installed_app(package: &CatalogPackage, sources: &[Source]) -> Result<(InstalledApp, IconSource)> {
    let installed = package.InstalledVersion()?;
    let id = package.Id()?.to_string();
    let available = package.AvailableVersions()?;
    let catalog = if available.Size()? > 0 {
        text(available.GetAt(0)?.PackageCatalogId())
    } else {
        None
    };
    let update = package
        .IsUpdateAvailable()?
        .then(|| package.DefaultInstallVersion().ok().and_then(|version| text(version.Version())))
        .flatten();
    let icon = IconSource::new(strings(installed.PackageFamilyNames()), strings(installed.ProductCodes()));
    let app = InstalledApp {
        system: is_system(&id),
        name: package.Name()?.to_string(),
        publisher: publisher(&installed),
        version: known(installed.Version()),
        update,
        catalog: catalog
            .and_then(|id| sources.iter().find(|source| source.id == id))
            .map(|source| source.name.clone()),
        scope: scope(&installed),
        id,
    };
    Ok((app, icon))
}

fn publisher(installed: &PackageVersionInfo) -> Option<String> {
    let display = text(installed.GetMetadata(PackageVersionMetadataField::PublisherDisplayName));
    display.or_else(|| text(installed.Publisher())).filter(|name| !name.starts_with("CN="))
}

fn scope(installed: &PackageVersionInfo) -> Option<Scope> {
    match text(installed.GetMetadata(PackageVersionMetadataField::InstalledScope))?.as_str() {
        "User" => Some(Scope::User),
        "System" | "Machine" => Some(Scope::Machine),
        _ => None,
    }
}

fn installer_name(kind: PackageInstallerType) -> &'static str {
    match kind {
        PackageInstallerType::Inno => "Inno Setup",
        PackageInstallerType::Wix | PackageInstallerType::Msi => "MSI",
        PackageInstallerType::Nullsoft => "NSIS",
        PackageInstallerType::Zip => "ZIP",
        PackageInstallerType::Msix => "MSIX",
        PackageInstallerType::Burn => "Burn",
        PackageInstallerType::MSStore => "Microsoft Store",
        PackageInstallerType::Portable => "Portable",
        PackageInstallerType::Font => "Font",
        _ => "EXE",
    }
}

fn install_progress(update: &InstallProgress) -> Progress {
    let working = !matches!(update.State, PackageInstallProgressState::Queued | PackageInstallProgressState::Downloading);
    if working {
        // Most installers only know 0 and 1.
        return Progress {
            working,
            fraction: Some(update.InstallationProgress).filter(|done| *done > 0.0 && *done < 1.0),
            bytes: None,
        };
    }
    let bytes = (update.BytesRequired > 0).then_some((update.BytesDownloaded, update.BytesRequired));
    Progress {
        working,
        fraction: bytes.map(|(done, total)| done as f64 / total as f64),
        bytes,
    }
}

fn text(value: Result<HSTRING>) -> Option<String> {
    value.ok().map(|value| value.to_string().trim().to_owned()).filter(|value| !value.is_empty())
}

fn known(version: Result<HSTRING>) -> Option<String> {
    text(version).filter(|version| version != "Unknown")
}

fn strings(list: Result<windows_collections::IVectorView<HSTRING>>) -> Vec<String> {
    let Ok(list) = list else { return Vec::new() };
    (0..list.Size().unwrap_or(0)).filter_map(|index| text(list.GetAt(index))).collect()
}

/// Asks winget several things at once: it answers each from a file it may have to download first.
fn parallel<T: Sync, R: Send>(items: &[T], work: impl Fn(&T) -> R + Sync) -> Vec<R> {
    let next = AtomicUsize::new(0);
    let mut results: Vec<(usize, R)> = std::thread::scope(|scope| {
        let workers: Vec<_> = (0..PARALLEL.min(items.len()))
            .map(|_| {
                scope.spawn(|| {
                    let mut mine = Vec::new();
                    loop {
                        let index = next.fetch_add(1, Ordering::Relaxed);
                        let Some(item) = items.get(index) else { break };
                        mine.push((index, work(item)));
                    }
                    mine
                })
            })
            .collect();
        workers.into_iter().flat_map(|worker| worker.join().unwrap_or_default()).collect()
    });
    results.sort_by_key(|(index, _)| *index);
    results.into_iter().map(|(_, result)| result).collect()
}

/// Waits for winget and calls `tick` ten times a second.
fn wait<T, P>(operation: &IAsyncOperationWithProgress<T, P>, limit: Duration, mut tick: impl FnMut()) -> Result<T>
where
    T: windows::core::RuntimeType + 'static,
    P: windows::core::RuntimeType + 'static,
{
    let start = Instant::now();
    while operation.Status()? == AsyncStatus::Started {
        if start.elapsed() > limit {
            _ = operation.Cancel();
            break;
        }
        std::thread::sleep(Duration::from_millis(100));
        tick();
    }
    operation.GetResults()
}
