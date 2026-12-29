import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Backend, JobRequest } from '../core/api';
import { I18n } from '../i18n/i18n';
import { ImportDialog } from './import-dialog';

const app = (id: string): JobRequest => ({ kind: 'install', id, name: id, catalog: 'winget' });

describe('ImportDialog', () => {
  const enqueue = vi.fn(async (_requests: JobRequest[]) => undefined);
  let dialog: ComponentFixture<ImportDialog>;
  let host: HTMLElement;

  const install = () => host.querySelector<HTMLButtonElement>('.btn-primary')!;
  const press = (element: HTMLElement) => {
    element.click();
    dialog.detectChanges();
  };

  beforeEach(() => {
    enqueue.mockClear();
    HTMLDialogElement.prototype.showModal ??= () => undefined;
    const backend = { onJobs: () => undefined, enqueue };
    TestBed.configureTestingModule({ providers: [{ provide: Backend, useValue: backend }] });
    TestBed.inject(I18n).locale.set('en-US');
    dialog = TestBed.createComponent(ImportDialog);
    dialog.componentRef.setInput('preview', {
      missing: [app('A'), app('B'), app('C')],
      installed: 0,
      unknown: [],
    });
    host = dialog.nativeElement;
    dialog.detectChanges();
  });

  it('installs only what is ticked, everything at first', () => {
    expect(install().textContent?.trim()).toBe('Install 3 apps');
    press(host.querySelectorAll<HTMLElement>('input')[1]);
    expect(install().textContent?.trim()).toBe('Install 2 apps');
    press(install());
    expect(enqueue.mock.calls[0][0].map(({ id }) => id)).toEqual(['A', 'C']);
  });

  it('selects none and all again', () => {
    const all = host.querySelector<HTMLElement>('.link')!;
    press(all);
    expect(install().disabled).toBe(true);
    expect(all.textContent?.trim()).toBe('Select all');
    press(all);
    expect(install().textContent?.trim()).toBe('Install 3 apps');
    expect(host.querySelectorAll('input:checked')).toHaveLength(3);
  });
});
