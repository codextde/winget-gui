import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { AppError, Backend, Details } from '../core/api';
import { toAppError } from '../core/errors';
import { IgnoreList } from '../core/ignore-list';
import { Jobs } from '../core/jobs';
import { Library } from '../core/library';
import { Navigation } from '../core/navigation';
import { Notices } from '../core/notices';
import { AppRef } from '../core/row-state';
import { I18n } from '../i18n/i18n';
import { AppAction } from '../shared/app-action';
import { AppIcon } from '../shared/app-icon';
import { ErrorText } from '../shared/error-text';
import { Icon } from '../shared/icon';
import { installerName } from './installer-type';
import { JobProblem } from './job-problem';
import { VersionPicker } from './version-picker';

const MAX_TAGS = 12;

@Component({
  selector: 'app-details-panel',
  imports: [AppAction, AppIcon, ErrorText, Icon, JobProblem, VersionPicker],
  host: { class: 'contents' },
  templateUrl: './details-panel.html',
})
export class DetailsPanel {
  private readonly backend = inject(Backend);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly notices = inject(Notices);
  private run = 0;
  protected readonly jobs = inject(Jobs);
  protected readonly library = inject(Library);
  protected readonly navigation = inject(Navigation);
  protected readonly ignoreList = inject(IgnoreList);
  protected readonly t = inject(I18n).t;
  protected readonly installerName = installerName;

  readonly app = input.required<AppRef>();
  protected readonly details = signal<Details | null>(null);
  protected readonly error = signal<AppError | null>(null);
  protected readonly copied = signal(false);

  protected readonly installed = computed(() => this.library.byId().get(this.app().id));
  protected readonly ignored = computed(
    () => !!this.installed()?.update && this.ignoreList.ids().has(this.app().id),
  );
  protected readonly state = computed(() => this.jobs.stateOf(this.app().id));
  protected readonly failedJob = computed(() => {
    const job = this.jobs.byApp().get(this.app().id);
    return job?.state === 'failed' ? job : null;
  });
  protected readonly tags = computed(() => this.details()?.tags.slice(0, MAX_TAGS) ?? []);
  protected readonly links = computed(() => {
    const details = this.details();
    if (!details) return [];
    const t = this.t();
    return [
      { label: t.homepage, url: details.homepage ?? details.publisherUrl },
      { label: t.releaseNotes, url: details.releaseNotesUrl },
      { label: t.support, url: details.supportUrl },
      { label: t.privacy, url: details.privacyUrl },
    ].filter((link): link is { label: string; url: string } => !!link.url);
  });

  constructor() {
    const appId = computed(() => this.app().id);
    const installedVersion = computed(() => this.installed()?.version);
    effect(() => {
      appId();
      installedVersion();
      untracked(() => void this.load());
    });
    effect(() => {
      appId();
      if (untracked(this.navigation.focusDetails)) this.host.querySelector('aside')?.focus();
    });
    inject(DestroyRef).onDestroy(() => this.run++);
  }

  protected async load(): Promise<void> {
    const run = ++this.run;
    const { id, catalog } = this.app();
    this.error.set(null);
    if (this.details()?.id !== id) this.details.set(null);
    try {
      const details = await this.backend.details(id, catalog);
      if (run === this.run) this.details.set(details);
    } catch (reason) {
      if (run === this.run) this.error.set(toAppError(reason));
    }
  }

  protected open(url: string): void {
    void this.notices.watch(this.backend.openUrl(url));
  }

  protected async copyId(): Promise<void> {
    if (!(await this.notices.watch(navigator.clipboard.writeText(this.app().id)))) return;
    this.copied.set(true);
    this.notices.announcement.set(this.t().copied);
    setTimeout(() => this.copied.set(false), 1500);
  }
}
