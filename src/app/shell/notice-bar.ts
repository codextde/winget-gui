import { Component, inject } from '@angular/core';
import { Notices } from '../core/notices';
import { I18n } from '../i18n/i18n';
import { ErrorText } from '../shared/error-text';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-notice-bar',
  imports: [ErrorText, Icon],
  template: `
    @if (notices.error() || notices.info()) {
      <div
        class="flex items-start gap-3 border-t border-line px-6 py-2.5 text-[13px]"
        [class]="notices.error() ? 'bg-danger-surface' : 'bg-card'"
      >
        @if (notices.error(); as error) {
          <app-icon name="warning" class="pt-0.5 text-danger" />
          <app-error-text class="min-w-0 flex-1" [error]="error" />
        } @else {
          <app-icon name="done" class="pt-0.5 text-success" />
          <p class="min-w-0 flex-1">{{ notices.info() }}</p>
        }
        <button
          type="button"
          class="btn btn-quiet btn-icon -my-1"
          [attr.aria-label]="t().close"
          (click)="notices.dismiss()"
        >
          <app-icon name="close" [size]="14" />
        </button>
      </div>
    }
  `,
})
export class NoticeBar {
  protected readonly t = inject(I18n).t;
  protected readonly notices = inject(Notices);
}
