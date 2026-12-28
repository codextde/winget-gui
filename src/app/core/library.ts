import { Injectable, computed, inject, signal } from '@angular/core';
import { AppError, Backend, InstalledApp } from './api';
import { toAppError } from './errors';
import { IgnoreList } from './ignore-list';
import { Notices } from './notices';

export type AppWithUpdate = InstalledApp & { update: string };

const ICON_BATCH = 24;
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** What is installed on this PC. */
@Injectable({ providedIn: 'root' })
export class Library {
  private readonly backend = inject(Backend);
  private readonly notices = inject(Notices);
  private readonly ignoreList = inject(IgnoreList);
  private readonly askedIcons = new Set<string>();
  private latest: Promise<void> = Promise.resolve();
  private run = 0;

  readonly apps = signal<InstalledApp[] | null>(null);
  readonly error = signal<AppError | null>(null);
  /** False when there may be more updates than `updates` knows. */
  readonly complete = signal(true);
  readonly loading = signal(false);
  readonly checking = signal(false);
  readonly checkedAt = signal<Date | null>(null);
  readonly icons = signal<Readonly<Record<string, string>>>({});

  readonly byId = computed(() => new Map(this.apps()?.map((app) => [app.id, app])));
  readonly known = computed(() => this.apps() !== null || this.error() !== null);
  private readonly outdated = computed(() => (this.apps() ?? []).filter(hasUpdate));
  readonly updates = computed(() =>
    this.outdated().filter((app) => !this.ignoreList.ids().has(app.id)),
  );
  readonly ignoredUpdates = computed(() =>
    this.outdated().filter((app) => this.ignoreList.ids().has(app.id)),
  );

  /** Resolves once the newest answer is in, even when a later call has overtaken this one. */
  load(): Promise<void> {
    this.latest = this.fetch(++this.run);
    return this.latest;
  }

  async checkForUpdates(): Promise<void> {
    if (this.checking()) return;
    this.checking.set(true);
    const refreshed = await this.notices.watch(this.backend.refreshCatalog());
    await this.load();
    if (refreshed && !this.error()) this.checkedAt.set(new Date());
    this.checking.set(false);
  }

  private async fetch(run: number): Promise<void> {
    this.loading.set(true);
    try {
      const { apps, complete } = await this.backend.installed();
      if (run !== this.run) return this.latest;
      this.apps.set(apps.sort((a, b) => byName.compare(a.name, b.name)));
      this.complete.set(complete);
      this.error.set(null);
      void this.loadIcons(apps);
    } catch (reason) {
      if (run !== this.run) return this.latest;
      this.error.set(toAppError(reason));
      if (this.apps()) this.notices.fail(reason);
    }
    this.loading.set(false);
  }

  private async loadIcons(apps: InstalledApp[]): Promise<void> {
    const ids = apps.map((app) => app.id).filter((id) => !this.askedIcons.has(id));
    ids.forEach((id) => this.askedIcons.add(id));
    for (let start = 0; start < ids.length; start += ICON_BATCH) {
      try {
        const icons = await this.backend.icons(ids.slice(start, start + ICON_BATCH));
        this.icons.update((known) => ({ ...known, ...icons }));
      } catch {
        // The letter tile stays.
      }
    }
  }
}

function hasUpdate(app: InstalledApp): app is AppWithUpdate {
  return app.update !== null;
}
