import { Component, computed, inject, signal } from '@angular/core';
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

@Component({
  selector: 'app-updates',
  imports: [AppAction, AppRow, EmptyState, ErrorText, Icon, ListKeys, ListSkeleton],
  host: { class: 'block h-full' },
  templateUrl: './updates.html',
})
export class Updates {
  private readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly jobs = inject(Jobs);
  protected readonly library = inject(Library);
  protected readonly ignoreList = inject(IgnoreList);

  protected readonly ignoredOpen = signal(false);
  protected readonly waiting = computed(() =>
    this.library.updates().filter((app) => this.jobs.stateOf(app.id).kind !== 'busy'),
  );
  protected readonly checkedAt = computed(() => {
    const date = this.library.checkedAt();
    return date && time(this.i18n.region(), date);
  });

  protected busy(id: string): boolean {
    return this.jobs.stateOf(id).kind === 'busy';
  }
}
