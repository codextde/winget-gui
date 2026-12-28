import { TestBed } from '@angular/core/testing';
import { Backend, InstalledApp, Job } from './api';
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
  readonly answers: ((apps: InstalledApp[]) => void)[] = [];
  emit: (jobs: Job[]) => void = () => undefined;
  installed = () => new Promise<InstalledApp[]>((answer) => this.answers.push(answer));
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

  it('does not read anything again after a cancelled job', () => {
    const jobs = TestBed.inject(Jobs);
    backend.emit([job('downloading')]);
    backend.emit([job('cancelled')]);
    expect(backend.answers).toHaveLength(0);
    expect(jobs.busy()).toBe(false);
  });
});
