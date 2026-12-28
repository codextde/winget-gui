import { Component, computed, effect, inject } from '@angular/core';
import { Jobs } from '../core/jobs';
import { Navigation } from '../core/navigation';
import { canCancel, fraction } from '../core/row-state';
import { I18n } from '../i18n/i18n';
import { Icon } from '../shared/icon';
import { JobRow } from './job-row';
import { byRelevance, jobText, resultMood, resultText } from './summary';

const SUCCESS_TIME = 10_000;

/** The queue at the bottom of the window: one line, or all jobs when opened. */
@Component({
  selector: 'app-activity-bar',
  imports: [Icon, JobRow],
  templateUrl: './activity-bar.html',
})
export class ActivityBar {
  private readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly jobs = inject(Jobs);
  protected readonly navigation = inject(Navigation);

  protected readonly current = this.jobs.current;
  protected readonly percent = computed(() => {
    const job = this.current();
    const value = job ? fraction(job) : null;
    return value === null ? null : Math.round(value * 100);
  });
  protected readonly text = computed(() => {
    const job = this.current();
    const region = this.i18n.region();
    return job ? jobText(job, this.t(), region) : resultText(this.jobs.list(), this.t(), region);
  });
  protected readonly cancellable = computed(() => {
    const job = this.current();
    return job && canCancel(job) ? job : null;
  });
  protected readonly hanging = computed(() => {
    const job = this.current();
    return job && this.jobs.hanging() === job.jobId ? job : null;
  });
  protected readonly waiting = computed(() => this.jobs.unfinished().length - 1);
  protected readonly mood = computed(() => resultMood(this.jobs.list()));
  protected readonly reboot = computed(() => this.jobs.list().some((job) => job.reboot));
  protected readonly sorted = computed(() => [...this.jobs.list()].sort(byRelevance));

  /** Good news leaves by itself; anything the user has to know stays. */
  private readonly forgettable = computed(
    () =>
      this.jobs.list().length > 0 &&
      !this.jobs.busy() &&
      this.mood() !== 'bad' &&
      !this.reboot() &&
      !this.navigation.activityOpen(),
  );

  constructor() {
    effect((onCleanup) => {
      if (!this.forgettable()) return;
      const leave = () => {
        timer = setTimeout(() => this.jobs.clearFinished(), SUCCESS_TIME);
      };
      let timer: ReturnType<typeof setTimeout> | undefined;
      if (document.hasFocus()) leave();
      else window.addEventListener('focus', leave, { once: true });
      onCleanup(() => {
        clearTimeout(timer);
        window.removeEventListener('focus', leave);
      });
    });
  }

  protected clear(): void {
    this.navigation.activityOpen.set(false);
    this.jobs.clearFinished();
  }
}
