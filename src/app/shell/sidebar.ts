import { Component, computed, inject } from '@angular/core';
import { Jobs } from '../core/jobs';
import { Library } from '../core/library';
import { Navigation, View } from '../core/navigation';
import { Session } from '../core/session';
import { I18n } from '../i18n/i18n';
import { Icon, IconName } from '../shared/icon';

const VIEWS: { view: View; icon: IconName }[] = [
  { view: 'discover', icon: 'compass' },
  { view: 'installed', icon: 'apps' },
  { view: 'updates', icon: 'update' },
];

@Component({
  selector: 'app-sidebar',
  imports: [Icon],
  host: { class: 'block w-13 shrink-0 p-1.5 roomy:w-50 roomy:p-2' },
  template: `
    <nav class="flex h-full flex-col gap-1" [attr.aria-label]="t().nav">
      @for (item of views; track item.view) {
        <button
          type="button"
          class="nav-item"
          [attr.aria-current]="navigation.view() === item.view ? 'page' : null"
          [title]="t()[item.view]"
          [attr.aria-label]="label(item.view)"
          (click)="navigation.go(item.view)"
        >
          <app-icon [name]="item.icon" [size]="18" />
          <span class="nav-text">{{ t()[item.view] }}</span>
          @if (item.view === 'updates' && updates()) {
            <span class="badge">{{ updates() }}</span>
          }
        </button>
      }
      <span class="flex-1"></span>
      @if (session.appUpdate(); as update) {
        <button
          type="button"
          class="nav-item h-auto py-2 text-start"
          [disabled]="jobs.busy() || session.appUpdating()"
          [title]="t().appUpdateReady(update.version) + ' – ' + updateHint()"
          (click)="session.installAppUpdate()"
        >
          <app-icon name="import" [size]="18" class="text-accent-text" />
          <span class="nav-text text-[13px] leading-4">
            <span class="block">{{ t().appUpdateReady(update.version) }}</span>
            <span class="block text-xs text-muted">{{ updateHint() }}</span>
          </span>
        </button>
      }
      @if (session.status()?.wingetVersion; as version) {
        <p class="selectable hidden truncate px-3 pt-2 pb-1 text-xs text-muted roomy:block">
          {{ t().wingetVersion(version) }}
        </p>
      }
    </nav>
  `,
})
export class Sidebar {
  protected readonly t = inject(I18n).t;
  protected readonly navigation = inject(Navigation);
  protected readonly session = inject(Session);
  protected readonly jobs = inject(Jobs);
  protected readonly views = VIEWS;
  protected readonly updates = computed(() => this.library.updates().length);
  protected readonly updateHint = computed(() => {
    if (this.session.appUpdating()) return this.t().appUpdateInstalling;
    return this.jobs.busy() ? this.t().appUpdateWaits : this.t().appUpdateInstall;
  });
  private readonly library = inject(Library);

  protected label(view: View): string {
    const t = this.t();
    return view === 'updates' && this.updates()
      ? `${t.updates}, ${t.updatesBadge(this.updates())}`
      : t[view];
  }
}
