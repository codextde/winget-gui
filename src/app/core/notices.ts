import { Injectable, inject, signal } from '@angular/core';
import { I18n } from '../i18n/i18n';
import { AppError } from './api';
import { toAppError } from './errors';

const INFO_TIME = 6000;

@Injectable({ providedIn: 'root' })
export class Notices {
  private readonly i18n = inject(I18n);
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly info = signal<string | null>(null);
  readonly error = signal<AppError | null>(null);
  /** Read out by screen readers. */
  readonly announcement = signal('');

  tell(text: string): void {
    clearTimeout(this.timer);
    this.error.set(null);
    this.info.set(text);
    this.announcement.set(text);
    this.timer = setTimeout(() => this.info.set(null), INFO_TIME);
  }

  fail(reason: unknown): void {
    const error = toAppError(reason);
    this.info.set(null);
    this.error.set(error);
    this.announcement.set(this.i18n.t().errors[error.code].title);
  }

  dismiss(): void {
    this.info.set(null);
    this.error.set(null);
  }

  /** Runs something whose only visible result may be an error. */
  async watch(work: Promise<unknown>): Promise<boolean> {
    try {
      await work;
      return true;
    } catch (reason) {
      this.fail(reason);
      return false;
    }
  }
}
