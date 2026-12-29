import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

let lastId = 0;

/** A modal: the browser traps the focus, Esc and a click beside it close it. */
@Component({
  selector: 'app-dialog',
  template: `
    <dialog
      #dialog
      [attr.aria-labelledby]="titleId"
      (cancel)="$event.preventDefault(); closed.emit()"
      (click)="onClick($event)"
    >
      <h1 class="px-6 pt-5 pb-2 text-[18px] leading-6" [id]="titleId">{{ heading() }}</h1>
      <div class="min-h-0 overflow-y-auto px-6 pb-5"><ng-content /></div>
      <div class="flex justify-end gap-2 border-t border-line bg-chrome px-6 py-4">
        <ng-content select="[actions]" />
      </div>
    </dialog>
  `,
})
export class Dialog {
  readonly heading = input.required<string>();
  readonly closed = output();
  protected readonly titleId = `dialog-title-${++lastId}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
    const before = document.activeElement;
    inject(DestroyRef).onDestroy(() => {
      // Once the dialog is gone; until then the rest of the page is inert.
      if (before instanceof HTMLElement) queueMicrotask(() => before.focus());
    });
  }

  protected onClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.closed.emit();
  }
}
