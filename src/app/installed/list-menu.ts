import { Component, ElementRef, inject, output, viewChild } from '@angular/core';
import { I18n } from '../i18n/i18n';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-list-menu',
  imports: [Icon],
  template: `
    <button
      type="button"
      class="btn btn-icon min-h-8 w-8"
      popovertarget="list-menu"
      [attr.aria-label]="t().moreActions"
      [title]="t().moreActions"
    >
      <app-icon name="more" />
    </button>
    <div #menu id="list-menu" popover class="menu" (keydown)="move($event)">
      <button type="button" autofocus (click)="choose(exportList)">
        <app-icon name="export" />{{ t().exportList }}
      </button>
      <button type="button" (click)="choose(importList)">
        <app-icon name="import" />{{ t().importList }}
      </button>
    </div>
  `,
})
export class ListMenu {
  protected readonly t = inject(I18n).t;
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  readonly exportList = output();
  readonly importList = output();

  protected choose(action: { emit: () => void }): void {
    this.menu().nativeElement.hidePopover();
    action.emit();
  }

  protected move(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const items = Array.from(this.menu().nativeElement.querySelectorAll('button'));
    const index = items.findIndex((item) => item === document.activeElement);
    items.at((index + (event.key === 'ArrowDown' ? 1 : -1)) % items.length)?.focus();
    event.preventDefault();
    event.stopPropagation();
  }
}
