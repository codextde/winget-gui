import { Injectable, computed, inject, signal } from '@angular/core';
import { AppError, Backend, SearchHit, SearchResult } from './api';
import { toAppError } from './errors';

const DEBOUNCE = 150;
const VERSION_BATCH = 10;

@Injectable({ providedIn: 'root' })
export class Search {
  private readonly backend = inject(Backend);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private run = 0;

  readonly query = signal('');
  readonly term = computed(() => this.query().trim());
  readonly result = signal<SearchResult | null>(null);
  /** The search `result` belongs to; it can be older than `term` while the next one runs. */
  readonly answered = signal('');
  readonly versions = signal<Readonly<Record<string, string>>>({});
  readonly loadingVersions = signal(false);
  readonly searching = signal(false);
  readonly error = signal<AppError | null>(null);

  set(query: string): void {
    const before = this.term();
    this.query.set(query);
    if (this.term() !== before) this.schedule(DEBOUNCE);
  }

  repeat(): void {
    if (this.term()) this.schedule(0);
  }

  private schedule(delay: number): void {
    const run = ++this.run;
    const term = this.term();
    clearTimeout(this.timer);
    this.loadingVersions.set(false);
    this.searching.set(term !== '');
    if (term) {
      this.timer = setTimeout(() => void this.fetch(term, run), delay);
    } else {
      this.result.set(null);
      this.error.set(null);
    }
  }

  private async fetch(term: string, run: number): Promise<void> {
    try {
      const result = await this.backend.search(term);
      if (run !== this.run) return;
      this.result.set(result);
      this.error.set(null);
      void this.loadVersions(result.hits, run);
    } catch (reason) {
      if (run !== this.run) return;
      this.result.set(null);
      this.error.set(toAppError(reason));
    }
    this.answered.set(term);
    this.searching.set(false);
  }

  private async loadVersions(hits: SearchHit[], run: number): Promise<void> {
    const missing = hits.filter((hit) => !(hit.id in this.versions()));
    this.loadingVersions.set(missing.length > 0);
    for (let start = 0; start < missing.length; start += VERSION_BATCH) {
      try {
        const batch = missing.slice(start, start + VERSION_BATCH);
        const versions = await this.backend.latestVersions(batch);
        this.versions.update((known) => ({ ...known, ...versions }));
      } catch {
        // A row without a version is still useful.
      }
      if (run !== this.run) return;
    }
    this.loadingVersions.set(false);
  }
}
