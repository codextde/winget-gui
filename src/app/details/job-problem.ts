import { Component, computed, inject, input } from '@angular/core';
import { Job } from '../core/api';
import { canRetry } from '../core/errors';
import { Jobs } from '../core/jobs';
import { I18n } from '../i18n/i18n';
import { ErrorText } from '../shared/error-text';

/** Why the last job of an app failed, and the ways out. */
@Component({
  selector: 'app-job-problem',
  imports: [ErrorText],
  host: { class: 'block rounded-card border border-danger/40 bg-danger-surface p-3 text-[13px]' },
  template: `
    <p class="mb-1 font-semibold text-danger">{{ t().failed[job().kind](job().name) }}</p>
    <app-error-text [error]="job().error ?? { code: 'unknown', detail: null }" />
    @if (retryable() || job().hasLog) {
      <div class="mt-3 flex gap-2">
        @if (retryable()) {
          <button type="button" class="btn" (click)="jobs.retry(job())">{{ t().retry }}</button>
        }
        @if (job().hasLog) {
          <button type="button" class="btn btn-quiet" (click)="jobs.openLog(job())">
            {{ t().openLog }}
          </button>
        }
      </div>
    }
  `,
})
export class JobProblem {
  protected readonly t = inject(I18n).t;
  protected readonly jobs = inject(Jobs);
  readonly job = input.required<Job>();
  protected readonly retryable = computed(() => canRetry(this.job().error));
}
