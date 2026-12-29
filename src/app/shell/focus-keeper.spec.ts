import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FocusKeeper } from './focus-keeper';

@Component({
  imports: [FocusKeeper],
  template: `
    <div appFocusKeeper>
      <main>
        <h1 tabindex="-1">Apps</h1>
        @for (app of apps(); track app) {
          <div class="row">
            <button type="button">{{ app }}</button>
            <span>
              @if (busy() === app) {
                <button type="button">Cancel {{ app }}</button>
              } @else {
                <button type="button">Install {{ app }}</button>
              }
            </span>
          </div>
        }
      </main>
    </div>
  `,
})
class Page {
  readonly apps = signal(['A', 'B', 'C']);
  readonly busy = signal('');
}

describe('FocusKeeper', () => {
  let page: ComponentFixture<Page>;

  const focus = (text: string) =>
    Array.from(document.querySelectorAll('button'))
      .find((button) => button.textContent === text)!
      .focus();
  const focused = () => document.activeElement?.textContent;

  beforeEach(async () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
    HTMLElement.prototype.checkVisibility ??= () => true;
    page = TestBed.createComponent(Page);
    document.body.append(page.nativeElement);
    await page.whenStable();
  });

  afterEach(() => {
    page.nativeElement.remove();
    vi.unstubAllGlobals();
  });

  it('goes to what takes the place of the button', async () => {
    focus('Install B');
    page.componentInstance.busy.set('B');
    await page.whenStable();
    expect(focused()).toBe('Cancel B');
  });

  it('goes to the next row, else the one before, else the heading', async () => {
    focus('Install B');
    page.componentInstance.apps.set(['A', 'C']);
    await page.whenStable();
    expect(focused()).toBe('C');
    page.componentInstance.apps.set(['A']);
    await page.whenStable();
    expect(focused()).toBe('A');
    page.componentInstance.apps.set([]);
    await page.whenStable();
    expect(focused()).toBe('Apps');
  });

  it('leaves the focus alone after a click beside everything', async () => {
    focus('Install B');
    (document.activeElement as HTMLElement).blur();
    document.body.click();
    page.componentInstance.apps.set([]);
    await page.whenStable();
    expect(document.activeElement).toBe(document.body);
  });
});
