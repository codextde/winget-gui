import { Component, computed, inject, signal } from '@angular/core';
import { Backend, ImportPreview } from '../core/api';
import { IgnoreList } from '../core/ignore-list';
import { Library } from '../core/library';
import { Navigation } from '../core/navigation';
import { Notices } from '../core/notices';
import { Search } from '../core/search';
import { I18n } from '../i18n/i18n';
import { EmptyState } from '../shared/empty-state';
import { ErrorText } from '../shared/error-text';
import { Icon } from '../shared/icon';
import { ListKeys } from '../shared/list-keys';
import { ListSkeleton } from '../shared/list-skeleton';
import { ProgressRing } from '../shared/progress-ring';
import { SearchField } from '../shared/search-field';
import { ImportDialog } from './import-dialog';
import { InstalledList } from './installed-list';
import { ListMenu } from './list-menu';
import { intoSections } from './sections';

@Component({
  selector: 'app-installed',
  imports: [
    EmptyState,
    ErrorText,
    Icon,
    ImportDialog,
    InstalledList,
    ListKeys,
    ListMenu,
    ListSkeleton,
    ProgressRing,
    SearchField,
  ],
  host: { class: 'block h-full' },
  templateUrl: './installed.html',
})
export class Installed {
  private readonly backend = inject(Backend);
  private readonly ignoreList = inject(IgnoreList);
  private readonly navigation = inject(Navigation);
  private readonly notices = inject(Notices);
  private readonly search = inject(Search);
  protected readonly library = inject(Library);
  protected readonly t = inject(I18n).t;

  protected readonly filter = signal('');
  protected readonly systemOpen = signal(false);
  protected readonly preview = signal<ImportPreview | null>(null);

  protected readonly sections = computed(() => {
    const t = this.t();
    const { updates, others, system } = intoSections(
      this.library.apps() ?? [],
      this.ignoreList.ids(),
      this.filter(),
    );
    const sections = [
      { key: 'updates', title: t.updatesAvailable, count: updates.length, apps: updates },
      {
        key: 'others',
        title: updates.length ? t.otherApps : t.allApps,
        count: others.length,
        apps: others,
      },
    ].filter((section) => section.apps.length);
    return { listed: sections, system };
  });
  protected readonly shown = computed(() => {
    const { listed, system } = this.sections();
    return listed.reduce((sum, section) => sum + section.count, system.length);
  });
  protected readonly empty = computed(() => !this.shown());
  /** A match hidden in a closed group would look like no match. */
  protected readonly showSystem = computed(() => this.systemOpen() || this.filter().trim() !== '');

  protected searchInCatalog(): void {
    this.search.set(this.filter());
    this.navigation.go('discover');
  }

  protected async exportList(): Promise<void> {
    await this.notices.watch(
      this.backend.exportList().then((saved) => {
        if (saved) this.notices.tell(saved.complete ? this.t().exported : this.t().exportedPartly);
      }),
    );
  }

  protected async importList(): Promise<void> {
    await this.notices.watch(
      this.backend.importList().then((preview) => this.preview.set(preview)),
    );
  }
}
