/** The contract between the interface and the Rust side (src-tauri/src/model.rs mirrors it). */

export type WingetState = 'ready' | 'missing' | 'blocked';

export interface Status {
  winget: WingetState;
  wingetVersion: string | null;
  appVersion: string;
  /** BCP 47 tag of the Windows display language, e.g. "de-DE". */
  locale: string;
  /** Accent colour of Windows as "#rrggbb": `light` for light backgrounds, `dark` for dark ones. */
  accent: { light: string; dark: string } | null;
}

export interface SearchHit {
  id: string;
  name: string;
  /** Id of the source it comes from; passed back unchanged. */
  catalog: string;
}

export interface SearchResult {
  hits: SearchHit[];
  /** More packages match than are returned. */
  truncated: boolean;
}

export type Scope = 'user' | 'machine';

export interface InstalledApp {
  id: string;
  name: string;
  publisher: string | null;
  version: string | null;
  /** Newer version winget can install, else null. Also null while the installed version is unknown. */
  update: string | null;
  /** Source winget can maintain it from; null for apps winget only knows from Windows' own list. */
  catalog: string | null;
  scope: Scope | null;
  /** Runtimes, codecs and frameworks other apps rely on. */
  system: boolean;
}

export interface Installed {
  apps: InstalledApp[];
  /** False when winget couldn't look for every update, for example without internet. */
  complete: boolean;
}

export interface Exported {
  /** False when apps may be missing in the file. */
  complete: boolean;
}

export interface Details {
  id: string;
  name: string;
  catalog: string | null;
  publisher: string | null;
  publisherUrl: string | null;
  description: string | null;
  homepage: string | null;
  supportUrl: string | null;
  privacyUrl: string | null;
  license: string | null;
  licenseUrl: string | null;
  releaseNotes: string | null;
  releaseNotesUrl: string | null;
  tags: string[];
  installed: string | null;
  latest: string | null;
  update: boolean;
  /** Newest first. */
  versions: string[];
  installerType: string | null;
  scope: Scope | null;
  /** The installer asks for administrator rights. */
  elevation: boolean;
}

export type JobKind = 'install' | 'upgrade' | 'uninstall';
export type JobState = 'queued' | 'downloading' | 'working' | 'done' | 'failed' | 'cancelled';

export interface JobRequest {
  kind: JobKind;
  id: string;
  name: string;
  catalog: string | null;
  /** A certain version; the newest without it. */
  version?: string | null;
}

export type ErrorCode =
  | 'no_network'
  | 'hash_mismatch'
  | 'no_installer'
  | 'needs_admin'
  | 'app_in_use'
  | 'other_install_running'
  | 'disk_full'
  | 'reboot_first'
  | 'already_installed'
  | 'newer_installed'
  | 'blocked_by_policy'
  | 'missing_dependency'
  | 'not_found'
  | 'not_supported'
  | 'installer_failed'
  | 'winget_missing'
  | 'connection_lost'
  | 'still_installed'
  | 'stopped_waiting'
  | 'unknown';

export interface AppError {
  code: ErrorCode;
  /** Technical detail for a bug report, e.g. "0x8A150011" or "exit code 1603". */
  detail: string | null;
}

export interface Job extends JobRequest {
  jobId: number;
  state: JobState;
  /** 0..1 within the current state; null when unknown. */
  progress: number | null;
  bytesDone: number | null;
  bytesTotal: number | null;
  error: AppError | null;
  /** Windows has to restart to finish. */
  reboot: boolean;
  /** Done without an error, but Windows still lists the old version. */
  unchanged: boolean;
  hasLog: boolean;
}

export type SetupStep = 'register' | 'download' | 'install' | 'done';

export interface SetupProgress {
  step: SetupStep;
  progress: number | null;
}

export interface AppUpdate {
  version: string;
  notes: string | null;
}

export interface ImportPreview {
  /** Apps from the list that are not on this PC yet. */
  missing: JobRequest[];
  installed: number;
  /** Ids no source knows. */
  unknown: string[];
}

/** Every call rejects with an `AppError`. */
export abstract class Backend {
  abstract status(): Promise<Status>;
  /** Installs or repairs winget itself; progress arrives through `onSetup`. */
  abstract repairWinget(): Promise<void>;

  abstract search(query: string): Promise<SearchResult>;
  /** Newest version per id. Slow (winget loads it online): ask for the rows in view, in small batches. */
  abstract latestVersions(hits: SearchHit[]): Promise<Record<string, string>>;
  abstract installed(): Promise<Installed>;
  /** Fetches the newest catalog, then resolves; follow up with `installed()`. */
  abstract refreshCatalog(): Promise<void>;
  abstract details(id: string, catalog: string | null): Promise<Details>;
  /** Icons of installed apps as data URLs; ids without an icon are left out. */
  abstract icons(ids: string[]): Promise<Record<string, string>>;

  abstract jobs(): Promise<Job[]>;
  /** One job runs at a time, the rest waits. A package that is already waiting or running is not added twice. */
  abstract enqueue(requests: JobRequest[]): Promise<void>;
  /** Takes back a waiting job or stops a download. Does nothing once the installer runs. */
  abstract cancel(jobId: number): Promise<void>;
  /** Leaves a running installer alone and goes on with the next job. The job ends as failed with `stopped_waiting`. */
  abstract stopWaiting(jobId: number): Promise<void>;
  abstract retry(jobId: number): Promise<void>;
  abstract clearFinished(): Promise<void>;
  abstract openLog(jobId: number): Promise<void>;

  /** Asks where to save a list winget itself can import; null when the user closes the dialog. */
  abstract exportList(): Promise<Exported | null>;
  /** Asks for such a list; null when the user closes the dialog. */
  abstract importList(): Promise<ImportPreview | null>;

  abstract openUrl(url: string): Promise<void>;
  abstract checkAppUpdate(): Promise<AppUpdate | null>;
  /** Downloads and installs it; the app restarts by itself. */
  abstract installAppUpdate(): Promise<void>;

  /** The whole job list after every change. */
  abstract onJobs(handler: (jobs: Job[]) => void): void;
  abstract onSetup(handler: (progress: SetupProgress) => void): void;
  /** The user wants to close the window while jobs run. */
  abstract onCloseBlocked(handler: () => void): void;
  /** Closes the window anyway. */
  abstract closeAnyway(): Promise<void>;
}
