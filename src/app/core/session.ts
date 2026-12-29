import { Injectable, computed, inject, signal } from '@angular/core';
import { I18n } from '../i18n/i18n';
import { applyAccent, applyLastAccent } from './accent';
import { AppError, AppUpdate, Backend, SetupProgress, Status } from './api';
import { toAppError } from './errors';
import { Jobs } from './jobs';
import { Library } from './library';
import { Notices } from './notices';

/** The app itself: whether winget is there, its own update, closing the window. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly backend = inject(Backend);
  private readonly i18n = inject(I18n);
  private readonly jobs = inject(Jobs);
  private readonly library = inject(Library);
  private readonly notices = inject(Notices);

  readonly status = signal<Status | null>(null);
  readonly error = signal<AppError | null>(null);
  readonly setupRunning = signal(false);
  readonly setupProgress = signal<SetupProgress | null>(null);
  readonly setupError = signal<AppError | null>(null);
  readonly appUpdate = signal<AppUpdate | null>(null);
  readonly appUpdating = signal(false);
  readonly closeBlocked = signal(false);

  readonly page = computed(() => {
    if (this.library.error()?.code === 'winget_missing') return 'missing';
    if (this.error()) return 'error';
    return this.status()?.winget ?? 'ready';
  });

  async start(): Promise<void> {
    applyLastAccent();
    this.backend.onSetup((progress) => this.setupProgress.set(progress));
    this.backend.onCloseBlocked(() => this.closeBlocked.set(true));
    await this.connect();
    this.backend.checkAppUpdate().then(
      (update) => this.appUpdate.set(update),
      () => undefined,
    );
  }

  async connect(): Promise<void> {
    try {
      const status = await this.backend.status();
      this.i18n.locale.set(status.locale);
      applyAccent(status.accent);
      this.status.set(status);
      this.error.set(null);
      if (status.winget !== 'ready') return;
      this.jobs.load();
      await this.library.load();
    } catch (reason) {
      this.error.set(toAppError(reason));
    }
  }

  async repairWinget(): Promise<void> {
    this.setupRunning.set(true);
    this.setupProgress.set(null);
    this.setupError.set(null);
    try {
      await this.backend.repairWinget();
      await this.connect();
      if (this.page() === 'missing') this.setupError.set({ code: 'winget_missing', detail: null });
    } catch (reason) {
      this.setupError.set(toAppError(reason));
    }
    this.setupRunning.set(false);
  }

  async installAppUpdate(): Promise<void> {
    this.appUpdating.set(true);
    await this.notices.watch(this.backend.installAppUpdate());
    this.appUpdating.set(false);
  }

  closeAnyway(): void {
    this.closeBlocked.set(false);
    void this.notices.watch(this.backend.closeAnyway());
  }
}
