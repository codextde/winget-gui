import { Component, computed, inject, input } from '@angular/core';
import { InstalledApp } from '../core/api';
import { Jobs } from '../core/jobs';
import { I18n } from '../i18n/i18n';
import { Dialog } from '../shared/dialog';

/** App Installer brings winget; the second form is what Windows calls it. */
const WINGET = /^Microsoft\.AppInstaller$|\\Microsoft\.DesktopAppInstaller_/i;

@Component({
  selector: 'app-uninstall-dialog',
  imports: [Dialog],
  template: `
    <app-dialog [heading]="t().uninstallTitle(app().name)" (closed)="jobs.removal.set(null)">
      <p>{{ t().uninstallText }}</p>
      @if (isWinget()) {
        <p class="mt-2 text-danger">{{ t().uninstallWinget }}</p>
      } @else if (app().system) {
        <p class="mt-2 text-danger">{{ t().uninstallSystem }}</p>
      }
      <ng-container actions>
        <button type="button" class="btn" autofocus (click)="jobs.removal.set(null)">
          {{ t().cancel }}
        </button>
        <button type="button" class="btn btn-danger" (click)="jobs.confirmRemoval()">
          {{ t().uninstall }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class UninstallDialog {
  protected readonly t = inject(I18n).t;
  protected readonly jobs = inject(Jobs);
  readonly app = input.required<InstalledApp>();
  protected readonly isWinget = computed(() => WINGET.test(this.app().id));
}
