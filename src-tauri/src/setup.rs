//! Gets winget onto PCs without it: new user accounts, Windows 10 before the first Store update, trimmed installations.

use std::ffi::OsStr;
use std::fs::File;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use windows::ApplicationModel::PackageVersion;
use windows::Foundation::Uri;
use windows::Management::Deployment::{DeploymentOptions, DeploymentProgress, PackageManager};
use windows::System::ProcessorArchitecture;
use windows::core::{HSTRING, Ref, Result};
use windows_collections::IIterable;
use windows_future::AsyncOperationProgressHandler;

use crate::error::{AppError, ErrorCode};
use crate::model::{SetupProgress, SetupStep};
use crate::winget::Winget;

const FAMILY: &str = "Microsoft.DesktopAppInstaller_8wekyb3d8bbwe";
const RELEASE: &str = "https://github.com/microsoft/winget-cli/releases/latest/download";
const MICROSOFT: &str = "CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US";
/// ERROR_INSTALL_RESOLVE_DEPENDENCY_FAILED
const MISSING_DEPENDENCY: &str = "0x80073CF3";
#[cfg(target_arch = "aarch64")]
const ARCHITECTURE: &str = "arm64";
#[cfg(target_arch = "aarch64")]
const PROCESSOR: ProcessorArchitecture = ProcessorArchitecture::Arm64;
#[cfg(not(target_arch = "aarch64"))]
const ARCHITECTURE: &str = "x64";
#[cfg(not(target_arch = "aarch64"))]
const PROCESSOR: ProcessorArchitecture = ProcessorArchitecture::X64;

type Report = dyn Fn(SetupProgress) + Send + Sync;

pub async fn install(report: Arc<Report>) -> std::result::Result<(), AppError> {
    let step = |step, progress| report(SetupProgress { step, progress });

    // Most PCs have it on the disk and only this user account doesn't know yet.
    step(SetupStep::Register, None);
    let registered = blocking(|| {
        let operation =
            PackageManager::new()?.RegisterPackageByFamilyNameAndOptionalPackagesAsync(&HSTRING::from(FAMILY), None, DeploymentOptions::None, None, None)?;
        operation.join()
    })
    .await;
    if registered.is_ok() && answers().await {
        step(SetupStep::Done, None);
        return Ok(());
    }

    download_latest(report.clone()).await?;
    if !answers().await {
        return Err(AppError::new(ErrorCode::WingetMissing));
    }
    step(SetupStep::Done, None);
    Ok(())
}

/// The newest version from Microsoft's releases on GitHub.
pub async fn download_latest(report: Arc<Report>) -> std::result::Result<(), AppError> {
    report(SetupProgress {
        step: SetupStep::Download,
        progress: Some(0.0),
    });
    let folder = std::env::temp_dir().join(format!("winget-gui-setup-{}", std::process::id()));
    std::fs::create_dir_all(&folder).map_err(AppError::unknown)?;
    let result = download_and_install(&folder, report).await;
    _ = std::fs::remove_dir_all(&folder);
    result
}

async fn download_and_install(folder: &Path, report: Arc<Report>) -> std::result::Result<(), AppError> {
    let client = reqwest::Client::builder()
        .user_agent("winget-gui")
        .connect_timeout(Duration::from_secs(20))
        .build()
        .map_err(offline)?;
    let bundle = folder.join("winget.msixbundle");
    let progress = report.clone();
    download(&client, &format!("{FAMILY}.msixbundle"), &bundle, move |done| {
        progress(SetupProgress {
            step: SetupStep::Download,
            progress: Some(done),
        })
    })
    .await?;

    if !from_microsoft(&bundle) {
        return Err(AppError {
            code: ErrorCode::HashMismatch,
            detail: Some("not published by Microsoft".into()),
        });
    }

    // The runtimes it needs are 100 MB more, already on almost every PC and often in use, so only when Windows misses them.
    match add(bundle.clone(), Vec::new(), report.clone()).await {
        Err(error) if error.detail.as_deref() == Some(MISSING_DEPENDENCY) => {}
        result => return result,
    }
    let archive = folder.join("dependencies.zip");
    let progress = report.clone();
    download(&client, "DesktopAppInstaller_Dependencies.zip", &archive, move |done| {
        progress(SetupProgress {
            step: SetupStep::Download,
            progress: Some(done),
        })
    })
    .await?;
    let missing = unpack(&archive, folder)?.into_iter().filter(|path| !present(path)).collect();
    add(bundle, missing, report).await
}

/// Windows only installs a package signed by the publisher it names, so it is enough to look at the name.
fn from_microsoft(bundle: &Path) -> bool {
    let manifest = || {
        let mut archive = zip::ZipArchive::new(File::open(bundle).ok()?).ok()?;
        std::io::read_to_string(archive.by_name("AppxMetadata/AppxBundleManifest.xml").ok()?).ok()
    };
    manifest().is_some_and(|manifest| publisher(&manifest) == Some(MICROSOFT))
}

fn publisher(manifest: &str) -> Option<&str> {
    // The first tag could be inside a comment, where Windows doesn't see it.
    let before = &manifest[..manifest.find("<Identity")?];
    if before.contains("<!--") {
        return None;
    }
    let identity = manifest[before.len()..].split_once('>')?.0;
    identity.split_once(" Publisher=\"")?.1.split_once('"').map(|(publisher, _)| publisher)
}

async fn add(package: PathBuf, dependencies: Vec<PathBuf>, report: Arc<Report>) -> std::result::Result<(), AppError> {
    report(SetupProgress {
        step: SetupStep::Install,
        progress: None,
    });
    let result = blocking(move || {
        let dependencies = dependencies.iter().map(|path| uri(path).map(Some)).collect::<Result<Vec<_>>>()?;
        let dependencies: IIterable<Uri> = dependencies.into();
        let operation = PackageManager::new()?.AddPackageAsync(&uri(&package)?, &dependencies, DeploymentOptions::ForceTargetApplicationShutdown)?;
        operation.SetProgress(&AsyncOperationProgressHandler::new(move |_, update: Ref<DeploymentProgress>| {
            report(SetupProgress {
                step: SetupStep::Install,
                progress: Some(f64::from(update.percentage) / 100.0),
            });
            Ok(())
        }))?;
        operation.join()
    })
    .await?;
    let error = result.ExtendedErrorCode()?;
    if error.is_err() { Err(AppError::from_hresult(error.0)) } else { Ok(()) }
}

async fn download(client: &reqwest::Client, name: &str, file: &Path, progress: impl Fn(f64)) -> std::result::Result<(), AppError> {
    let mut response = client
        .get(format!("{RELEASE}/{name}"))
        .send()
        .await
        .and_then(reqwest::Response::error_for_status)
        .map_err(offline)?;
    let total = response.content_length().filter(|total| *total > 0);
    let mut file = File::create(file).map_err(AppError::unknown)?;
    let (mut done, mut shown) = (0, 0);
    while let Some(chunk) = response.chunk().await.map_err(offline)? {
        file.write_all(&chunk).map_err(AppError::unknown)?;
        done += chunk.len() as u64;
        if let Some(percent) = total.map(|total| done * 100 / total).filter(|percent| *percent != shown) {
            shown = percent;
            progress(percent as f64 / 100.0);
        }
    }
    Ok(())
}

/// The packages for this processor from the archive with all of them.
fn unpack(archive: &Path, folder: &Path) -> std::result::Result<Vec<PathBuf>, AppError> {
    let mut archive = zip::ZipArchive::new(File::open(archive).map_err(AppError::unknown)?).map_err(AppError::unknown)?;
    let mut files = Vec::new();
    for index in 0..archive.len() {
        let mut entry = archive.by_index(index).map_err(AppError::unknown)?;
        let Some(path) = entry.enclosed_name() else { continue };
        let here = path
            .parent()
            .and_then(Path::file_name)
            .is_some_and(|name| name.eq_ignore_ascii_case(ARCHITECTURE));
        let package = path
            .extension()
            .is_some_and(|extension| extension.eq_ignore_ascii_case("appx") || extension.eq_ignore_ascii_case("msix"));
        if let (true, true, Some(name)) = (here, package, path.file_name()) {
            let file = folder.join(name);
            std::io::copy(&mut entry, &mut File::create(&file).map_err(AppError::unknown)?).map_err(AppError::unknown)?;
            files.push(file);
        }
    }
    Ok(files)
}

/// Whether this user already has the runtime in this version or a newer one.
fn present(path: &Path) -> bool {
    let Some((name, wanted)) = path.file_stem().and_then(OsStr::to_str).and_then(name_and_version) else {
        return false;
    };
    let found = || PackageManager::new()?.FindPackagesByUserSecurityIdNamePublisher(&HSTRING::new(), &HSTRING::from(name), &HSTRING::from(MICROSOFT));
    let Ok(packages) = found() else { return false };
    packages.into_iter().any(|package| {
        package
            .Id()
            .and_then(|id| Ok(numbers(id.Version()?) >= wanted && id.Architecture()? == PROCESSOR))
            .unwrap_or(false)
    })
}

fn numbers(version: PackageVersion) -> [u16; 4] {
    [version.Major, version.Minor, version.Build, version.Revision]
}

/// "Microsoft.VCLibs.140.00_14.0.33519.0_arm64"
fn name_and_version(file: &str) -> Option<(&str, [u16; 4])> {
    let mut parts = file.split('_');
    let name = parts.next()?;
    let mut numbers = parts.next()?.split('.').map(str::parse);
    let mut version = [0; 4];
    for number in &mut version {
        *number = numbers.next()?.ok()?;
    }
    Some((name, version))
}

fn uri(path: &Path) -> Result<Uri> {
    Uri::CreateUri(&HSTRING::from(path))
}

/// The service needs a moment after it was installed.
async fn answers() -> bool {
    blocking(|| {
        (0..10).any(|attempt| {
            if attempt > 0 {
                std::thread::sleep(Duration::from_secs(1));
            }
            Winget::connect().is_ok()
        })
    })
    .await
}

async fn blocking<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> T {
    tauri::async_runtime::spawn_blocking(work).await.expect("the setup doesn't panic")
}

fn offline(error: reqwest::Error) -> AppError {
    let code = if error.is_connect() || error.is_timeout() {
        ErrorCode::NoNetwork
    } else {
        ErrorCode::Unknown
    };
    AppError {
        code,
        detail: Some(error.without_url().to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_version_from_a_file_name() {
        assert_eq!(
            name_and_version("Microsoft.VCLibs.140.00.UWPDesktop_14.0.33728.0_arm64"),
            Some(("Microsoft.VCLibs.140.00.UWPDesktop", [14, 0, 33728, 0]))
        );
        assert_eq!(name_and_version("readme"), None);
    }

    #[test]
    fn reads_the_publisher_only_where_windows_does() {
        let identity = format!(r#"<Identity Name="Microsoft.DesktopAppInstaller" Publisher="{MICROSOFT}" Version="2026.1.2.0" />"#);
        assert_eq!(publisher(&format!("<Bundle>{identity}</Bundle>")), Some(MICROSOFT));
        assert_eq!(
            publisher(&format!("<Bundle><!-- {identity} --><Identity Publisher=\"CN=Somebody\"/></Bundle>")),
            None
        );
        assert_eq!(
            publisher(&format!("<Bundle><Identity Publisher=\"CN=Somebody\"/>{identity}</Bundle>")),
            Some("CN=Somebody")
        );
    }
}
