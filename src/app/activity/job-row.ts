import { Component, computed, inject, input } from '@angular/core';
import { Job } from '../core/api';
import { canRetry } from '../core/errors';
import { Jobs } from '../core/jobs';
import { canCancel, fraction } from '../core/row-state';
import { I18n } from '../i18n/i18n';
import { Icon, IconName } from '../shared/icon';
import { ProgressRing } from '../shared/progress-ring';
import { ErrorText } from '../shared/error-text';
import { jobText } from './summary';

const ICONS: Partial<Record<Job['state'], IconName>> = {
  queued: 'waiting',
  done: 'done',
  failed: 'warning',
  cancelled: 'stopped',
};

const TONES: Partial<Record<Job['state'], string>> = {
  done: 'text-success',
  failed: 'text-danger',
};

@Component({
  selector: 'li[appJobRow]',
  imports: [ErrorText, Icon, ProgressRing],
  host: { class: 'flex items-start gap-3 px-6 py-1.5', tabindex: '-1' },
  template: `
    <span class="flex h-[30px] w-4 items-center" [class]="tone()">
      @if (icon(); as name) {
        <app-icon [name]="name" />
      } @else {
        <app-progress-ring [value]="value()" />
      }
    </span>
    <div class="min-w-0 flex-1 py-[5px] text-[13px]">
      <p class="truncate tabular-nums" [class.text-danger]="job().state === 'failed'">
        {{ text() }}
      </p>
      @if (job().state === 'failed') {
        <app-error-text class="mt-0.5" [error]="job().error ?? { code: 'unknown', detail: null }" />
      }
      @if (job().unchanged) {
        <p class="text-muted">{{ t().unchangedHint }}</p>
      }
      @if (hanging()) {
        <p class="text-muted">{{ t().takesLong }}</p>
      }
    </div>
    @if (job().hasLog) {
      <button type="button" class="btn btn-quiet" (click)="jobs.openLog(job())">
        {{ t().openLog }}
      </button>
    }
    @if (retryable()) {
      <button
        type="button"
        class="btn"
        [attr.aria-label]="t().retryNamed(job().name)"
        (click)="jobs.retry(job())"
      >
        {{ t().retry }}
      </button>
    }
    @if (cancellable()) {
      <button
        type="button"
        class="btn"
        [attr.aria-label]="t().cancelNamed(job().name)"
        (click)="jobs.cancel(job())"
      >
        {{ t().cancel }}
      </button>
    } @else if (hanging()) {
      <button type="button" class="btn" (click)="jobs.stopWaiting(job())">
        {{ t().stopWaiting }}
      </button>
    }
  `,
})
export class JobRow {
  private readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly jobs = inject(Jobs);
  readonly job = input.required<Job>();

  protected readonly icon = computed(() =>
    this.job().unchanged ? 'warning' : ICONS[this.job().state],
  );
  protected readonly tone = computed(
    () => (!this.job().unchanged && TONES[this.job().state]) || 'text-muted',
  );
  protected readonly value = computed(() => fraction(this.job()));
  protected readonly text = computed(() => jobText(this.job(), this.t(), this.i18n.region()));
  protected readonly cancellable = computed(() => canCancel(this.job()));
  protected readonly hanging = computed(() => this.jobs.hanging() === this.job().jobId);
  protected readonly retryable = computed(
    () =>
      this.job().state === 'cancelled' ||
      (this.job().state === 'failed' && canRetry(this.job().error)),
  );
}
