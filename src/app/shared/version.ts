import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../i18n/i18n';
import { Icon } from './icon';

/** "159.0.1", or "159.0.1 → 159.0.2" when there is something newer. */
@Component({
  selector: 'app-version',
  imports: [Icon],
  host: { class: 'flex min-w-0 items-center gap-1.5 text-xs text-muted tabular-nums' },
  template: `
    @if (newer(); as to) {
      <span class="sr-only">{{ t().versionChange(shown(), to) }}</span>
      <span aria-hidden="true" class="truncate">{{ shown() }}</span>
      <app-icon name="arrow" [size]="12" />
      <span aria-hidden="true" class="truncate text-ink">{{ to }}</span>
    } @else {
      <span class="truncate">{{ current() ?? t().versionUnknown }}</span>
    }
  `,
})
export class Version {
  protected readonly t = inject(I18n).t;
  readonly current = input.required<string | null | undefined>();
  readonly newer = input<string | null>(null);
  protected readonly shown = computed(() => this.current() ?? this.t().unknownShort);
}
