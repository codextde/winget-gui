import { Injectable, Injector, afterNextRender, inject, signal } from '@angular/core';
import { AppRef } from './row-state';

export type View = 'discover' | 'installed' | 'updates';

@Injectable({ providedIn: 'root' })
export class Navigation {
  private readonly injector = inject(Injector);
  private readonly current = signal<AppRef | null>(null);

  readonly view = signal<View>('discover');
  /** The app shown in the details panel. */
  readonly selected = this.current.asReadonly();
  /** The panel was opened with the keyboard, so it takes the focus. */
  readonly focusDetails = signal(false);
  readonly activityOpen = signal(false);

  go(view: View): void {
    if (this.view() === view) return;
    this.view.set(view);
    this.current.set(null);
  }

  toggle(app: AppRef, byKeyboard: boolean): void {
    this.focusDetails.set(byKeyboard);
    this.keepInPlace(app.id);
    this.current.set(this.current()?.id === app.id ? null : app);
  }

  closeDetails(): void {
    const id = this.current()?.id;
    if (!id) return;
    const row = this.keepInPlace(id);
    if (document.activeElement?.closest('aside')) {
      row?.querySelector<HTMLElement>('.row-button')?.focus({ preventScroll: true });
    }
    this.current.set(null);
  }

  /** The list changes its width with the panel; the row at hand must not jump away. */
  private keepInPlace(id: string): HTMLElement | null {
    const row = document.querySelector<HTMLElement>(`.row[data-app="${CSS.escape(id)}"]`);
    const scroller = row?.closest('.scroller');
    if (!row || !scroller) return null;
    const top = row.getBoundingClientRect().top;
    afterNextRender(
      () => scroller.scrollBy({ top: row.getBoundingClientRect().top - top, behavior: 'instant' }),
      { injector: this.injector },
    );
    return row;
  }
}
