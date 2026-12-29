import {
  AppError,
  AppUpdate,
  Backend,
  Details,
  Exported,
  ImportPreview,
  Installed,
  InstalledApp,
  Job,
  JobRequest,
  SearchHit,
  SearchResult,
  SetupProgress,
  Status,
  WingetState,
} from './api';
import { CATALOG, INSTALLED } from './demo-data';
import { isFinished } from './row-state';

const SOURCE = 'winget';
const BROKEN = 'Audacity.Audacity';
const NEEDS_RESTART = 'Docker.DockerDesktop';
const MAX_HITS = 50;

const lines = (text: string) =>
  text
    .trim()
    .split('\n')
    .map((line) => line.split('|'));

/**
 * Plays winget inside a normal browser. The address picks the situation: `?state=missing|blocked`,
 * `?lang=de`, `?updates=none`, `?fail=installed`, `?incomplete` (winget couldn't look for all updates), `?slow`,
 * `?hang` (an installer that never ends), `?unchanged` (updates without effect), `?release` (a newer Winget GUI), `?accent=c42b1c`; `dispatchEvent(new Event('demo-close'))` plays the closing window.
 */
export class DemoBackend extends Backend {
  private readonly catalog = lines(CATALOG).map(([id, name, version]) => ({ id, name, version }));
  private apps: InstalledApp[];
  private queue: Job[] = [];
  private lastJob = 0;
  private winget: WingetState;
  private emitJobs: (jobs: Job[]) => void = () => undefined;
  private emitSetup: (progress: SetupProgress) => void = () => undefined;

  constructor(private readonly options: URLSearchParams) {
    super();
    const state = options.get('state');
    this.winget = state === 'missing' || state === 'blocked' ? state : 'ready';
    this.apps = lines(INSTALLED).map(([id, name, publisher, version, flags]) => ({
      id,
      name,
      publisher: publisher || null,
      version: version || null,
      update: null,
      catalog: flags.includes('l') ? null : SOURCE,
      scope: flags.includes('m') ? 'machine' : 'user',
      system: flags.includes('s'),
    }));
    for (const app of this.apps) {
      const latest = this.latest(app.id);
      if (!latest || !app.version || latest === app.version) continue;
      if (options.get('updates') === 'none') app.version = latest;
      else app.update = latest;
    }
  }

  async status(): Promise<Status> {
    await this.wait(60);
    const accent = this.options.get('accent');
    return {
      winget: this.winget,
      wingetVersion: this.winget === 'ready' ? '1.29.380' : null,
      appVersion: '1.0.0',
      locale: this.options.get('lang') === 'de' ? 'de-DE' : 'en-US',
      accent: accent ? { light: `#${accent}`, dark: `#${accent}` } : null,
    };
  }

  async repairWinget(): Promise<void> {
    this.emitSetup({ step: 'register', progress: null });
    await this.wait(900);
    for (let progress = 0; progress <= 1; progress += 0.04) {
      this.emitSetup({ step: 'download', progress });
      await this.wait(80);
    }
    this.emitSetup({ step: 'install', progress: null });
    await this.wait(1500);
    this.emitSetup({ step: 'done', progress: 1 });
    this.winget = 'ready';
  }

  async search(query: string): Promise<SearchResult> {
    await this.wait(120 + Math.random() * 250);
    const words = query.toLowerCase().split(/\s+/);
    const hits = this.catalog
      .filter(({ id, name }) => words.every((word) => `${id} ${name}`.toLowerCase().includes(word)))
      .map(({ id, name }) => ({ id, name, catalog: SOURCE }));
    return { hits: hits.slice(0, MAX_HITS), truncated: hits.length > MAX_HITS };
  }

  async latestVersions(hits: SearchHit[]): Promise<Record<string, string>> {
    await this.wait(700);
    return Object.fromEntries(hits.map(({ id }) => [id, this.latest(id) ?? '1.0.0']));
  }

  async installed(): Promise<Installed> {
    await this.wait(450);
    if (this.options.get('fail') === 'installed') {
      throw { code: 'connection_lost', detail: '0x800706BA' } satisfies AppError;
    }
    return {
      apps: this.apps.map((app) => ({ ...app })),
      complete: !this.options.has('incomplete'),
    };
  }

  refreshCatalog = () => this.wait(1400);

  async details(id: string): Promise<Details> {
    await this.wait(500 + Math.random() * 500);
    const app = this.apps.find((entry) => entry.id === id);
    const known = this.catalog.find((entry) => entry.id === id);
    const [publisher] = id.split('.');
    const site = `https://www.${publisher.toLowerCase().replace(/[^a-z0-9]/g, '')}.org`;
    const nothing = {
      publisherUrl: null,
      description: null,
      homepage: null,
      supportUrl: null,
      privacyUrl: null,
      license: null,
      licenseUrl: null,
      releaseNotes: null,
      releaseNotesUrl: null,
    };
    const base = {
      ...nothing,
      id,
      name: app?.name ?? known?.name ?? id,
      publisher: app?.publisher ?? publisher,
      installed: app?.version ?? null,
      scope: app?.scope ?? null,
    };
    if (!known) {
      const none = { catalog: null, tags: [], latest: null, versions: [], installerType: null };
      return { ...base, ...none, update: false, elevation: false };
    }
    return {
      ...base,
      catalog: SOURCE,
      publisherUrl: site,
      description: `${known.name} is a free program for Windows, macOS and Linux.\nIt is maintained by ${base.publisher} and a community of volunteers, gets regular security updates and works without an account.`,
      homepage: site,
      supportUrl: `${site}/support`,
      privacyUrl: `${site}/privacy`,
      license: 'MPL-2.0',
      licenseUrl: `${site}/license`,
      releaseNotes: 'Fixes a crash when opening very large files.\nStarts faster on battery power.',
      releaseNotesUrl: `${site}/releases/${known.version}`,
      tags: ['cross-platform', 'foss', 'open-source', 'desktop'],
      latest: known.version,
      update: !!app?.update,
      versions: [
        ...new Set([known.version, app?.version ?? known.version, ...older(known.version)]),
      ],
      installerType: app?.scope === 'user' ? 'nullsoft' : 'exe',
      elevation: app?.scope !== 'user',
    };
  }

  /** Outside Windows nobody can read the real ones; the logos of Discover take their place. */
  icons = async () => ({});

  jobs = async () => this.queue;

  async enqueue(requests: JobRequest[]): Promise<void> {
    for (const request of requests) {
      if (this.queue.some((job) => job.id === request.id && !isFinished(job))) continue;
      this.queue = this.queue.filter((job) => job.id !== request.id);
      this.queue.push({
        ...request,
        jobId: ++this.lastJob,
        state: 'queued',
        progress: null,
        bytesDone: null,
        bytesTotal: null,
        error: null,
        reboot: false,
        unchanged: false,
        hasLog: false,
      });
    }
    const idle = this.queue.every((job) => job.state === 'queued' || isFinished(job));
    this.publish();
    if (idle) void this.work();
  }

  async cancel(jobId: number): Promise<void> {
    const job = this.queue.find((entry) => entry.jobId === jobId);
    if (job?.state === 'queued' || job?.state === 'downloading') {
      this.change(jobId, { state: 'cancelled', progress: null, bytesDone: null, bytesTotal: null });
    }
  }

  async stopWaiting(jobId: number): Promise<void> {
    if (this.stateOf(jobId) !== 'working') return;
    this.change(jobId, { state: 'failed', error: { code: 'stopped_waiting', detail: null } });
  }

  async retry(jobId: number): Promise<void> {
    const job = this.queue.find((entry) => entry.jobId === jobId);
    if (!job) return;
    const { kind, id, name, catalog, version } = job;
    await this.enqueue([{ kind, id, name, catalog, version }]);
  }

  async clearFinished(): Promise<void> {
    this.queue = this.queue.filter((job) => !isFinished(job));
    this.publish();
  }

  openLog = () => this.wait(50);

  async exportList(): Promise<Exported> {
    await this.wait(400);
    return { complete: !this.options.has('incomplete') };
  }

  async importList(): Promise<ImportPreview> {
    await this.wait(300);
    const missing = this.catalog
      .filter(({ id }) => !this.apps.some((app) => app.id === id) && !id.startsWith('Mozilla.'))
      .filter((_, index) => index % 8 === 3)
      .slice(0, 12)
      .map(({ id, name }) => ({ kind: 'install' as const, id, name, catalog: SOURCE }));
    return { missing, installed: 21, unknown: ['WhatsApp.WhatsApp', 'Contoso.TimeTracker'] };
  }

  async openUrl(url: string): Promise<void> {
    window.open(url, '_blank', 'noopener');
  }

  async checkAppUpdate(): Promise<AppUpdate | null> {
    await this.wait(300);
    return this.options.has('release') ? { version: '1.1.0', notes: null } : null;
  }

  installAppUpdate = () => this.wait(2500);
  closeAnyway = () => this.wait(0);

  onJobs(handler: (jobs: Job[]) => void): void {
    this.emitJobs = handler;
  }

  onSetup(handler: (progress: SetupProgress) => void): void {
    this.emitSetup = handler;
  }

  onCloseBlocked(handler: () => void): void {
    window.addEventListener('demo-close', handler);
  }

  private async work(): Promise<void> {
    for (;;) {
      const job = this.queue.find((entry) => entry.state === 'queued');
      if (!job) return;
      await this.run(job);
    }
  }

  private async run({ jobId, kind, id, name, catalog, version }: Job): Promise<void> {
    if (kind !== 'uninstall') {
      this.change(jobId, { state: 'downloading' });
      await this.wait(500);
      const bytesTotal = (20 + ((id.length * 37) % 140)) * 1024 ** 2;
      for (let progress = 0; progress <= 1; progress += 0.025) {
        if (this.stateOf(jobId) !== 'downloading') return;
        this.change(jobId, { progress, bytesTotal, bytesDone: Math.round(bytesTotal * progress) });
        await this.wait(75);
      }
      if (this.stateOf(jobId) !== 'downloading') return;
    }

    const over = { progress: null, bytesDone: null, bytesTotal: null };
    if (id === BROKEN) {
      const error: AppError = { code: 'hash_mismatch', detail: '0x8A150011' };
      this.change(jobId, { ...over, state: 'failed', error, hasLog: true });
      return;
    }
    this.change(jobId, { ...over, state: 'working' });
    while (this.options.has('hang') && this.stateOf(jobId) === 'working') await this.wait(200);
    await this.wait(1800);
    if (this.stateOf(jobId) !== 'working') return;

    if (kind === 'upgrade' && this.options.has('unchanged')) {
      this.change(jobId, { state: 'done', unchanged: true });
      return;
    }
    const app = this.apps.find((entry) => entry.id === id);
    if (kind === 'uninstall') {
      this.apps = this.apps.filter((entry) => entry.id !== id);
    } else {
      const latest = this.latest(id);
      const now = version ?? latest;
      this.apps = this.apps.filter((entry) => entry !== app);
      this.apps.push({
        id,
        name: app?.name ?? name,
        publisher: app?.publisher ?? id.split('.')[0],
        version: now,
        update: latest === now ? null : latest,
        catalog: catalog ?? SOURCE,
        scope: app?.scope ?? 'user',
        system: app?.system ?? false,
      });
    }
    this.change(jobId, { state: 'done', hasLog: true, reboot: id === NEEDS_RESTART });
  }

  private latest(id: string): string | null {
    return this.catalog.find((entry) => entry.id === id)?.version ?? null;
  }

  private stateOf(jobId: number) {
    return this.queue.find((job) => job.jobId === jobId)?.state;
  }

  private change(jobId: number, change: Partial<Job>): void {
    this.queue = this.queue.map((job) => (job.jobId === jobId ? { ...job, ...change } : job));
    this.publish();
  }

  private publish(): void {
    this.emitJobs(this.queue);
  }

  private wait(time: number): Promise<void> {
    const factor = this.options.has('slow') ? 5 : 1;
    return new Promise((resolve) => setTimeout(resolve, time * factor));
  }
}

/** A few versions before this one, counting its second number down. */
function older(version: string): string[] {
  const [major, minor = '0', ...rest] = version.split('.');
  return [1, 2, 3, 4]
    .map((step) => parseInt(minor, 10) - step)
    .filter((number) => number >= 0)
    .map((number) => [major, number, ...rest.map(() => '0')].join('.'));
}
