//! What crosses to the interface; `src/app/core/api.ts` is the other side.

use serde::{Deserialize, Serialize};

/// This app in winget's catalog. It updates itself, and its installer closes it: the jobs after it would never run.
pub const OURSELVES: &str = "Codext.WingetGUI";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum WingetState {
    Ready,
    Missing,
    Blocked,
}

#[derive(Clone, Debug, Serialize)]
pub struct Accent {
    pub light: String,
    pub dark: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub winget: WingetState,
    pub winget_version: Option<String>,
    pub app_version: String,
    pub locale: String,
    pub accent: Option<Accent>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SearchHit {
    pub id: String,
    pub name: String,
    pub catalog: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct SearchResult {
    pub hits: Vec<SearchHit>,
    pub truncated: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Scope {
    User,
    Machine,
}

#[derive(Clone, Debug, Serialize)]
pub struct InstalledApp {
    pub id: String,
    pub name: String,
    pub publisher: Option<String>,
    pub version: Option<String>,
    pub update: Option<String>,
    pub catalog: Option<String>,
    pub scope: Option<Scope>,
    pub system: bool,
}

#[derive(Clone, Copy, Debug, Serialize)]
pub struct Exported {
    /// False when apps may be missing in the file.
    pub complete: bool,
}

#[derive(Clone, Debug, Serialize)]
pub struct Installed {
    pub apps: Vec<InstalledApp>,
    /// False when winget could not look for every update, for example without internet.
    pub complete: bool,
}

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Details {
    pub id: String,
    pub name: String,
    pub catalog: Option<String>,
    pub publisher: Option<String>,
    pub publisher_url: Option<String>,
    pub description: Option<String>,
    pub homepage: Option<String>,
    pub support_url: Option<String>,
    pub privacy_url: Option<String>,
    pub license: Option<String>,
    pub license_url: Option<String>,
    pub release_notes: Option<String>,
    pub release_notes_url: Option<String>,
    pub tags: Vec<String>,
    pub installed: Option<String>,
    pub latest: Option<String>,
    pub update: bool,
    pub versions: Vec<String>,
    pub installer_type: Option<String>,
    pub scope: Option<Scope>,
    pub elevation: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum JobKind {
    Install,
    Upgrade,
    Uninstall,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum JobState {
    Queued,
    Downloading,
    Working,
    Done,
    Failed,
    Cancelled,
}

impl JobState {
    pub fn finished(self) -> bool {
        matches!(self, Self::Done | Self::Failed | Self::Cancelled)
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct JobRequest {
    pub kind: JobKind,
    pub id: String,
    pub name: String,
    pub catalog: Option<String>,
    #[serde(default)]
    pub version: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Job {
    pub job_id: u32,
    #[serde(flatten)]
    pub request: JobRequest,
    pub state: JobState,
    pub progress: Option<f64>,
    pub bytes_done: Option<u64>,
    pub bytes_total: Option<u64>,
    pub error: Option<crate::error::AppError>,
    pub reboot: bool,
    /// Done, but Windows still lists the old version.
    pub unchanged: bool,
    pub has_log: bool,
    #[serde(skip)]
    pub log: Option<std::path::PathBuf>,
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum SetupStep {
    Register,
    Download,
    Install,
    Done,
}

#[derive(Clone, Copy, Debug, Serialize)]
pub struct SetupProgress {
    pub step: SetupStep,
    pub progress: Option<f64>,
}

#[derive(Clone, Debug, Serialize)]
pub struct AppUpdate {
    pub version: String,
    pub notes: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct ImportPreview {
    pub missing: Vec<JobRequest>,
    pub installed: usize,
    pub unknown: Vec<String>,
}
