import { Injectable, computed, inject, signal } from '@angular/core';
import { I18n } from '../i18n/i18n';
import { AppRef, RowState, canCancel, isFinished, rowState } from './row-state';
import { Backend, InstalledApp, Job, JobRequest } from './api';
import { IgnoreList } from './ignore-list';
import { AppWithUpdate, Library } from './library';
import { Notices } from './notices';

/** After this long an installer probably waits for something nobody sees. */
const PATIENCE = 3 * 60_000;

/** Installs, updates and removals: what runs, what waits, how it ended. */
@Injectable({ providedIn: 'root' })
export class Jobs {
  private readonly backend = inject(Backend);
  private readonly library = inject(Library);
  private readonly ignoreList = inject(IgnoreList);
  private readonly notices = inject(Notices);
  private readonly i18n = inject(I18n);
  private heard = false;
  private readonly settling = signal<ReadonlySet<number>>(new Set());
  private patience: { jobId: number; timer: ReturnType<typeof setTimeout> } | undefined;

  readonly list = signal<Job[]>([]);
  /** The app the user is asked about before it is removed. */
  readonly removal = signal<InstalledApp | null>(null);

  /** The job whose installer has been running suspiciously long. */
  readonly hanging = signal<number | null>(null);
  /** Names of the apps Windows has to restart for, by id. Stays when their jobs are cleared. */
  readonly restarts = signal<ReadonlyMap<string, string>>(new Map());

  readonly unfinished = computed(() => this.list().filter((job) => !isFinished(job)));
  readonly cancellable = computed(() => this.unfinished().filter(canCancel));
  readonly busy = computed(() => this.unfinished().length > 0);
  readonly current = computed(
    () => this.unfinished().find((job) => job.state !== 'queued') ?? this.unfinished().at(0),
  );
  readonly byApp = computed(() => new Map(this.list().map((job) => [job.id, job])));

  constructor() {
    this.backend.onJobs((jobs) => this.receive(jobs));
  }

  load(): void {
    void this.notices.watch(this.loadOnce());
  }

  stateOf(id: string): RowState {
    const job = this.byApp().get(id);
    return rowState({
      app: this.library.byId().get(id),
      job,
      settling: job !== undefined && this.settling().has(job.jobId),
      ignored: this.ignoreList.ids().has(id),
      known: this.library.known(),
    });
  }

  install(app: AppRef, version?: string): void {
    this.enqueue([request('install', app, version)]);
  }

  update(apps: readonly AppRef[], version?: string): void {
    this.enqueue(apps.map((app) => request('upgrade', app, version)));
  }

  updateAll(apps: readonly AppWithUpdate[]): void {
    this.update(apps.filter((app) => this.stateOf(app.id).kind !== 'busy'));
  }

  enqueue(requests: JobRequest[]): void {
    void this.notices.watch(this.backend.enqueue(requests));
  }

  confirmRemoval(): void {
    const app = this.removal();
    this.removal.set(null);
    if (app) this.enqueue([request('uninstall', app)]);
  }

  cancel(job: Job): void {
    if (canCancel(job)) void this.notices.watch(this.backend.cancel(job.jobId));
  }

  /** What waits goes first: the end of a download would start the next job. */
  cancelAll(): void {
    [...this.cancellable()].reverse().forEach((job) => this.cancel(job));
  }

  stopWaiting(job: Job): void {
    void this.notices.watch(this.backend.stopWaiting(job.jobId));
  }

  retry(job: Job): void {
    void this.notices.watch(this.backend.retry(job.jobId));
  }

  openLog(job: Job): void {
    void this.notices.watch(this.backend.openLog(job.jobId));
  }

  clearFinished(): void {
    void this.notices.watch(this.backend.clearFinished());
  }

  private async loadOnce(): Promise<void> {
    const jobs = await this.backend.jobs();
    if (this.heard) return;
    this.list.set(jobs);
    this.rememberRestarts(jobs);
    this.watch(jobs.find((job) => job.state === 'working'));
  }

  private receive(jobs: Job[]): void {
    this.heard = true;
    const running = new Set(this.unfinished().map((job) => job.jobId));
    const waiting = new Set(
      this.list()
        .filter((job) => job.state === 'queued')
        .map((job) => job.jobId),
    );
    const known = new Set(this.list().map((job) => job.jobId));
    const ended = jobs.filter(
      (job) => isFinished(job) && (running.has(job.jobId) || !known.has(job.jobId)),
    );
    // Even a cancelled job may have removed the old version before it asked for administrator rights.
    const changed = ended.some((job) => job.state !== 'cancelled' || !waiting.has(job.jobId));
    const done = ended
      .filter((job) => job.state === 'done' && !job.unchanged)
      .map((job) => job.jobId);

    if (done.length) this.settling.update((ids) => new Set([...ids, ...done]));
    this.list.set(jobs);
    this.rememberRestarts(jobs);
    this.watch(jobs.find((job) => job.state === 'working'));
    ended.forEach((job) => this.announce(job));

    if (changed) {
      void this.library.load().then(() => {
        this.settling.update((ids) => new Set([...ids].filter((id) => !done.includes(id))));
      });
    }
  }

  private rememberRestarts(jobs: Job[]): void {
    const apps = jobs.filter((job) => job.reboot && !this.restarts().has(job.id));
    if (!apps.length) return;
    this.restarts.update((known) => {
      return new Map([...known, ...apps.map(({ id, name }) => [id, name] as const)]);
    });
  }

  private watch(job: Job | undefined): void {
    if (job?.jobId === this.patience?.jobId) return;
    clearTimeout(this.patience?.timer);
    this.hanging.set(null);
    this.patience = job && {
      jobId: job.jobId,
      timer: setTimeout(() => this.hanging.set(job.jobId), PATIENCE),
    };
  }

  private announce(job: Job): void {
    const t = this.i18n.t();
    if (job.state === 'done') {
      const done = job.unchanged ? t.unchanged(job.name) : t.done[job.kind](job.name);
      this.notices.announcement.set(job.reboot ? `${done}. ${t.restartNeeded(job.name)}` : done);
    } else if (job.state === 'cancelled') {
      this.notices.announcement.set(t.wasCancelled(job.name));
    } else {
      const reason = t.errors[job.error?.code ?? 'unknown'].title;
      this.notices.announcement.set(`${t.failed[job.kind](job.name)}. ${reason}`);
    }
  }
}

function request(kind: JobRequest['kind'], app: AppRef, version?: string): JobRequest {
  const { id, name, catalog } = app;
  return { kind, id, name, catalog, version: version ?? null };
}
