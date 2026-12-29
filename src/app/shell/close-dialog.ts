import { Component, inject } from '@angular/core';
import { Session } from '../core/session';
import { I18n } from '../i18n/i18n';
import { Dialog } from '../shared/dialog';

@Component({
  selector: 'app-close-dialog',
  imports: [Dialog],
  template: `
    <app-dialog [heading]="t().closeTitle" (closed)="session.closeBlocked.set(false)">
      <p>{{ t().closeText }}</p>
      <ng-container actions>
        <button type="button" class="btn" (click)="session.closeAnyway()">
          {{ t().closeAnyway }}
        </button>
        <button
          type="button"
          class="btn btn-primary"
          autofocus
          (click)="session.closeBlocked.set(false)"
        >
          {{ t().keepWorking }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class CloseDialog {
  protected readonly t = inject(I18n).t;
  protected readonly session = inject(Session);
}
