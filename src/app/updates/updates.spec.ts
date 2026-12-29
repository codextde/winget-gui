import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Backend, InstalledApp } from '../core/api';
import { IgnoreList } from '../core/ignore-list';
import { Library } from '../core/library';
import { I18n } from '../i18n/i18n';
import { Updates } from './updates';

const app = (id: string): InstalledApp => ({
  id,
  name: id,
  publisher: null,
  version: '1.0',
  update: '2.0',
  catalog: 'winget',
  scope: null,
  system: false,
});

describe('Updates', () => {
  let page: ComponentFixture<Updates>;
  let host: HTMLElement;

  const rows = () =>
    Array.from(host.querySelectorAll('.row')).map(
      (row) =>
        `${row.getAttribute('data-app')}${row.classList.contains('dimmed') ? ' (ignored)' : ''}`,
    );
  const press = (label: string) => {
    host.querySelector<HTMLElement>(`button[aria-label="${label}"]`)!.click();
    page.detectChanges();
  };
  const pass = (time: number) => {
    vi.advanceTimersByTime(time);
    page.detectChanges();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    const backend = { onJobs: () => undefined };
    TestBed.configureTestingModule({ providers: [{ provide: Backend, useValue: backend }] });
    TestBed.inject(I18n).locale.set('en-US');
    TestBed.inject(Library).apps.set([app('A'), app('B'), app('C')]);
    page = TestBed.createComponent(Updates);
    host = page.nativeElement;
    page.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps an ignored row in place until a while after the last click', () => {
    press('Ignore updates for A');
    expect(rows()).toEqual(['A (ignored)', 'B', 'C']);
    expect(TestBed.inject(Library).updates()).toHaveLength(2);
    pass(4000);
    press('Ignore updates for B');
    pass(4000);
    expect(rows()).toEqual(['A (ignored)', 'B (ignored)', 'C']);
    pass(2000);
    expect(rows()).toEqual(['C']);
    expect(host.textContent).toContain('Ignored updates (2)');
  });

  it('takes it back with "Undo"', () => {
    press('Ignore updates for A');
    press('Undo: A');
    pass(10_000);
    expect(rows()).toEqual(['A', 'B', 'C']);
    expect(TestBed.inject(IgnoreList).ids().size).toBe(0);
  });
});
