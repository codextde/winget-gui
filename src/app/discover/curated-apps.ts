import { Component, computed, inject } from '@angular/core';
import { Library } from '../core/library';
import { I18n } from '../i18n/i18n';
import { AppAction } from '../shared/app-action';
import { AppRow } from '../shared/app-row';
import { CURATED, CURATED_CATALOG, editionId } from './curated';

@Component({
  selector: 'app-curated-apps',
  imports: [AppAction, AppRow],
  host: { class: 'flex flex-col gap-6' },
  template: `
    @for (group of groups(); track group.key) {
      <section [attr.aria-labelledby]="'group-' + group.key">
        <h2 class="mb-2" [id]="'group-' + group.key">{{ i18n.t().groups[group.key] }}</h2>
        <ul class="list grid-cols-[repeat(auto-fill,minmax(380px,1fr))]">
          @for (app of group.apps; track app.id) {
            <li appRow [app]="app">
              <ng-container subtitle>{{ app.text }}</ng-container>
              <app-action [app]="app" />
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class CuratedApps {
  protected readonly i18n = inject(I18n);
  private readonly library = inject(Library);

  protected readonly groups = computed(() => {
    const lang = this.i18n.lang();
    const installed = this.library.byId();
    return CURATED.map(({ key, apps }) => ({
      key,
      apps: apps.map((entry) => ({
        id: editionId(entry, lang, installed),
        name: entry.name,
        catalog: CURATED_CATALOG,
        text: entry[lang],
      })),
    }));
  });
}
