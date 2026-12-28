import { Component, inject, input } from '@angular/core';
import { InstalledApp } from '../core/api';
import { IgnoreList } from '../core/ignore-list';
import { Jobs } from '../core/jobs';
import { I18n } from '../i18n/i18n';
import { AppAction } from '../shared/app-action';
import { AppRow } from '../shared/app-row';

@Component({
  selector: 'app-installed-list',
  imports: [AppAction, AppRow],
  host: { class: 'block' },
  template: `
    <ul class="list">
      @for (app of apps(); track app.id) {
        <li appRow [app]="app" [version]="app.version" [newer]="newer(app)">
          <ng-container subtitle>{{ app.publisher }}</ng-container>
          <div class="row-actions">
            <app-action [app]="app" [hideInstalled]="true" />
            @if (!busy(app.id)) {
              <button
                type="button"
                class="btn btn-quiet hide-tight"
                [attr.aria-label]="t().uninstallNamed(app.name)"
                (click)="jobs.removal.set(app)"
              >
                {{ t().uninstall }}
              </button>
            }
          </div>
        </li>
      }
    </ul>
  `,
})
export class InstalledList {
  private readonly ignoreList = inject(IgnoreList);
  protected readonly jobs = inject(Jobs);
  protected readonly t = inject(I18n).t;
  readonly apps = input.required<InstalledApp[]>();

  protected busy(id: string): boolean {
    return this.jobs.stateOf(id).kind === 'busy';
  }

  protected newer(app: InstalledApp): string | null {
    return this.ignoreList.ids().has(app.id) ? null : app.update;
  }
}
