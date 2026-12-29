import { Component, input } from '@angular/core';
import { Icon, IconName } from './icon';

@Component({
  selector: 'app-empty-state',
  imports: [Icon],
  host: { class: 'flex flex-col items-center px-6 py-16 text-center' },
  template: `
    <app-icon [name]="icon()" [size]="32" class="mb-4 text-muted" />
    <h2 class="text-base">{{ heading() }}</h2>
    <div class="mt-1 flex max-w-[420px] flex-col items-center gap-4 text-muted">
      <ng-content />
    </div>
  `,
})
export class EmptyState {
  readonly icon = input.required<IconName>();
  readonly heading = input.required<string>();
}
