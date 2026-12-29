import { Job } from '../core/api';
import { fraction, isFinished } from '../core/row-state';
import { sizes } from '../i18n/format';
import { Dictionary } from '../i18n/en';

/** What a job does right now or how it ended, in one line. */
export function jobText(job: Job, t: Dictionary, region: string): string {
  switch (job.state) {
    case 'queued':
      return t.isWaiting(job.name);
    case 'downloading': {
      if (!job.bytesTotal || job.bytesDone === null) {
        return fraction(job) === null ? t.preparing(job.name) : t.downloading(job.name);
      }
      const [done, total] = sizes(region, job.bytesDone, job.bytesTotal);
      return `${t.downloading(job.name)}, ${t.ofSize(done, total)}`;
    }
    case 'working':
      return t.running[job.kind](job.name);
    case 'done':
      return job.unchanged ? t.unchanged(job.name) : t.done[job.kind](job.name);
    case 'failed':
      return t.failed[job.kind](job.name);
    case 'cancelled':
      return t.wasCancelled(job.name);
  }
}

/** The one job that failed; null when there are none or several. */
export function onlyFailure(jobs: readonly Job[]): Job | null {
  const failed = jobs.filter((job) => job.state === 'failed');
  return failed.length === 1 ? failed[0] : null;
}

/** The line in the bar once nothing runs any more. */
export function resultText(jobs: readonly Job[], t: Dictionary, region: string): string {
  const notable = jobs.filter(needsAttention);
  const single =
    jobs.length === 1 ? jobs[0] : notable.length === 1 ? notable[0] : onlyFailure(jobs);
  if (single) return jobText(single, t, region);
  const count = (state: Job['state']) => jobs.filter((job) => job.state === state).length;
  if (count('failed')) return t.someFailed(count('failed'), jobs.length);
  return count('done') ? t.allDone(count('done')) : t.allCancelled;
}

function needsAttention(job: Job): boolean {
  return job.state === 'failed' || job.unchanged;
}

/** Cancelled is neither good nor bad news. */
export function resultMood(jobs: readonly Job[]): 'bad' | 'good' | null {
  if (jobs.some(needsAttention)) return 'bad';
  return jobs.some((job) => job.state === 'done') ? 'good' : null;
}

const RANK: Record<Job['state'], number> = {
  downloading: 0,
  working: 0,
  failed: 1,
  queued: 2,
  done: 3,
  cancelled: 3,
};

function rank(job: Job): number {
  return job.unchanged ? RANK.failed : RANK[job.state];
}

/** What runs first, then what needs attention, what waits, and the latest results. */
export function byRelevance(a: Job, b: Job): number {
  return rank(a) - rank(b) || (isFinished(a) ? b.jobId - a.jobId : a.jobId - b.jobId);
}
