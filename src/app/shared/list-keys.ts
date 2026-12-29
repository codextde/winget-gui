import { Directive, ElementRef, inject } from '@angular/core';

/** Arrow keys, Home and End move through all `.row` elements inside, also across a grid of them. */
@Directive({
  selector: '[appListKeys]',
  host: { '(keydown)': 'move($event)' },
})
export class ListKeys {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected move(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    if (!(event.target instanceof HTMLElement) || event.target instanceof HTMLSelectElement) return;

    const rows = Array.from(this.host.querySelectorAll<HTMLElement>('.row'));
    const row = event.target.closest<HTMLElement>('.row');
    const target = row
      ? this.next(event.key, rows, rows.indexOf(row))
      : event.key === 'ArrowDown'
        ? rows[0]
        : undefined;
    if (!target) return;

    event.preventDefault();
    const focusable = target.classList.contains('row')
      ? target.querySelector<HTMLElement>('.row-button')
      : target;
    focusable?.focus();
  }

  private next(key: string, rows: HTMLElement[], index: number): HTMLElement | undefined {
    switch (key) {
      case 'Home':
        return rows[0];
      case 'End':
        return rows.at(-1);
      case 'ArrowDown':
        return nearest(rows.slice(index + 1), rows[index], 1);
      case 'ArrowUp':
        return (
          nearest(rows.slice(0, index).reverse(), rows[index], -1) ??
          this.host.querySelector<HTMLElement>('input[type=search]') ??
          undefined
        );
      case 'ArrowRight':
        return sameLine(rows[index], rows[index + 1]);
      case 'ArrowLeft':
        return sameLine(rows[index], rows[index - 1]);
      default:
        return undefined;
    }
  }
}

/** Of the first line of rows below (1) or above (-1), the one closest to the same column. */
function nearest(rows: HTMLElement[], from: HTMLElement, direction: 1 | -1) {
  const { top, left } = from.getBoundingClientRect();
  let best: { row: HTMLElement; top: number; distance: number } | undefined;
  for (const row of rows) {
    const box = row.getBoundingClientRect();
    if ((box.top - top) * direction <= 1) continue;
    if (best && Math.abs(box.top - best.top) > 1) break;
    const distance = Math.abs(box.left - left);
    if (!best || distance < best.distance) best = { row, top: box.top, distance };
  }
  return best?.row;
}

function sameLine(from: HTMLElement, to: HTMLElement | undefined): HTMLElement | undefined {
  const same =
    to && Math.abs(to.getBoundingClientRect().top - from.getBoundingClientRect().top) <= 1;
  return same ? to : undefined;
}
