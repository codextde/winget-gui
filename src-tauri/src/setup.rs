//! Gets winget onto PCs without it: new user accounts, Windows 10 before the first Store update, trimmed installations.

use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use std::time::Duration;

use windows::Foundation::Uri;
use windows::Management::Deployment::{DeploymentOptions, DeploymentProgress, DeploymentResult, PackageManager};
use windows::core::{HSTRING, Ref, Result};
use windows_collections::IIterable;
use windows_future::{AsyncOperationProgressHandler, IAsyncOperationWithProgress};

use crate::error::{AppError, ErrorCode};
use crate::model::{SetupProgress, SetupStep};
use crate::winget::Winget;

const FAMILY: &str = "Microsoft.DesktopAppInstaller_8wekyb3d8bbwe";
const RELEASE: &str = "https://github.com/microsoft/winget-cli/releases/latest/download";
const ARCHITECTURE: &str = if cfg!(target_arch = "aarch64") { "arm64" } else { "x64" };

type Report = dyn Fn(SetupProgress) + Send + Sync;

pub async fn install(report: std::sync::Arc<Report>) -> std::result::Result<(), AppError> {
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

    step(SetupStep::Download, Some(0.0));
    let folder = std::env::temp_dir().join(format!("winget-gui-setup-{}", std::process::id()));
    std::fs::create_dir_all(&folder).map_err(AppError::unknown)?;
    let result = download_and_install(&folder, report.clone()).await;
    _ = std::fs::remove_dir_all(&folder);
    result?;

    if !answers().await {
        return Err(AppError::new(ErrorCode::WingetMissing));
    }
    step(SetupStep::Done, None);
    Ok(())
}

async fn download_and_install(folder: &Path, report: std::sync::Arc<Report>) -> std::result::Result<(), AppError> {
    let client = reqwest::Client::builder()
        .user_agent("winget-gui")
        .connect_timeout(Duration::from_secs(20))
        .build()
        .map_err(offline)?;
    let parts = download(&client, "DesktopAppInstaller_Dependencies.zip", |_| {}).await?;
    let dependencies = unpack(&parts, folder)?;
    let progress = report.clone();
    let bundle = download(&client, &format!("{FAMILY}.msixbundle"), move |done| {
        progress(SetupProgress {
            step: SetupStep::Download,
            progress: Some(done),
        })
    })
    .await?;
    let file = folder.join("winget.msixbundle");
    std::fs::write(&file, bundle).map_err(AppError::unknown)?;

    report(SetupProgress {
        step: SetupStep::Install,
        progress: None,
    });
    // Windows checks Microsoft's signature on every package itself.
    let result = blocking(move || {
        let needed = dependencies.iter().map(|path| uri(path).map(Some)).collect::<Result<Vec<_>>>()?;
        let needed: IIterable<Uri> = needed.into();
        let operation = PackageManager::new()?.AddPackageAsync(&uri(&file)?, &needed, DeploymentOptions::ForceTargetApplicationShutdown)?;
        watch(&operation, report)?;
        operation.join()
    })
    .await?;
    let error = result.ExtendedErrorCode()?;
    if error.is_err() { Err(AppError::from_hresult(error.0)) } else { Ok(()) }
}

fn watch(operation: &IAsyncOperationWithProgress<DeploymentResult, DeploymentProgress>, report: std::sync::Arc<Report>) -> Result<()> {
    operation.SetProgress(&AsyncOperationProgressHandler::new(move |_, update: Ref<DeploymentProgress>| {
        report(SetupProgress {
            step: SetupStep::Install,
            progress: Some(f64::from(update.percentage) / 100.0),
        });
        Ok(())
    }))
}

async fn download(client: &reqwest::Client, name: &str, progress: impl Fn(f64)) -> std::result::Result<Vec<u8>, AppError> {
    let mut response = client
        .get(format!("{RELEASE}/{name}"))
        .send()
        .await
        .and_then(reqwest::Response::error_for_status)
        .map_err(offline)?;
    let total = response.content_length();
    let mut data = Vec::with_capacity(total.unwrap_or(0) as usize);
    while let Some(chunk) = response.chunk().await.map_err(offline)? {
        data.extend_from_slice(&chunk);
        if let Some(total) = total {
            progress(data.len() as f64 / total as f64);
        }
    }
    Ok(data)
}

/// The packages for this processor from the archive with all of them.
fn unpack(archive: &[u8], folder: &Path) -> std::result::Result<Vec<PathBuf>, AppError> {
    let mut archive = zip::ZipArchive::new(Cursor::new(archive)).map_err(AppError::unknown)?;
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
            let mut data = Vec::new();
            entry.read_to_end(&mut data).map_err(AppError::unknown)?;
            std::fs::write(&file, data).map_err(AppError::unknown)?;
            files.push(file);
        }
    }
    Ok(files)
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
