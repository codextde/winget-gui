import { Component, inject } from '@angular/core';
import { Search } from '../core/search';
import { I18n } from '../i18n/i18n';
import { ListKeys } from '../shared/list-keys';
import { SearchField } from '../shared/search-field';
import { CuratedApps } from './curated-apps';
import { SearchResults } from './search-results';

@Component({
  selector: 'app-discover',
  imports: [CuratedApps, ListKeys, SearchField, SearchResults],
  host: { class: 'block h-full' },
  template: `
    <div appListKeys class="flex h-full flex-col">
      <h1 tabindex="-1" class="sr-only">{{ t().discover }}</h1>
      <div class="px-6 py-5">
        <app-search-field
          class="page"
          [large]="true"
          [autofocus]="true"
          [busy]="search.searching()"
          [label]="t().search"
          [placeholder]="t().searchHint"
          [value]="search.query()"
          (valueChange)="search.set($event)"
        />
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto px-6 pb-6 scroller">
        <div class="page">
          @if (search.term()) {
            <app-search-results />
          } @else {
            <app-curated-apps />
          }
        </div>
      </div>
    </div>
  `,
})
export class Discover {
  protected readonly search = inject(Search);
  protected readonly t = inject(I18n).t;
}
