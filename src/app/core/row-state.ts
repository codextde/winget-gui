import { InstalledApp, Job, JobRequest } from './api';
import { canRetry } from './errors';

export type AppRef = Pick<JobRequest, 'id' | 'name' | 'catalog'>;

export type RowState =
  | { kind: 'loading' }
  | { kind: 'install' }
  | { kind: 'update' }
  | { kind: 'installed' }
  | { kind: 'busy'; job: Job }
  | { kind: 'failed'; job: Job };

export interface RowFacts {
  app: InstalledApp | undefined;
  job: Job | undefined;
  /** The job is over, but the list of installed apps doesn't show its result yet. */
  settling: boolean;
  ignored: boolean;
  /** We know what is installed (or that we can't find out). */
  known: boolean;
}

export function isFinished(job: Job): boolean {
  return job.state === 'done' || job.state === 'failed' || job.state === 'cancelled';
}

/** An installer that already runs can't be stopped safely. */
export function canCancel(job: Job): boolean {
  return job.state === 'queued' || job.state === 'downloading';
}

/** How far the current stage of a job is, 0..1; null when nobody knows. */
export function fraction(job: Job): number | null {
  if (job.bytesTotal && job.bytesDone !== null) {
    return Math.min(1, job.bytesDone / job.bytesTotal);
  }
  return job.progress;
}

export function rowState({ app, job, settling, ignored, known }: RowFacts): RowState {
  if (job && (!isFinished(job) || settling)) return { kind: 'busy', job };
  if (job?.state === 'failed' && job.kind !== 'uninstall' && canRetry(job.error)) {
    return { kind: 'failed', job };
  }
  if (app) {
    return app.update && !ignored ? { kind: 'update' } : { kind: 'installed' };
  }
  return known ? { kind: 'install' } : { kind: 'loading' };
}
