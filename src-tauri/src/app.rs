//! The window and the commands of the interface (`src/app/core/api.ts`).

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow, WindowEvent, Wry};
use tauri_plugin_dialog::{DialogExt, FileDialogBuilder};
use tauri_plugin_updater::UpdaterExt;
use windows::Win32::System::Com::CoIncrementMTAUsage;

use crate::error::{AppError, ErrorCode};
use crate::icons::IconSource;
use crate::model::{AppUpdate, Details, Exported, ImportPreview, Installed, Job, JobKind, JobRequest, SearchHit, SearchResult, Status, WingetState};
use crate::queue::Queue;
use crate::winget::{self, Winget};
use crate::{list, setup, system};

type Answer<T> = Result<T, AppError>;

/// Icon locations of the installed apps from the last time they were listed.
#[derive(Default)]
struct Icons(Mutex<HashMap<String, IconSource>>);

pub fn run() {
    // winget is called from many threads. This way none of them has to set up COM on its own.
    unsafe { _ = CoIncrementMTAUsage() };

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Icons::default())
        .setup(|app| {
            let handle = app.handle().clone();
            let logs = app.path().app_local_data_dir()?.join("logs");
            std::fs::create_dir_all(&logs)?;
            remove_old(&logs);
            app.manage(Queue::start(
                Box::new(move |request, control| winget::run(request, control, log_file(&logs, &request.id))),
                Box::new(move |jobs| _ = handle.emit("jobs", jobs)),
            ));
            Ok(())
        })
        .on_page_load(|webview, load| {
            // Hidden until now, so the window doesn't flash white in dark mode.
            if load.event() == PageLoadEvent::Finished {
                _ = webview.window().show();
            }
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event
                && window.state::<Queue>().busy()
            {
                api.prevent_close();
                _ = window.emit("close-blocked", ());
            }
        })
        .invoke_handler(tauri::generate_handler![
            status,
            repair_winget,
            search,
            latest_versions,
            installed,
            refresh_catalog,
            details,
            icons,
            jobs,
            enqueue,
            cancel,
            stop_waiting,
            retry,
            clear_finished,
            open_log,
            export_list,
            import_list,
            open_url,
            check_app_update,
            install_app_update,
            close_anyway,
        ])
        .run(tauri::generate_context!())
        .expect("the window opens");
}

fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        _ = window.unminimize();
        _ = window.show();
        _ = window.set_focus();
    }
}

fn log_file(folder: &std::path::Path, id: &str) -> PathBuf {
    let name: String = id
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '.' || c == '-' { c } else { '_' })
        .take(80)
        .collect();
    let seconds = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |time| time.as_secs());
    folder.join(format!("{name}-{seconds}.log"))
}

fn remove_old(folder: &std::path::Path) {
    const MONTH: std::time::Duration = std::time::Duration::from_secs(30 * 24 * 60 * 60);
    for file in std::fs::read_dir(folder).into_iter().flatten().flatten() {
        if file
            .metadata()
            .and_then(|data| data.modified())
            .is_ok_and(|time| time.elapsed().is_ok_and(|age| age > MONTH))
        {
            _ = std::fs::remove_file(file.path());
        }
    }
}

/// winget answers in anything between a millisecond and a minute, so never on the thread of the window.
async fn ask<T: Send + 'static>(work: impl FnOnce(Winget) -> Answer<T> + Send + 'static) -> Answer<T> {
    blocking(move || work(Winget::connect()?)).await
}

async fn blocking<T: Send + 'static>(work: impl FnOnce() -> Answer<T> + Send + 'static) -> Answer<T> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(AppError::unknown)?
}

#[tauri::command]
async fn status(app: AppHandle) -> Answer<Status> {
    let app_version = app.package_info().version.to_string();
    blocking(move || {
        let (winget, winget_version) = match Winget::connect().map_err(AppError::from) {
            Ok(winget) => (WingetState::Ready, winget.version()),
            Err(error) if error.code == ErrorCode::BlockedByPolicy => (WingetState::Blocked, None),
            Err(_) => (WingetState::Missing, None),
        };
        Ok(Status {
            winget,
            winget_version,
            app_version,
            locale: system::locale(),
            accent: system::accent(),
        })
    })
    .await
}

#[tauri::command]
async fn repair_winget(app: AppHandle) -> Answer<()> {
    setup::install(Arc::new(move |progress| _ = app.emit("setup", progress))).await
}

#[tauri::command]
async fn search(query: String) -> Answer<SearchResult> {
    ask(move |winget| winget.search(&query, &system::locale())).await
}

#[tauri::command]
async fn latest_versions(hits: Vec<SearchHit>) -> Answer<HashMap<String, String>> {
    ask(move |winget| winget.latest_versions(&hits)).await
}

#[tauri::command]
async fn installed(icons: State<'_, Icons>) -> Answer<Installed> {
    let (found, complete) = ask(|winget| winget.installed()).await?;
    let mut sources = HashMap::new();
    let mut apps = Vec::new();
    for (app, icon) in found {
        sources.insert(app.id.clone(), icon);
        apps.push(app);
    }
    *icons.0.lock().map_err(AppError::unknown)? = sources;
    Ok(Installed { apps, complete })
}

#[tauri::command]
async fn refresh_catalog() -> Answer<()> {
    ask(|winget| winget.refresh()).await
}

#[tauri::command]
async fn details(id: String, catalog: Option<String>) -> Answer<Details> {
    ask(move |winget| winget.details(&id, catalog.as_deref(), &system::locale())).await
}

#[tauri::command]
async fn icons(ids: Vec<String>, icons: State<'_, Icons>) -> Answer<HashMap<String, String>> {
    let wanted: Vec<_> = {
        let sources = icons.0.lock().map_err(AppError::unknown)?;
        ids.into_iter().filter_map(|id| sources.get(&id).cloned().map(|source| (id, source))).collect()
    };
    blocking(move || Ok(wanted.into_iter().filter_map(|(id, source)| Some((id, source.load()?))).collect())).await
}

#[tauri::command]
fn jobs(queue: State<Queue>) -> Vec<Job> {
    queue.jobs()
}

#[tauri::command]
fn enqueue(queue: State<Queue>, requests: Vec<JobRequest>) {
    queue.enqueue(requests);
}

#[tauri::command]
fn cancel(queue: State<Queue>, job_id: u32) {
    queue.cancel(job_id);
}

#[tauri::command]
fn stop_waiting(queue: State<Queue>, job_id: u32) {
    queue.stop_waiting(job_id);
}

#[tauri::command]
fn retry(queue: State<Queue>, job_id: u32) {
    queue.retry(job_id);
}

#[tauri::command]
fn clear_finished(queue: State<Queue>) {
    queue.clear_finished();
}

#[tauri::command]
fn open_log(queue: State<Queue>, job_id: u32) -> Answer<()> {
    let log = queue.log(job_id).ok_or(AppError::new(ErrorCode::NotFound))?;
    tauri_plugin_opener::open_path(log, None::<&str>).map_err(AppError::unknown)
}

fn list_dialog(window: &WebviewWindow) -> FileDialogBuilder<Wry> {
    let dialog = window.dialog().file().set_parent(window).add_filter("JSON", &["json"]);
    // Without it, Windows starts in the folder of the program.
    match window.path().document_dir() {
        Ok(folder) => dialog.set_directory(folder),
        Err(_) => dialog,
    }
}

#[tauri::command]
async fn export_list(window: WebviewWindow) -> Answer<Option<Exported>> {
    let (list, complete) = ask(|winget| winget.export()).await?;
    let text = serde_json::to_string_pretty(&list).map_err(AppError::unknown)?;
    blocking(move || {
        let name = if system::locale().starts_with("de") {
            "Meine Apps.json"
        } else {
            "My apps.json"
        };
        let dialog = list_dialog(&window).set_file_name(name);
        let Some(file) = dialog.blocking_save_file() else { return Ok(None) };
        std::fs::write(file.into_path().map_err(AppError::unknown)?, text).map_err(AppError::unknown)?;
        Ok(Some(Exported { complete }))
    })
    .await
}

#[tauri::command]
async fn import_list(window: WebviewWindow) -> Answer<Option<ImportPreview>> {
    blocking(move || {
        let dialog = list_dialog(&window);
        let Some(file) = dialog.blocking_pick_file() else { return Ok(None) };
        let text = std::fs::read_to_string(file.into_path().map_err(AppError::unknown)?).map_err(AppError::unknown)?;
        let list = list::read(&text).map_err(AppError::unknown)?;

        let winget = Winget::connect()?;
        let installed: Vec<_> = winget.installed_for_list()?.0.into_iter().map(|(app, _)| app.id.to_lowercase()).collect();
        let ids = list.ids();
        let (here, wanted): (Vec<_>, Vec<_>) = ids.into_iter().partition(|(id, _)| installed.contains(&id.to_lowercase()));
        let (mut missing, mut unknown) = (Vec::new(), Vec::new());
        for ((id, _), found) in wanted.iter().zip(winget.look_up(&wanted)?) {
            match found {
                Some(hit) => missing.push(JobRequest {
                    kind: JobKind::Install,
                    id: hit.id,
                    name: hit.name,
                    catalog: Some(hit.catalog),
                    version: None,
                }),
                None => unknown.push(id.clone()),
            }
        }
        Ok(Some(ImportPreview {
            missing,
            installed: here.len(),
            unknown,
        }))
    })
    .await
}

/// The addresses come from package descriptions anybody can submit, so only web pages.
#[tauri::command]
fn open_url(url: String) -> Answer<()> {
    let url = tauri::Url::parse(&url).map_err(AppError::unknown)?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err(AppError::unknown("not a web address"));
    }
    tauri_plugin_opener::open_url(url.as_str(), None::<&str>).map_err(AppError::unknown)
}

#[tauri::command]
async fn check_app_update(app: AppHandle) -> Answer<Option<AppUpdate>> {
    let update = app.updater().map_err(AppError::unknown)?.check().await.map_err(AppError::unknown)?;
    Ok(update.map(|update| AppUpdate {
        version: update.version,
        notes: update.body,
    }))
}

#[tauri::command]
async fn install_app_update(app: AppHandle) -> Answer<()> {
    let idle = || {
        if app.state::<Queue>().busy() {
            Err(AppError::new(ErrorCode::OtherInstallRunning))
        } else {
            Ok(())
        }
    };
    idle()?;
    let update = app.updater().map_err(AppError::unknown)?.check().await.map_err(AppError::unknown)?;
    let Some(update) = update else { return Ok(()) };
    let installer = update.download(|_, _| {}, || {}).await.map_err(AppError::unknown)?;
    // The installer ends this app, and somebody may have started a job during the download.
    idle()?;
    update.install(installer).map_err(AppError::unknown)?;
    app.restart()
}

#[tauri::command]
fn close_anyway(app: AppHandle) {
    app.exit(0);
}
