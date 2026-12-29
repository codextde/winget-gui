//! Tests against the real winget of this PC: `cargo test -- --ignored`. They install and remove jq, a 1 MB tool.

use std::sync::Mutex;
use std::sync::mpsc;
use std::time::{Duration, Instant};

use windows::Win32::System::Com::CoIncrementMTAUsage;

use crate::error::ErrorCode;
use crate::model::{Job, JobKind, JobRequest, JobState};
use crate::queue::Queue;
use crate::winget::{self, Winget};

const JQ: &str = "jqlang.jq";

fn prepare() {
    unsafe { _ = CoIncrementMTAUsage() };
    // winget watches this key to notice removed apps. Our installer writes to it, a new account on a build server lacks it.
    let key = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall";
    _ = std::process::Command::new("reg").args(["add", key, "/f"]).output();
    // Windows looks for this file next to the program that calls winget (vendor/README.md).
    let file = std::env::current_exe().unwrap().with_file_name("Microsoft.Management.Deployment.winmd");
    if !file.exists() {
        std::fs::write(file, include_bytes!("../vendor/Microsoft.Management.Deployment.winmd")).unwrap();
    }
}

fn connect() -> Winget {
    prepare();
    Winget::connect().expect("winget answers")
}

fn timed<T>(what: &str, work: impl FnOnce() -> T) -> T {
    let start = Instant::now();
    let result = work();
    println!("{what}: {:?}", start.elapsed());
    result
}

fn job(kind: JobKind, id: &str, version: Option<&str>) -> JobRequest {
    JobRequest {
        kind,
        id: id.into(),
        name: id.into(),
        catalog: Some("winget".into()),
        version: version.map(Into::into),
    }
}

/// Runs one job through the real queue and returns every state it went through.
fn run(request: JobRequest, cancel: bool) -> (Job, Vec<JobState>) {
    let (send, changes) = mpsc::channel();
    let send = Mutex::new(send);
    let log = std::env::temp_dir().join(format!("winget-gui-test-{}.log", request.id));
    let queue = Queue::start(
        Box::new(move |request, control| winget::run(request, control, log.clone())),
        Box::new(move |jobs| _ = send.lock().unwrap().send(jobs.to_vec())),
    );
    queue.enqueue(vec![request]);
    let mut states = Vec::new();
    loop {
        let jobs = changes.recv_timeout(Duration::from_secs(300)).expect("the job ends");
        let job = jobs[0].clone();
        if states.last() != Some(&job.state) {
            states.push(job.state);
        }
        if cancel && job.state == JobState::Downloading {
            queue.cancel(job.job_id);
        }
        if job.state.finished() {
            println!("{:?} {}: {states:?} {:?}", job.request.kind, job.request.id, job.error);
            return (job, states);
        }
    }
}

#[test]
#[ignore = "needs winget"]
fn finds_programs_by_name() {
    let winget = connect();
    println!("winget {:?}", winget.version());
    for (query, first) in [
        ("firefox", "Mozilla.Firefox"),
        ("7zip", "7zip.7zip"),
        ("visual studio code", "Microsoft.VisualStudioCode"),
        ("chrome", "Google.Chrome"),
        ("vlc", "VideoLAN.VLC"),
        ("spotify", "Spotify.Spotify"),
    ] {
        let found = timed(query, || winget.search(query, "en-US")).unwrap();
        println!("  {:?}", found.hits.iter().take(6).map(|hit| &hit.id).collect::<Vec<_>>());
        assert_eq!(found.hits[0].id, first);
    }
    let found = winget.search("zzz nothing is called this", "en-US").unwrap();
    assert!(found.hits.is_empty() && !found.truncated);
}

#[test]
#[ignore = "needs winget"]
fn knows_the_newest_versions() {
    let winget = connect();
    let hits = winget.search("firefox", "en-US").unwrap().hits;
    let versions = timed("10 versions", || winget.latest_versions(&hits[..10])).unwrap();
    assert_eq!(versions.len(), 10);
    timed("again", || winget.latest_versions(&hits[..10])).unwrap();
}

#[test]
#[ignore = "needs winget"]
fn lists_installed_apps_with_icons() {
    let winget = connect();
    let (apps, complete) = timed("installed", || winget.installed()).unwrap();
    println!("complete {complete}");
    timed("again", || winget.installed()).unwrap();
    assert!(!apps.is_empty());
    for (app, icon) in &apps {
        let icon = icon.load().map(|icon| icon.len());
        println!(
            "{:40.40} | {:45.45} | {:?} -> {:?} | {:?} | {:?} | {:?} | system {} | icon {icon:?}",
            app.name, app.id, app.version, app.update, app.catalog, app.scope, app.publisher, app.system
        );
    }
}

#[test]
#[ignore = "needs winget"]
fn describes_programs() {
    let winget = connect();
    for id in ["7zip.7zip", "Mozilla.Firefox", JQ] {
        let details = timed(id, || winget.details(id, Some("winget"), "de-DE")).unwrap();
        println!(
            "  {:?} {:?} {:?} {:?} {:?} elevation {} {} versions",
            details.name,
            details.publisher,
            details.latest,
            details.installer_type,
            details.scope,
            details.elevation,
            details.versions.len()
        );
        assert!(details.description.is_some() && details.latest.is_some());
    }
    let own = winget.installed().unwrap().0.into_iter().find(|(app, _)| app.catalog.is_none()).unwrap().0;
    let details = timed(&own.id, || winget.details(&own.id, None, "en-US")).unwrap();
    assert_eq!(details.installed, own.version);
    assert_eq!(winget.details("Nobody.Nothing", Some("winget"), "en-US").unwrap_err().code, ErrorCode::NotFound);
}

#[test]
#[ignore = "needs winget"]
fn installs_updates_and_removes() {
    let winget = connect();
    let versions = winget.details(JQ, Some("winget"), "en-US").unwrap().versions;
    println!("jq {versions:?}");
    let (installed, states) = run(job(JobKind::Install, JQ, Some(&versions[1])), false);
    assert_eq!(installed.state, JobState::Done);
    assert!(states.contains(&JobState::Working));

    let find = || winget.installed().unwrap().0.into_iter().map(|(app, _)| app).find(|app| app.id == JQ);
    let app = find().expect("jq is listed");
    assert_eq!((app.version.as_ref(), app.update.as_ref()), (Some(&versions[1]), Some(&versions[0])));
    assert!(winget.export().unwrap().0.ids().contains(&(JQ.into(), "winget".into())));

    assert_eq!(run(job(JobKind::Upgrade, JQ, None), false).0.state, JobState::Done);
    assert_eq!(find().unwrap().version.as_ref(), Some(&versions[0]));

    assert_eq!(run(job(JobKind::Uninstall, JQ, None), false).0.state, JobState::Done);
    assert!(find().is_none());
    assert_eq!(run(job(JobKind::Uninstall, JQ, None), false).0.error.unwrap().code, ErrorCode::NotFound);
}

#[test]
#[ignore = "needs winget"]
fn a_download_can_be_cancelled() {
    connect();
    assert_eq!(run(job(JobKind::Install, "VideoLAN.VLC", None), true).0.state, JobState::Cancelled);
}

#[test]
#[ignore = "needs winget"]
fn looks_up_the_ids_of_a_list() {
    let ids = [("mozilla.firefox".into(), "winget".into()), ("Nobody.Nothing".into(), "winget".into())];
    let found = connect().look_up(&ids).unwrap();
    assert_eq!(found[0].as_ref().unwrap().id, "Mozilla.Firefox");
    assert!(found[1].is_none());
}

/// Does something only where winget is missing: `Get-AppxPackage Microsoft.DesktopAppInstaller | Remove-AppxPackage`.
#[test]
#[ignore = "installs winget"]
fn sets_up_a_missing_winget() {
    prepare();
    let before = Winget::connect().map(|winget| winget.version()).map_err(crate::error::AppError::from);
    println!("before: {before:?}");
    if let Err(error) = before {
        assert_eq!(error.code, ErrorCode::WingetMissing);
        let steps = std::sync::Arc::new(Mutex::new(Vec::new()));
        let seen = steps.clone();
        let report = move |update: crate::model::SetupProgress| seen.lock().unwrap().push(format!("{:?}", update.step));
        let report = std::sync::Arc::new(report);
        let result = timed("setup", || {
            tauri::async_runtime::block_on(async {
                if std::env::var_os("WINGET_GUI_DOWNLOAD").is_some() {
                    crate::setup::download_latest(report).await
                } else {
                    crate::setup::install(report).await
                }
            })
        });
        let mut steps = steps.lock().unwrap().clone();
        steps.dedup();
        println!("{steps:?} {result:?}");
        assert_eq!(connect().search("7zip", "en-US").unwrap().hits[0].id, "7zip.7zip");
    }
}
