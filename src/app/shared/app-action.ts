import { Component, computed, inject, input } from '@angular/core';
import { Jobs } from '../core/jobs';
import { AppRef, canCancel, fraction } from '../core/row-state';
import { percent } from '../i18n/format';
import { I18n } from '../i18n/i18n';
import { Icon } from './icon';
import { ProgressRing } from './progress-ring';

/** The one thing that can be done with an app right now, or the progress of what is being done. */
@Component({
  selector: 'app-action',
  imports: [Icon, ProgressRing],
  host: { class: 'relative flex shrink-0 items-center' },
  template: `
    @switch (state().kind) {
      @case ('loading') {
        <span class="skeleton h-3 w-16"></span>
      }
      @case ('install') {
        <button
          type="button"
          class="btn btn-action"
          [class.btn-primary]="primary()"
          [attr.aria-label]="t().installNamed(app().name)"
          (click)="jobs.install(app())"
        >
          {{ t().install }}
        </button>
      }
      @case ('update') {
        <button
          type="button"
          class="btn btn-action"
          [class.btn-primary]="primary()"
          [attr.aria-label]="t().updateNamed(app().name)"
          (click)="jobs.update([app()])"
        >
          {{ t().update }}
        </button>
      }
      @case ('installed') {
        @if (!hideInstalled()) {
          @if (primary()) {
            <span class="mr-2 flex items-center gap-1.5 text-[13px]">
              <app-icon name="done" class="text-success" />{{ t().isInstalled }}
            </span>
          } @else {
            <span
              class="btn-action flex items-center justify-center gap-1.5 text-[13px] text-muted"
            >
              <app-icon name="check" [size]="14" />{{ t().isInstalled }}
            </span>
          }
        }
      }
    }
    @if (busy(); as job) {
      <span class="flex items-center gap-2 text-[13px] text-muted tabular-nums">
        <app-progress-ring [value]="value()" [waiting]="job.state === 'queued'" />
        {{ progressLabel() }}
      </span>
      @if (cancellable()) {
        <button
          type="button"
          class="btn btn-quiet btn-icon ml-1"
          [attr.aria-label]="t().cancelNamed(job.name)"
          [title]="t().cancel"
          (click)="jobs.cancel(job)"
        >
          <app-icon name="close" [size]="14" />
        </button>
      }
    }
    @if (failed(); as job) {
      <button
        type="button"
        class="btn btn-action"
        [attr.aria-label]="t().retryNamed(job.name)"
        (click)="jobs.retry(job)"
      >
        {{ t().retry }}
      </button>
    }
  `,
})
export class AppAction {
  private readonly i18n = inject(I18n);
  protected readonly jobs = inject(Jobs);
  protected readonly t = this.i18n.t;

  readonly app = input.required<AppRef>();
  readonly primary = input(false);
  readonly hideInstalled = input(false);

  protected readonly state = computed(() => this.jobs.stateOf(this.app().id));
  protected readonly busy = computed(() => {
    const state = this.state();
    return state.kind === 'busy' ? state.job : null;
  });
  protected readonly failed = computed(() => {
    const state = this.state();
    return state.kind === 'failed' ? state.job : null;
  });
  protected readonly value = computed(() => {
    const job = this.busy();
    return job && fraction(job);
  });
  protected readonly cancellable = computed(() => {
    const job = this.busy();
    return job !== null && canCancel(job);
  });
  protected readonly progressLabel = computed(() => {
    const job = this.busy();
    const value = this.value();
    if (!job) return '';
    if (job.state === 'queued') return this.t().waiting;
    if (job.state !== 'downloading') return this.t().runningShort[job.kind];
    return value === null ? this.t().downloadingShort : percent(this.i18n.region(), value);
  });
}
