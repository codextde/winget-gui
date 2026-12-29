import { Component, computed, inject, input } from '@angular/core';
import { AppError } from '../core/api';
import { I18n } from '../i18n/i18n';

/** What happened, what to do next, and the small print for a bug report. */
@Component({
  selector: 'app-error-text',
  host: { class: 'block' },
  template: `
    <p>{{ text().title }}. {{ text().advice }}</p>
    @if (error().detail; as detail) {
      <p class="selectable mt-1 text-xs break-words text-muted">
        {{ t().technicalDetail(detail) }}
      </p>
    }
  `,
})
export class ErrorText {
  protected readonly t = inject(I18n).t;
  readonly error = input.required<AppError>();
  protected readonly text = computed(() => this.t().errors[this.error().code]);
}
