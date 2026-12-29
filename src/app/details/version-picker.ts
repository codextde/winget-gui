import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Details } from '../core/api';
import { Jobs } from '../core/jobs';
import { I18n } from '../i18n/i18n';
import { Icon } from '../shared/icon';
import { kindForVersion } from './versions';

@Component({
  selector: 'app-version-picker',
  imports: [Icon],
  template: `
    <label class="mb-1.5 block text-xs text-muted" for="version">{{ t().otherVersion }}</label>
    <div class="flex gap-2">
      <div class="relative min-w-0 flex-1">
        <select
          #select
          id="version"
          class="field h-[30px] appearance-none truncate pr-8 pl-2.5 text-[13px]"
          (change)="version.set(select.value)"
        >
          @for (entry of details().versions; track entry) {
            <option [value]="entry" [selected]="entry === version()">
              {{ entry === details().installed ? entry + ' · ' + t().isInstalled : entry }}
            </option>
          }
        </select>
        <app-icon
          name="down"
          [size]="14"
          class="pointer-events-none absolute top-2 right-2.5 text-muted"
        />
      </div>
      <button
        type="button"
        class="btn"
        [disabled]="busy() || version() === details().installed"
        [attr.aria-label]="t().installNamed(details().name + ' ' + version())"
        (click)="install(); select.focus()"
      >
        {{ t().install }}
      </button>
    </div>
  `,
})
export class VersionPicker {
  private readonly jobs = inject(Jobs);
  protected readonly t = inject(I18n).t;
  readonly details = input.required<Details>();

  protected readonly version = linkedSignal(
    () => this.details().installed ?? this.details().versions[0],
  );
  protected readonly busy = computed(() => this.jobs.stateOf(this.details().id).kind === 'busy');

  protected install(): void {
    const { id, name, catalog } = this.details();
    const version = this.version();
    const kind = kindForVersion(this.details(), version);
    this.jobs.enqueue([{ kind, id, name, catalog, version }]);
  }
}
