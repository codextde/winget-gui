import { InvokeArgs, invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  AppUpdate,
  Backend,
  Details,
  Exported,
  ImportPreview,
  Installed,
  Job,
  JobRequest,
  SearchHit,
  SearchResult,
  SetupProgress,
  Status,
} from './api';
import { toAppError } from './errors';

async function call<T>(command: string, args?: InvokeArgs): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (reason) {
    throw toAppError(reason);
  }
}

export class TauriBackend extends Backend {
  status = () => call<Status>('status');
  repairWinget = () => call<void>('repair_winget');

  search = (query: string) => call<SearchResult>('search', { query });
  latestVersions = (hits: SearchHit[]) => call<Record<string, string>>('latest_versions', { hits });
  installed = () => call<Installed>('installed');
  refreshCatalog = () => call<void>('refresh_catalog');
  details = (id: string, catalog: string | null) => call<Details>('details', { id, catalog });
  icons = (ids: string[]) => call<Record<string, string>>('icons', { ids });

  jobs = () => call<Job[]>('jobs');
  enqueue = (requests: JobRequest[]) => call<void>('enqueue', { requests });
  cancel = (jobId: number) => call<void>('cancel', { jobId });
  stopWaiting = (jobId: number) => call<void>('stop_waiting', { jobId });
  retry = (jobId: number) => call<void>('retry', { jobId });
  clearFinished = () => call<void>('clear_finished');
  openLog = (jobId: number) => call<void>('open_log', { jobId });

  exportList = () => call<Exported | null>('export_list');
  importList = () => call<ImportPreview | null>('import_list');

  openUrl = (url: string) => call<void>('open_url', { url });
  checkAppUpdate = () => call<AppUpdate | null>('check_app_update');
  installAppUpdate = () => call<void>('install_app_update');
  closeAnyway = () => call<void>('close_anyway');

  onJobs(handler: (jobs: Job[]) => void): void {
    void listen<Job[]>('jobs', (event) => handler(event.payload));
  }

  onSetup(handler: (progress: SetupProgress) => void): void {
    void listen<SetupProgress>('setup', (event) => handler(event.payload));
  }

  onCloseBlocked(handler: () => void): void {
    void listen('close-blocked', () => handler());
  }
}
