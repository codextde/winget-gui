import {
  DestroyRef,
  Directive,
  ElementRef,
  afterEveryRender,
  afterNextRender,
  inject,
} from '@angular/core';

const ROW = '.row, [appJobRow]';
const EDGE = 'main, aside, .scroller';

interface Place {
  element: HTMLElement;
  /** From the inside out, up to the edge of its area. */
  parents: HTMLElement[];
  /** The rows after it, then the ones before it, closest first. */
  neighbours: HTMLElement[];
  panel: HTMLElement | null;
}

/**
 * Buttons come and go with what they start, rows too. The focus stays at the place instead of falling
 * back to the page, and a bar growing at the bottom doesn't hide the row at hand.
 */
@Directive({
  selector: '[appFocusKeeper]',
  host: {
    '(document:focusin)': 'remember($event.target)',
    '(document:click)': 'forget()',
  },
})
export class FocusKeeper {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private place: Place | null = null;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterEveryRender(() => this.restore());
    afterNextRender(() => {
      const main = this.host.querySelector('main');
      if (!main) return;
      let height = main.offsetHeight;
      const observer = new ResizeObserver(() => {
        this.reveal(height - main.offsetHeight);
        height = main.offsetHeight;
      });
      observer.observe(main);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected remember(element: EventTarget | null): void {
    if (!(element instanceof HTMLElement) || element.closest('dialog')) return;
    this.place = this.host.contains(element) ? this.placeOf(element) : null;
  }

  /** A click beside everything takes the focus away on purpose. */
  protected forget(): void {
    if (document.activeElement === document.body) this.place = null;
  }

  private placeOf(element: HTMLElement): Place {
    const parents: HTMLElement[] = [];
    let parent = element.parentElement;
    while (parent && parent !== this.host && !parent.matches(EDGE)) {
      parents.push(parent);
      parent = parent.parentElement;
    }
    const row = element.closest<HTMLElement>(ROW);
    const area = row?.closest('main, app-activity-bar');
    const rows = Array.from(area?.querySelectorAll<HTMLElement>(ROW) ?? []);
    const index = row ? rows.indexOf(row) : -1;
    return {
      element,
      parents,
      neighbours: [...rows.slice(index + 1), ...rows.slice(0, Math.max(index, 0)).reverse()],
      panel: element.closest('aside'),
    };
  }

  private restore(): void {
    if (!this.place || document.activeElement !== document.body) return;
    const { element, parents, neighbours, panel } = this.place;
    const row = parents.findIndex((parent) => parent.matches(ROW));
    const here = row < 0 ? undefined : parents[row];
    const places = !here ? parents : here.isConnected ? parents.slice(0, row + 1) : neighbours;
    const target = element.isConnected
      ? element
      : (firstButton(places) ??
        (here?.isConnected && here.hasAttribute('tabindex') ? here : null) ??
        (panel?.isConnected ? panel : this.host.querySelector<HTMLElement>('main h1')));
    target?.focus({ preventScroll: true });
  }

  private reveal(lost: number): void {
    const row = document.activeElement?.closest<HTMLElement>('.row');
    const scroller = row?.closest('.scroller');
    if (!row || !scroller) return;
    const hidden = row.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom;
    if (hidden <= 0 || hidden >= lost + row.offsetHeight) return;
    scroller.scrollBy({ top: hidden, behavior: 'instant' });
  }
}

function firstButton(places: HTMLElement[]): HTMLElement | undefined {
  for (const place of places) {
    if (!place.isConnected) continue;
    const buttons = Array.from(place.querySelectorAll<HTMLElement>('button:enabled'));
    const button = buttons.find((entry) => entry.checkVisibility());
    if (button) return button;
  }
  return undefined;
}
