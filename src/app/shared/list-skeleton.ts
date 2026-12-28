import { Component, input } from '@angular/core';

@Component({
  selector: 'app-list-skeleton',
  host: { class: 'list', 'aria-hidden': 'true' },
  template: `
    @for (width of widths.slice(0, rows()); track $index) {
      <div class="row">
        <span class="skeleton size-8"></span>
        <span class="flex flex-1 flex-col gap-2">
          <span class="skeleton h-3" [style.width.px]="width"></span>
          <span class="skeleton h-2.5" [style.width.px]="width * 0.7"></span>
        </span>
        <span class="skeleton h-3 w-16"></span>
      </div>
    }
  `,
})
export class ListSkeleton {
  readonly rows = input(8);
  protected readonly widths = [150, 110, 190, 130, 170, 120, 160, 140];
}
