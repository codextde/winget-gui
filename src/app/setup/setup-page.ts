import { Component, computed, inject } from '@angular/core';
import { Session } from '../core/session';
import { percent } from '../i18n/format';
import { I18n } from '../i18n/i18n';
import { ErrorText } from '../shared/error-text';
import { FullPage } from './full-page';

@Component({
  selector: 'app-setup-page',
  imports: [ErrorText, FullPage],
  template: `
    <app-full-page icon="import" [heading]="t().setupTitle">
      <p>{{ t().setupText }}</p>
      @if (session.setupRunning()) {
        <div class="w-full pt-1">
          <div class="progress mb-2">
            <div [class.indeterminate]="percent() === null" [style.width.%]="percent()"></div>
          </div>
          <p class="text-[13px] text-muted tabular-nums" role="status">{{ step() }}</p>
        </div>
      } @else {
        @if (session.setupError(); as error) {
          <div
            class="w-full rounded-card border border-danger/40 bg-danger-surface p-3 text-[13px]"
          >
            <p class="mb-1 font-semibold text-danger">{{ t().setupFailed }}</p>
            <app-error-text [error]="error" />
          </div>
        }
        <button type="button" class="btn btn-primary min-h-9 px-5" (click)="session.repairWinget()">
          {{ session.setupError() ? t().retry : t().setupButton }}
        </button>
      }
    </app-full-page>
  `,
})
export class SetupPage {
  private readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly session = inject(Session);
  protected readonly percent = computed(() => {
    const progress = this.session.setupProgress()?.progress ?? null;
    return progress === null ? null : progress * 100;
  });
  protected readonly step = computed(() => {
    const text = this.t().setupSteps[this.session.setupProgress()?.step ?? 'register'];
    const value = this.percent();
    return value === null ? text : `${text} ${percent(this.i18n.region(), value / 100)}`;
  });
}
