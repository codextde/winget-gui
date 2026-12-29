import { TestBed } from '@angular/core/testing';
import { Backend, Installed, InstalledApp, Job } from './api';
import { IgnoreList } from './ignore-list';
import { Jobs } from './jobs';
import { Library } from './library';

const app = (id: string, change: Partial<InstalledApp> = {}): InstalledApp => ({
  id,
  name: id,
  publisher: null,
  version: '1.0',
  update: null,
  catalog: 'winget',
  scope: null,
  system: false,
  ...change,
});

const job = (state: Job['state']): Job => ({
  kind: 'install',
  id: 'New.App',
  name: 'New App',
  catalog: null,
  jobId: 1,
  state,
  progress: null,
  bytesDone: null,
  bytesTotal: null,
  error: null,
  reboot: false,
  hasLog: false,
});

class FakeBackend {
  readonly answers: ((apps: InstalledApp[], complete?: boolean) => void)[] = [];
  emit: (jobs: Job[]) => void = () => undefined;
  readonly cancelled: number[] = [];
  installed = () =>
    new Promise<Installed>((answer) =>
      this.answers.push((apps, complete = true) => answer({ apps, complete })),
    );
  cancel = async (jobId: number) => void this.cancelled.push(jobId);
  icons = async () => ({});
  jobs = async (): Promise<Job[]> => [];
  onJobs = (handler: (jobs: Job[]) => void) => (this.emit = handler);
}

const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('Library and Jobs', () => {
  let backend: FakeBackend;

  beforeEach(() => {
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    });
    backend = new FakeBackend();
    TestBed.configureTestingModule({ providers: [{ provide: Backend, useValue: backend }] });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('keeps the newest list when an older request answers last', async () => {
    const library = TestBed.inject(Library);
    const first = library.load();
    void library.load();
    backend.answers[1]([app('New')]);
    backend.answers[0]([app('Old')]);
    await first;
    expect(library.apps()?.map((entry) => entry.id)).toEqual(['New']);
    expect(library.loading()).toBe(false);
  });

  it('counts ignored updates apart, and remembers them', async () => {
    const library = TestBed.inject(Library);
    const loading = library.load();
    backend.answers[0]([app('A', { update: '2.0' }), app('B', { update: '2.0' }), app('C')]);
    await loading;
    TestBed.inject(IgnoreList).add('A');
    expect(library.updates().map((entry) => entry.id)).toEqual(['B']);
    expect(library.ignoredUpdates().map((entry) => entry.id)).toEqual(['A']);

    TestBed.resetTestingModule();
    expect([...TestBed.inject(IgnoreList).ids()]).toEqual(['A']);
    TestBed.inject(IgnoreList).remove('A');
    expect(TestBed.inject(IgnoreList).ids().size).toBe(0);
  });

  it('survives a broken ignore list', () => {
    localStorage.setItem('winget-gui.ignored-updates', '{oops');
    expect(TestBed.inject(IgnoreList).ids().size).toBe(0);
  });

  it('reads the installed apps again when a job ends, and stays busy until then', async () => {
    const jobs = TestBed.inject(Jobs);
    backend.emit([job('working')]);
    expect(backend.answers).toHaveLength(0);
    backend.emit([job('done')]);
    expect(backend.answers).toHaveLength(1);
    expect(jobs.stateOf('New.App').kind).toBe('busy');
    backend.answers[0]([app('New.App')]);
    await tick();
    expect(jobs.stateOf('New.App').kind).toBe('installed');
  });

  it('shows a failure right away, while the list is read again', () => {
    const jobs = TestBed.inject(Jobs);
    backend.emit([job('working')]);
    backend.emit([job('failed')]);
    expect(backend.answers).toHaveLength(1);
    expect(jobs.stateOf('New.App').kind).not.toBe('busy');
  });

  it('reads again after a job cancelled on the way, but not after one that only waited', () => {
    const jobs = TestBed.inject(Jobs);
    backend.emit([job('queued')]);
    backend.emit([job('cancelled')]);
    expect(backend.answers).toHaveLength(0);
    expect(jobs.busy()).toBe(false);

    backend.emit([{ ...job('downloading'), jobId: 2 }]);
    backend.emit([{ ...job('cancelled'), jobId: 2 }]);
    expect(backend.answers).toHaveLength(1);
  });

  it('knows when winget could not look for every update', async () => {
    const library = TestBed.inject(Library);
    const loading = library.load();
    backend.answers[0]([app('A')], false);
    await loading;
    expect(library.complete()).toBe(false);
  });

  it('lets go of a running installer only once it takes suspiciously long', () => {
    vi.useFakeTimers();
    const jobs = TestBed.inject(Jobs);
    backend.emit([job('working')]);
    jobs.cancel(job('working'));
    expect(backend.cancelled).toEqual([]);

    vi.advanceTimersByTime(3 * 60_000);
    expect(jobs.hanging()).toBe(1);
    jobs.cancel(job('working'));
    expect(backend.cancelled).toEqual([1]);

    backend.emit([job('failed')]);
    expect(jobs.hanging()).toBeNull();
    vi.useRealTimers();
  });
});
