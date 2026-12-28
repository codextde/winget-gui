import { Component, computed, inject } from '@angular/core';
import { Library } from '../core/library';
import { Search } from '../core/search';
import { I18n } from '../i18n/i18n';
import { AppAction } from '../shared/app-action';
import { AppRow } from '../shared/app-row';
import { EmptyState } from '../shared/empty-state';
import { ErrorText } from '../shared/error-text';
import { ListSkeleton } from '../shared/list-skeleton';

@Component({
  selector: 'app-search-results',
  imports: [AppAction, AppRow, EmptyState, ErrorText, ListSkeleton],
  template: `
    @if (search.error(); as error) {
      <app-empty-state icon="warning" [heading]="t().errors[error.code].title">
        <app-error-text [error]="error" />
        <button type="button" class="btn" (click)="search.repeat()">{{ t().retry }}</button>
      </app-empty-state>
    } @else if (search.result(); as result) {
      <p class="sr-only" role="status">{{ t().results(result.hits.length) }}</p>
      @if (result.hits.length) {
        <ul class="list">
          @for (hit of rows(); track hit.id) {
            <li appRow [app]="hit" [version]="hit.version" [newer]="hit.newer">
              <span subtitle class="selectable">{{ hit.id }}</span>
              @if (hit.version === undefined && search.loadingVersions()) {
                <span class="skeleton hide-tight h-3 w-14"></span>
              }
              <app-action [app]="hit" />
            </li>
          }
        </ul>
        @if (result.truncated) {
          <p class="px-1 pt-3 text-[13px] text-muted">{{ t().truncated(result.hits.length) }}</p>
        }
      } @else {
        <app-empty-state icon="search" [heading]="t().noResults(search.answered())">
          {{ t().noResultsHint }}
        </app-empty-state>
      }
    } @else {
      <app-list-skeleton />
    }
  `,
})
export class SearchResults {
  protected readonly search = inject(Search);
  protected readonly t = inject(I18n).t;
  private readonly library = inject(Library);

  protected readonly rows = computed(() => {
    const versions = this.search.versions();
    const installed = this.library.byId();
    const updates = new Map(this.library.updates().map((app) => [app.id, app.update]));
    return (this.search.result()?.hits ?? []).map((hit) => {
      const app = installed.get(hit.id);
      const version = app ? app.version : versions[hit.id];
      return { ...hit, version, newer: updates.get(hit.id) ?? null };
    });
  });
}
