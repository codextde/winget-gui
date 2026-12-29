import { Component, computed, inject, input } from '@angular/core';
import { Jobs } from '../core/jobs';
import { Navigation } from '../core/navigation';
import { AppRef } from '../core/row-state';
import { I18n } from '../i18n/i18n';
import { AppIcon } from './app-icon';
import { Version } from './version';

/**
 * One app in a list: opens the details; buttons are projected to its end.
 * Where space is short, "1.0 → 1.1" takes the place of the subtitle.
 */
@Component({
  selector: 'li[appRow]',
  imports: [AppIcon, Version],
  host: {
    class: 'row',
    '[attr.aria-current]': 'selected() ? "true" : null',
    '[attr.data-app]': 'app().id',
  },
  template: `
    <app-app-icon [appId]="app().id" [name]="app().name" />
    <div class="min-w-0 flex-1">
      <button type="button" class="row-button" [title]="app().name" (click)="open($event)">
        {{ app().name }}
      </button>
      @if (failure(); as text) {
        <p class="truncate text-xs leading-4 text-danger">{{ text }}</p>
      } @else {
        <p class="truncate text-xs leading-4 text-muted" [class.hide-compact]="newer()">
          <ng-content select="[subtitle]" />
        </p>
        @if (newer()) {
          <app-version class="show-compact leading-4" [current]="version()" [newer]="newer()" />
        }
      }
    </div>
    @if (version() !== undefined) {
      <app-version
        class="max-w-72 shrink-0 text-[13px]"
        [class]="newer() ? 'hide-compact' : 'hide-tight'"
        [current]="version()"
        [newer]="newer()"
      />
    }
    <ng-content />
  `,
})
export class AppRow {
  private readonly jobs = inject(Jobs);
  private readonly navigation = inject(Navigation);
  private readonly t = inject(I18n).t;

  readonly app = input.required<AppRef>();
  /** null: installed, but nobody knows which version. Without it the row shows none. */
  readonly version = input<string | null>();
  readonly newer = input<string | null>(null);

  protected readonly selected = computed(() => this.navigation.selected()?.id === this.app().id);
  protected readonly failure = computed(() => {
    const job = this.jobs.byApp().get(this.app().id);
    return job?.state === 'failed' ? this.t().errors[job.error?.code ?? 'unknown'].title : null;
  });

  protected open(event: MouseEvent): void {
    this.navigation.toggle(this.app(), event.detail === 0);
  }
}
