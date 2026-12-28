import {
  Component,
  ElementRef,
  afterNextRender,
  inject,
  input,
  model,
  viewChild,
} from '@angular/core';
import { I18n } from '../i18n/i18n';
import { Icon } from './icon';
import { ProgressRing } from './progress-ring';

@Component({
  selector: 'app-search-field',
  imports: [Icon, ProgressRing],
  host: { class: 'relative block', role: 'search' },
  template: `
    <app-icon
      name="search"
      class="pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted"
      [class]="large() ? 'left-3.5' : 'left-2.5'"
      [size]="large() ? 18 : 15"
    />
    <input
      #field
      type="search"
      class="field"
      autocomplete="off"
      spellcheck="false"
      [class]="large() ? 'h-11 pr-11 pl-11 text-[15px]' : 'h-8 pr-9 pl-8 text-[13px]'"
      [value]="value()"
      [attr.aria-label]="label()"
      [placeholder]="placeholder()"
      (input)="value.set(field.value)"
      (keydown.escape)="onEscape($event)"
    />
    <div
      class="absolute top-1/2 flex -translate-y-1/2 items-center"
      [class]="large() ? 'right-2' : 'right-0.5'"
    >
      @if (busy()) {
        <app-progress-ring class="p-2 text-muted" [value]="null" />
      } @else if (value()) {
        <button
          type="button"
          class="btn btn-quiet btn-icon min-h-7 w-7"
          [attr.aria-label]="t().clearSearch"
          (click)="clear()"
        >
          <app-icon name="close" [size]="14" />
        </button>
      }
    </div>
  `,
})
export class SearchField {
  protected readonly t = inject(I18n).t;
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  readonly value = model.required<string>();
  readonly label = input.required<string>();
  readonly placeholder = input.required<string>();
  readonly large = input(false);
  readonly busy = input(false);
  readonly autofocus = input(false);

  constructor() {
    afterNextRender(() => {
      if (this.autofocus()) this.field().nativeElement.focus();
    });
  }

  protected clear(): void {
    this.value.set('');
    this.field().nativeElement.focus();
  }

  protected onEscape(event: Event): void {
    if (!this.value()) return;
    event.stopPropagation();
    event.preventDefault();
    this.value.set('');
  }
}
