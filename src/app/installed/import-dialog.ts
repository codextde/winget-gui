import { Component, inject, input, output } from '@angular/core';
import { ImportPreview } from '../core/api';
import { Jobs } from '../core/jobs';
import { I18n } from '../i18n/i18n';
import { Dialog } from '../shared/dialog';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-import-dialog',
  imports: [Dialog, Icon],
  template: `
    <app-dialog [heading]="t().importTitle" (closed)="closed.emit()">
      <div class="flex flex-col gap-4">
        @if (preview().missing.length) {
          <div>
            <p class="mb-2 font-semibold">{{ t().importMissing(preview().missing.length) }}</p>
            <ul
              tabindex="0"
              class="max-h-52 overflow-y-auto rounded-card border border-line"
              [attr.aria-label]="t().importMissing(preview().missing.length)"
            >
              @for (app of preview().missing; track app.id) {
                <li class="flex items-baseline gap-3 border-line px-3 py-1.5 not-first:border-t">
                  <span class="flex-1 truncate">{{ app.name }}</span>
                  <span class="max-w-1/2 truncate text-xs text-muted">{{ app.id }}</span>
                </li>
              }
            </ul>
          </div>
        } @else {
          <p>{{ preview().installed ? t().importNothing : t().importNothingKnown }}</p>
        }
        @if (preview().installed && preview().missing.length) {
          <p class="flex items-center gap-2 text-muted">
            <app-icon name="check" />{{ t().importInstalled(preview().installed) }}
          </p>
        }
        @if (preview().unknown.length) {
          <div class="flex gap-2 text-muted">
            <app-icon name="warning" class="pt-0.5" />
            <div class="min-w-0">
              <p>{{ t().importUnknown(preview().unknown.length) }}</p>
              <p class="selectable text-xs break-words">{{ preview().unknown.join(', ') }}</p>
            </div>
          </div>
        }
      </div>
      <ng-container actions>
        <button type="button" class="btn" (click)="closed.emit()">
          {{ preview().missing.length ? t().cancel : t().close }}
        </button>
        @if (preview().missing.length) {
          <button type="button" class="btn btn-primary" autofocus (click)="install()">
            {{ t().installCount(preview().missing.length) }}
          </button>
        }
      </ng-container>
    </app-dialog>
  `,
})
export class ImportDialog {
  protected readonly t = inject(I18n).t;
  private readonly jobs = inject(Jobs);
  readonly preview = input.required<ImportPreview>();
  readonly closed = output();

  protected install(): void {
    this.jobs.enqueue(this.preview().missing);
    this.closed.emit();
  }
}
