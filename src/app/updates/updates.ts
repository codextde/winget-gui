import { Component, DestroyRef, ElementRef, computed, inject, signal } from '@angular/core';
import { IgnoreList } from '../core/ignore-list';
import { Jobs } from '../core/jobs';
import { Library } from '../core/library';
import { time } from '../i18n/format';
import { I18n } from '../i18n/i18n';
import { AppAction } from '../shared/app-action';
import { AppRow } from '../shared/app-row';
import { EmptyState } from '../shared/empty-state';
import { ErrorText } from '../shared/error-text';
import { Icon } from '../shared/icon';
import { ListKeys } from '../shared/list-keys';
import { ListSkeleton } from '../shared/list-skeleton';

/** How long a row stays in place after the last click on "Ignore". */
const UNDO_TIME = 6000;

@Component({
  selector: 'app-updates',
  imports: [AppAction, AppRow, EmptyState, ErrorText, Icon, ListKeys, ListSkeleton],
  host: { class: 'block h-full' },
  templateUrl: './updates.html',
})
export class Updates {
  private readonly i18n = inject(I18n);
  private readonly staying = signal<ReadonlySet<string>>(new Set());
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private timer: ReturnType<typeof setTimeout> | undefined;
  protected readonly t = this.i18n.t;
  protected readonly jobs = inject(Jobs);
  protected readonly library = inject(Library);
  protected readonly ignoreList = inject(IgnoreList);

  protected readonly ignoredOpen = signal(false);
  /** With those just ignored, or the next row would slide under the pointer. */
  protected readonly rows = computed(() =>
    this.library.outdated().filter((app) => !this.ignored(app.id) || this.staying().has(app.id)),
  );
  protected readonly ignoredRows = computed(() =>
    this.library.ignoredUpdates().filter((app) => !this.staying().has(app.id)),
  );
  protected readonly waiting = computed(() =>
    this.library.updates().filter((app) => this.jobs.stateOf(app.id).kind !== 'busy'),
  );
  protected readonly checkedAt = computed(() => {
    const date = this.library.checkedAt();
    return date && time(this.i18n.region(), date);
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected ignored(id: string): boolean {
    return this.ignoreList.ids().has(id);
  }

  protected ignore(id: string): void {
    this.staying.update((ids) => new Set(ids).add(id));
    this.ignoreList.add(id);
    this.tidyLater();
  }

  protected undo(id: string): void {
    this.ignoreList.remove(id);
    this.tidyLater();
  }

  protected busy(id: string): boolean {
    return this.jobs.stateOf(id).kind === 'busy';
  }

  private tidyLater(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      // Rows only move while nobody is about to click one.
      if (this.host.querySelector('.list:hover')) this.tidyLater();
      else this.staying.set(new Set());
    }, UNDO_TIME);
  }
}
