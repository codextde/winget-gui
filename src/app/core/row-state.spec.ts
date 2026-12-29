import { AppError, InstalledApp, Job, JobState } from './api';
import { RowFacts, canCancel, fraction, rowState } from './row-state';

const app: InstalledApp = {
  id: 'Git.Git',
  name: 'Git',
  publisher: null,
  version: '2.52.0',
  update: null,
  catalog: 'winget',
  scope: 'machine',
  system: false,
};

const job = (state: JobState, change: Partial<Job> = {}): Job => ({
  kind: 'install',
  id: 'Git.Git',
  name: 'Git',
  catalog: 'winget',
  jobId: 1,
  state,
  progress: null,
  bytesDone: null,
  bytesTotal: null,
  error: null,
  reboot: false,
  unchanged: false,
  hasLog: false,
  ...change,
});

const kind = (facts: Partial<RowFacts>) =>
  rowState({
    app: undefined,
    job: undefined,
    settling: false,
    ignored: false,
    known: true,
    ...facts,
  }).kind;

describe('rowState', () => {
  it('offers what makes sense without a job', () => {
    expect(kind({})).toBe('install');
    expect(kind({ known: false })).toBe('loading');
    expect(kind({ app })).toBe('installed');
    expect(kind({ app: { ...app, update: '2.53.0' } })).toBe('update');
    expect(kind({ app: { ...app, update: '2.53.0' }, ignored: true })).toBe('installed');
  });

  it('shows progress while a job waits or runs', () => {
    for (const state of ['queued', 'downloading', 'working'] as const) {
      expect(kind({ job: job(state) })).toBe('busy');
      expect(kind({ app, job: job(state, { kind: 'uninstall' }) })).toBe('busy');
    }
  });

  it('stays busy after a job until the installed apps are read again', () => {
    expect(kind({ job: job('done'), settling: true })).toBe('busy');
    expect(kind({ app, job: job('done') })).toBe('installed');
  });

  it('believes the list, not the job, about what is installed', () => {
    expect(kind({ job: job('done') })).toBe('install');
    expect(kind({ app, job: job('done', { kind: 'uninstall' }) })).toBe('installed');
  });

  it('never shows a failure as success', () => {
    const outdated = { ...app, update: '2.53.0' };
    expect(kind({ job: job('failed') })).toBe('failed');
    expect(kind({ app: outdated, job: job('failed', { kind: 'upgrade' }) })).toBe('failed');
  });

  it('goes back to the normal button where trying again is pointless', () => {
    const error: AppError = { code: 'no_installer', detail: null };
    expect(kind({ job: job('failed', { error }) })).toBe('install');
    expect(kind({ app, job: job('failed', { kind: 'uninstall' }) })).toBe('installed');
    expect(kind({ job: job('cancelled') })).toBe('install');
  });
});

describe('canCancel', () => {
  it('leaves a running installer alone', () => {
    expect(canCancel(job('queued'))).toBe(true);
    expect(canCancel(job('downloading'))).toBe(true);
    expect(canCancel(job('working'))).toBe(false);
    expect(canCancel(job('done'))).toBe(false);
  });
});

describe('fraction', () => {
  it('prefers bytes and admits when it knows nothing', () => {
    expect(fraction(job('downloading', { bytesDone: 25, bytesTotal: 100, progress: 0.9 }))).toBe(
      0.25,
    );
    expect(fraction(job('working', { progress: 0.5 }))).toBe(0.5);
    expect(fraction(job('downloading', { bytesDone: 25, bytesTotal: 0 }))).toBeNull();
  });
});
