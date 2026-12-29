//! Talks to winget through its COM API, the way Microsoft's own tools do. No command line, no parsing of tables.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use windows::Win32::Foundation::{ERROR_CANCELLED, ERROR_FILE_NOT_FOUND};
use windows::Win32::System::Com::{CLSCTX, CLSCTX_LOCAL_SERVER, CoCreateInstance};
use windows::Win32::System::Registry::{HKEY, HKEY_CURRENT_USER, KEY_READ, RegCloseKey, RegOpenKeyExW};
use windows::core::{GUID, HSTRING, IInspectable, Interface, Ref, Result};
use windows_future::{AsyncOperationProgressHandler, AsyncStatus, IAsyncOperationWithProgress};

use crate::classify::is_system;
use crate::error::{AppError, ErrorCode, Outcome, connection_lost};
use crate::icons::IconSource;
use crate::model::{Details, InstalledApp, JobKind, JobRequest, Scope, SearchHit, SearchResult};
use crate::queue::{Control, Finished, Progress, Wish};
use crate::{list, rank};

#[allow(non_snake_case, non_upper_case_globals, non_camel_case_types, dead_code, clippy::all)]
mod api {
    include!(concat!(env!("OUT_DIR"), "/winget.rs"));
}

use api::*;

/// This app in winget's catalog. It updates itself, and its installer closes it: the jobs after it would never run.
pub const OURSELVES: &str = "Codext.WingetGUI";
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
    let object = unsafe { CoCreateInstance::<_, IInspectable>(class, None, CLSCTX_LOCAL_SERVER) };
    object
        .or_else(|error| if planted(class) { Err(error) } else { create_as_administrator(class) })?
        .cast()
}

/// winget is registered per user, and an app started as administrator only sees that with this flag.
fn create_as_administrator(class: &GUID) -> Result<IInspectable> {
    const ALLOW_LOWER_TRUST_REGISTRATION: CLSCTX = CLSCTX(0x0400_0000);
    unsafe { CoCreateInstance(class, None, CLSCTX_LOCAL_SERVER | ALLOW_LOWER_TRUST_REGISTRATION) }
}

/// Any program of the user could register its own class under winget's id and get administrator rights through the flag
/// above. The real winget is registered as a Windows package, never here.
fn planted(class: &GUID) -> bool {
    let key = HSTRING::from(format!(r"Software\Classes\CLSID\{{{class:?}}}"));
    let mut handle = HKEY::default();
    let opened = unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, &key, None, KEY_READ, &mut handle) };
    if opened.is_ok() {
        _ = unsafe { RegCloseKey(handle) };
    }
    opened != ERROR_FILE_NOT_FOUND
}

type Answer<T> = std::result::Result<T, AppError>;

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

    fn source(&self, name: &str) -> Answer<Source> {
        self.sources()?
            .into_iter()
            .find(|source| source.name == name)
            .ok_or(AppError::new(ErrorCode::NotFound))
    }

    fn combined(&self, sources: &[&Source], behavior: CompositeSearchBehavior) -> Answer<PackageCatalog> {
        let options: CreateCompositePackageCatalogOptions = create(&COMPOSITE_OPTIONS)?;
        for source in sources {
            options.Catalogs()?.Append(&source.reference)?;
        }
        options.SetCompositeSearchBehavior(behavior)?;
        open(&self.manager.CreateCompositePackageCatalog(&options)?)
    }

    /// What is installed, combined with the sources that can be reached: one that is down, or no internet at all, must
    /// not hide the apps on this PC. The second value is false when a source is missing.
    fn local(&self, sources: &[Source]) -> Answer<(PackageCatalog, bool)> {
        if let Ok(catalog) = self.combined(&sources.iter().collect::<Vec<_>>(), CompositeSearchBehavior::LocalCatalogs) {
            return Ok((catalog, true));
        }
        let reachable: Vec<_> = sources.iter().filter(|source| open(&source.reference).is_ok()).collect();
        if let Some(catalog) = (!reachable.is_empty())
            .then(|| self.combined(&reachable, CompositeSearchBehavior::LocalCatalogs))
            .and_then(|catalog| catalog.ok())
        {
            return Ok((catalog, false));
        }
        Ok((self.only_local()?, false))
    }

    /// Windows' own list, without knowing which of the apps winget could update.
    fn only_local(&self) -> Answer<PackageCatalog> {
        open(&self.manager.GetLocalPackageCatalog(LocalPackageCatalog::InstalledPackages)?)
    }

    pub fn search(&self, query: &str, locale: &str) -> Answer<SearchResult> {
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

    pub fn latest_versions(&self, hits: &[SearchHit]) -> Answer<HashMap<String, String>> {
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

    /// The apps, and whether winget could look for all of their updates.
    pub fn installed(&self) -> Answer<(Vec<(InstalledApp, IconSource)>, bool)> {
        let sources = self.sources()?;
        let (catalog, reached) = self.local(&sources)?;
        let everything: FindPackagesOptions = create(&FIND_OPTIONS)?;
        let (found, reached) = match find(&catalog, &everything) {
            // Without internet winget can't match the apps with its catalog, unless it did so before.
            Err(error) if error.code != ErrorCode::ConnectionLost => (find(&self.only_local()?, &everything)?, false),
            found => (found?, reached),
        };
        let matches = found.Matches()?;
        let packages = (0..matches.Size()?)
            .map(|index| matches.GetAt(index)?.CatalogPackage())
            .collect::<Result<Vec<_>>>()?;
        let complete = AtomicBool::new(reached);
        let mut apps = Vec::with_capacity(packages.len());
        for app in parallel(&packages, |package| installed_app(package, &sources, &complete)) {
            match app {
                Ok(app) => apps.push(app),
                // Half a list would look like uninstalled apps.
                Err(error) if connection_lost(error.code().0) => return Err(error.into()),
                Err(_) => complete.store(false, Ordering::Relaxed),
            }
        }
        Ok((apps, complete.into_inner()))
    }

    /// The catalog winget downloaded may be some hours old; this fetches the newest one.
    pub fn refresh(&self) -> Answer<()> {
        for source in self.sources()? {
            // Not every version of winget can do this. Then it updates the catalog by itself when it is connected.
            let Ok(operation) = source.reference.RefreshPackageCatalogAsync() else {
                continue;
            };
            let refreshed = wait(&operation, Duration::from_secs(60), || false).and_then(|result| result.ExtendedErrorCode()?.ok());
            if source.name == COMMUNITY {
                refreshed?;
            }
        }
        Ok(())
    }

    /// The package as winget sees it on this PC: what is installed, and what the source offers.
    fn package(&self, id: &str, catalog: Option<&str>) -> Answer<CatalogPackage> {
        let package = match catalog {
            Some(name) => by_id(
                &self.combined(&[&self.source(name)?], CompositeSearchBehavior::RemotePackagesFromAllCatalogs)?,
                id,
            )?,
            None => self.installed_package(id)?,
        };
        package.ok_or(AppError::new(ErrorCode::NotFound))
    }

    /// `None` only when winget is sure that the app isn't there.
    fn installed_package(&self, id: &str) -> Answer<Option<CatalogPackage>> {
        let (catalog, reached) = self.local(&self.sources()?)?;
        let failure = match by_id(&catalog, id) {
            Ok(None) if !reached => AppError::new(ErrorCode::NoNetwork),
            Err(error) if error.code != ErrorCode::ConnectionLost => error,
            found => return found,
        };
        // Windows' own list has its own ids, so it knows nothing about an app it doesn't find under winget's.
        let found = by_id(&self.only_local()?, id)?;
        let from_windows = [r"ARP\", r"MSIX\"].iter().any(|prefix| id.starts_with(prefix));
        if found.is_some() || from_windows { Ok(found) } else { Err(failure) }
    }

    pub fn details(&self, id: &str, catalog: Option<&str>, locale: &str) -> Answer<Details> {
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

    fn execute(&self, request: &JobRequest, control: &Control, log: &HSTRING, started: &mut Option<Started>) -> Answer<Outcome> {
        let package = match request.kind {
            JobKind::Install => self.package(&request.id, Some(request.catalog.as_deref().unwrap_or(COMMUNITY)))?,
            _ => self.package(&request.id, None)?,
        };
        let now = Started {
            version: installed_version(&package),
        };
        // The install mode stays winget's default, which shows progress at most. "Silent" sounds right, but then Windows
        // Installer packages can't ask for administrator rights and fail with 1603.

        if request.kind == JobKind::Uninstall {
            let options: UninstallOptions = create(&UNINSTALL_OPTIONS)?;
            options.SetLogOutputPath(log)?;
            *started = Some(now);
            let operation = self.manager.UninstallPackageAsync(&package, &options)?;
            let result = wait(&operation, Duration::MAX, || control.wish() == Wish::StopWaiting)?;
            let ok = result.Status()? == UninstallResultStatus::Ok;
            return Ok(Outcome::of(
                ok,
                result.ExtendedErrorCode()?.0,
                result.UninstallerErrorCode()?,
                result.RebootRequired()?,
            ));
        }

        let options: InstallOptions = create(&INSTALL_OPTIONS)?;
        options.SetAcceptPackageAgreements(true)?;
        options.SetLogOutputPath(log)?;
        if let Some(wanted) = &request.version {
            let version = versions(&package)?
                .into_iter()
                .find(|version| version.Version().is_ok_and(|version| version == wanted.as_str()));
            options.SetPackageVersionId(&version.ok_or(AppError::new(ErrorCode::NotFound))?)?;
        }
        *started = Some(now);
        let operation = match request.kind {
            JobKind::Upgrade => {
                _ = options.SetAllowUpgradeToUnknownVersion(true);
                self.manager.UpgradePackageAsync(&package, &options)?
            }
            _ => self.manager.InstallPackageAsync(&package, &options)?,
        };
        let latest: Arc<Mutex<Option<Progress>>> = Arc::default();
        let news = latest.clone();
        operation.SetProgress(&AsyncOperationProgressHandler::new(move |_, update: Ref<InstallProgress>| {
            if let Ok(mut latest) = latest.lock() {
                *latest = Some(install_progress(&update));
            }
            Ok(())
        }))?;
        let mut working = false;
        let result = wait(&operation, Duration::MAX, || {
            if let Some(progress) = news.lock().ok().and_then(|mut news| news.take()) {
                working = progress.working;
                control.report(progress);
            }
            match control.wish() {
                Wish::GoOn => false,
                // winget would only stop looking while the installer goes on, and "cancelled" would be wrong.
                Wish::Cancel => !working,
                Wish::StopWaiting => true,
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

    /// Like `installed`, but fails when winget couldn't match a single app: the list would be empty.
    pub fn installed_for_list(&self) -> Answer<(Vec<(InstalledApp, IconSource)>, bool)> {
        let (apps, complete) = self.installed()?;
        if !complete && apps.iter().all(|(app, _)| app.catalog.is_none()) {
            return Err(AppError::new(ErrorCode::NoNetwork));
        }
        Ok((apps, complete))
    }

    /// `winget export` for the apps a person would call apps.
    pub fn export(&self) -> Answer<(list::AppList, bool)> {
        let (apps, complete) = self.installed_for_list()?;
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
        let list = list::AppList {
            schema: list::SCHEMA.into(),
            sources,
            win_get_version: self.version(),
        };
        Ok((list, complete))
    }

    /// Which of these ids exist, with their proper spelling and name.
    pub fn look_up(&self, ids: &[(String, String)]) -> Answer<Vec<Option<SearchHit>>> {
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

/// What was there when winget began with a job.
struct Started {
    version: Option<String>,
}

fn installed_version(package: &CatalogPackage) -> Option<String> {
    package.InstalledVersion().ok().and_then(|installed| text(installed.Version()))
}

/// Runs one job and tells how it ended.
pub fn run(request: &JobRequest, control: &Control, log: PathBuf) -> Finished {
    let path = HSTRING::from(log.as_path());
    let begin = Instant::now();
    let mut started = None;
    let result = loop {
        let result = Winget::connect()
            .map_err(AppError::from)
            .and_then(|winget| winget.execute(request, control, &path, &mut started));
        match &result {
            // The job before may have updated winget itself, which is away for some seconds then.
            Err(error)
                if started.is_none()
                    && matches!(error.code, ErrorCode::ConnectionLost | ErrorCode::WingetMissing)
                    && control.wish() == Wish::GoOn
                    && begin.elapsed() < Duration::from_secs(30) =>
            {
                std::thread::sleep(Duration::from_secs(2));
            }
            _ => break result,
        }
    };
    let outcome = match (result, &started) {
        (Ok(Outcome::Done { reboot }), Some(started)) => {
            // winget is done as soon as the process it started is. Uninstallers often leave a copy of themselves to do
            // the work, and winget's own list needs a moment too.
            let limit = if request.kind == JobKind::Install { 10 } else { 30 };
            match (request.kind, arrived(request, started, control, Duration::from_secs(limit))) {
                (JobKind::Uninstall, Some(false)) if !reboot => Outcome::Failed(AppError::new(ErrorCode::StillInstalled)),
                (JobKind::Upgrade, Some(false)) if !reboot && started.version.is_some() => Outcome::Unchanged,
                _ => Outcome::Done { reboot },
            }
        }
        (Ok(outcome), _) => outcome,
        (Err(_), None) if control.wish() == Wish::Cancel => Outcome::Cancelled,
        (Err(_), _) if control.wish() == Wish::StopWaiting => Outcome::Failed(AppError::new(ErrorCode::StoppedWaiting)),
        // The refused administrator prompt and our own cancel arrive as an error of the call.
        (Err(error), _) if error.detail.as_deref() == Some("0x800704C7") => Outcome::Cancelled,
        // winget stops in the middle of a job when it updates itself, and the job goes on.
        (Err(error), Some(started)) if error.code == ErrorCode::ConnectionLost => {
            if arrived(request, started, control, Duration::from_secs(60)) == Some(true) {
                Outcome::Done { reboot: false }
            } else {
                Outcome::Failed(error)
            }
        }
        (Err(error), _) => Outcome::Failed(error),
    };
    Finished {
        outcome,
        log: log.exists().then_some(log),
    }
}

/// Waits until the list of installed apps shows what the job was for. `None` when winget can't tell.
fn arrived(request: &JobRequest, started: &Started, control: &Control, limit: Duration) -> Option<bool> {
    let begin = Instant::now();
    loop {
        let found = Winget::connect()
            .map_err(AppError::from)
            .and_then(|winget| winget.installed_package(&request.id));
        let there = found
            .ok()
            .and_then(|package| shows(request, started.version.as_deref(), package.as_ref().map(installed_version)));
        if there == Some(true) || begin.elapsed() > limit || control.wish() == Wish::StopWaiting {
            return there;
        }
        std::thread::sleep(Duration::from_millis(500));
    }
}

/// `now` is `None` without the app and `Some(None)` when it doesn't tell its version.
fn shows(request: &JobRequest, before: Option<&str>, now: Option<Option<String>>) -> Option<bool> {
    let Some(now) = now else {
        // Between the old and the new version there may be none.
        return (request.kind != JobKind::Upgrade).then_some(request.kind == JobKind::Uninstall);
    };
    let Some(now) = now.as_deref() else { return Some(false) };
    Some(match request.kind {
        // Runtimes come in several versions under one id.
        JobKind::Uninstall => before.is_some_and(|before| before != now),
        _ => before != Some(now) || request.version.as_deref() == Some(now),
    })
}

fn open(reference: &PackageCatalogReference) -> Answer<PackageCatalog> {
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

fn find(catalog: &PackageCatalog, options: &FindPackagesOptions) -> Answer<FindPackagesResult> {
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

fn by_id(catalog: &PackageCatalog, id: &str) -> Answer<Option<CatalogPackage>> {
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

fn installed_app(package: &CatalogPackage, sources: &[Source], complete: &AtomicBool) -> Result<(InstalledApp, IconSource)> {
    let installed = package.InstalledVersion()?;
    let id = package.Id()?.to_string();
    let version = known(installed.Version());
    // winget downloads a small file per app for these two. The app stays in the list when that fails.
    let catalog = or_incomplete(
        package.AvailableVersions().and_then(|versions| {
            if versions.Size()? > 0 {
                versions.GetAt(0)?.PackageCatalogId()
            } else {
                Ok(HSTRING::new())
            }
        }),
        complete,
    )?;
    let newer = or_incomplete(package.IsUpdateAvailable(), complete)?.unwrap_or(false);
    // An app that doesn't tell its version would be offered the same update again and again.
    let update = if newer && version.is_some() && id != OURSELVES {
        or_incomplete(package.DefaultInstallVersion().and_then(|newest| newest.Version()), complete)?
    } else {
        None
    };
    let icon = IconSource::new(strings(installed.PackageFamilyNames()), strings(installed.ProductCodes()));
    let app = InstalledApp {
        system: is_system(&id),
        name: package.Name()?.to_string(),
        publisher: publisher(&installed),
        version,
        update: update.map(|version| version.to_string()),
        catalog: catalog
            .and_then(|id| sources.iter().find(|source| id == source.id.as_str()))
            .map(|source| source.name.clone()),
        scope: scope(&installed),
        id,
    };
    Ok((app, icon))
}

fn or_incomplete<T>(result: Result<T>, complete: &AtomicBool) -> Result<Option<T>> {
    match result {
        Ok(value) => Ok(Some(value)),
        Err(error) if connection_lost(error.code().0) => Err(error),
        Err(_) => {
            complete.store(false, Ordering::Relaxed);
            Ok(None)
        }
    }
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

/// Waits for winget and asks `stop` ten times a second whether to give up.
fn wait<T, P>(operation: &IAsyncOperationWithProgress<T, P>, limit: Duration, mut stop: impl FnMut() -> bool) -> Result<T>
where
    T: windows::core::RuntimeType + 'static,
    P: windows::core::RuntimeType + 'static,
{
    let start = Instant::now();
    while operation.Status()? == AsyncStatus::Started {
        std::thread::sleep(Duration::from_millis(100));
        if stop() || start.elapsed() > limit {
            _ = operation.Cancel();
            return Err(ERROR_CANCELLED.to_hresult().into());
        }
    }
    operation.GetResults()
}

#[cfg(test)]
mod tests {
    use windows::Win32::System::Registry::{RegCreateKeyW, RegDeleteKeyW};

    use super::*;

    #[test]
    fn a_job_only_counts_when_the_list_shows_it() {
        let shows = |kind, wanted: Option<&str>, before, now: Option<Option<&str>>| {
            let request = JobRequest {
                kind,
                id: "a".into(),
                name: "a".into(),
                catalog: None,
                version: wanted.map(Into::into),
            };
            shows(&request, before, now.map(|version| version.map(Into::into)))
        };
        let (old, new) = (Some("1.0"), Some("2.0"));
        assert_eq!(shows(JobKind::Upgrade, None, old, Some(new)), Some(true));
        assert_eq!(shows(JobKind::Upgrade, None, old, Some(old)), Some(false));
        assert_eq!(shows(JobKind::Upgrade, None, old, Some(None)), Some(false));
        assert_eq!(shows(JobKind::Install, None, None, Some(new)), Some(true));
        assert_eq!(shows(JobKind::Install, old, old, Some(old)), Some(true));
        assert_eq!(shows(JobKind::Install, None, None, None), Some(false));
        assert_eq!(shows(JobKind::Upgrade, None, old, None), None);
        assert_eq!(shows(JobKind::Uninstall, None, old, None), Some(true));
        assert_eq!(shows(JobKind::Uninstall, None, old, Some(old)), Some(false));
        assert_eq!(shows(JobKind::Uninstall, None, old, Some(new)), Some(true));
        assert_eq!(shows(JobKind::Uninstall, None, None, Some(None)), Some(false));
    }

    #[test]
    fn notices_a_class_somebody_planted() {
        const TEST: GUID = GUID::from_u128(0x5E1F7E57_0000_4000_8000_00000000C0DE);
        let key = HSTRING::from(r"Software\Classes\CLSID\{5E1F7E57-0000-4000-8000-00000000C0DE}");
        assert!(!planted(&TEST) && !planted(&PACKAGE_MANAGER));
        let mut handle = HKEY::default();
        unsafe { RegCreateKeyW(HKEY_CURRENT_USER, &key, &mut handle) }.ok().unwrap();
        let noticed = planted(&TEST);
        unsafe {
            _ = RegCloseKey(handle);
            _ = RegDeleteKeyW(HKEY_CURRENT_USER, &key);
        }
        assert!(noticed);
    }
}
