import { Component, computed, inject, input, output, signal } from '@angular/core';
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
            <div class="mb-2 flex items-baseline justify-between gap-3">
              <p class="font-semibold">{{ t().importMissing(preview().missing.length) }}</p>
              <button type="button" class="link shrink-0 text-[13px]" (click)="toggleAll()">
                {{ chosen().length ? t().selectNone : t().selectAll }}
              </button>
            </div>
            <ul
              class="max-h-52 overflow-y-auto rounded-card border border-line"
              [attr.aria-label]="t().importMissing(preview().missing.length)"
            >
              @for (app of preview().missing; track app.id) {
                <li class="border-line not-first:border-t">
                  <label class="flex items-center gap-3 px-3 py-1.5 hover:bg-hover">
                    <input
                      type="checkbox"
                      class="size-4 shrink-0 accent-accent"
                      [checked]="!skipped().has(app.id)"
                      (change)="toggle(app.id)"
                    />
                    <span class="flex-1 truncate">{{ app.name }}</span>
                    <span class="max-w-1/2 truncate text-xs text-muted">{{ app.id }}</span>
                  </label>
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
          <button
            type="button"
            class="btn btn-primary"
            autofocus
            [disabled]="!chosen().length"
            (click)="install()"
          >
            {{ t().installCount(chosen().length) }}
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

  protected readonly skipped = signal<ReadonlySet<string>>(new Set());
  protected readonly chosen = computed(() =>
    this.preview().missing.filter((app) => !this.skipped().has(app.id)),
  );

  protected toggle(id: string): void {
    this.skipped.update((ids) => {
      const others = new Set(ids);
      if (!others.delete(id)) others.add(id);
      return others;
    });
  }

  protected toggleAll(): void {
    const all = this.preview().missing.map((app) => app.id);
    this.skipped.set(new Set(this.chosen().length ? all : []));
  }

  protected install(): void {
    this.jobs.enqueue(this.chosen());
    this.closed.emit();
  }
}
