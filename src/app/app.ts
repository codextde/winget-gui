import { Component, inject } from '@angular/core';
import { ActivityBar } from './activity/activity-bar';
import { Jobs } from './core/jobs';
import { Library } from './core/library';
import { Navigation, View } from './core/navigation';
import { Notices } from './core/notices';
import { Search } from './core/search';
import { Session } from './core/session';
import { DetailsPanel } from './details/details-panel';
import { Discover } from './discover/discover';
import { I18n } from './i18n/i18n';
import { Installed } from './installed/installed';
import { UninstallDialog } from './installed/uninstall-dialog';
import { FullPage } from './setup/full-page';
import { SetupPage } from './setup/setup-page';
import { ErrorText } from './shared/error-text';
import { CloseDialog } from './shell/close-dialog';
import { FocusKeeper } from './shell/focus-keeper';
import { NoticeBar } from './shell/notice-bar';
import { Sidebar } from './shell/sidebar';
import { Updates } from './updates/updates';

const VIEW_KEYS: Record<string, View> = { '1': 'discover', '2': 'installed', '3': 'updates' };

@Component({
  selector: 'app-root',
  imports: [
    ActivityBar,
    CloseDialog,
    DetailsPanel,
    Discover,
    ErrorText,
    FocusKeeper,
    FullPage,
    Installed,
    NoticeBar,
    SetupPage,
    Sidebar,
    UninstallDialog,
    Updates,
  ],
  host: {
    '(document:keydown)': 'onKey($event)',
    '(document:contextmenu)': 'onContextMenu($event)',
  },
  templateUrl: './app.html',
})
export class App {
  private readonly library = inject(Library);
  private readonly search = inject(Search);
  protected readonly jobs = inject(Jobs);
  protected readonly navigation = inject(Navigation);
  protected readonly notices = inject(Notices);
  protected readonly session = inject(Session);
  protected readonly t = inject(I18n).t;

  constructor() {
    void this.session.start();
  }

  protected onKey(event: KeyboardEvent): void {
    const control = event.ctrlKey && !event.altKey && !event.shiftKey;
    const key = event.key.toLowerCase();
    if (key === 'f5' || (control && key === 'r')) {
      event.preventDefault();
      this.refresh();
    } else if (this.session.page() !== 'ready' || document.querySelector('dialog[open]')) {
      return;
    } else if ((control && key === 'f') || (key === '/' && !isTyping(event.target))) {
      event.preventDefault();
      this.focusSearch();
    } else if (control && key in VIEW_KEYS) {
      event.preventDefault();
      this.navigation.go(VIEW_KEYS[key]);
    } else if (key === 'escape' && !event.defaultPrevented) {
      this.closeTopmost();
    }
  }

  /** The menu of the WebView offers "Reload" and "Save as"; copy and paste stay. */
  protected onContextMenu(event: Event): void {
    if (!isTyping(event.target) && !getSelection()?.toString()) event.preventDefault();
  }

  private refresh(): void {
    if (this.session.page() !== 'ready') {
      if (!this.session.setupRunning()) void this.session.connect();
    } else if (this.navigation.view() === 'updates') {
      void this.library.checkForUpdates();
    } else {
      void this.library.load();
      if (this.navigation.view() === 'discover') this.search.repeat();
    }
  }

  /** The search of this view; the updates have none, so it goes to the one for all apps. */
  private focusSearch(): void {
    const field = document.querySelector<HTMLInputElement>('main input[type=search]');
    if (field) field.select();
    else this.navigation.go('discover');
  }

  private closeTopmost(): void {
    if (this.navigation.selected()) this.navigation.closeDetails();
    else this.navigation.activityOpen.set(false);
  }
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLSelectElement;
}
