import { Component, input } from '@angular/core';
import { Icon, IconName } from '../shared/icon';

@Component({
  selector: 'app-full-page',
  imports: [Icon],
  host: { class: 'flex h-full items-center justify-center overflow-y-auto bg-content p-10' },
  template: `
    <main class="flex w-full max-w-[440px] flex-col items-start gap-4">
      <app-icon [name]="icon()" [size]="32" class="text-muted" />
      <h1>{{ heading() }}</h1>
      <ng-content />
    </main>
  `,
})
export class FullPage {
  readonly icon = input.required<IconName>();
  readonly heading = input.required<string>();
}
