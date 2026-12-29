import { TestBed } from '@angular/core/testing';
import { Backend, SearchHit, SearchResult } from './api';
import { Search } from './search';

const hit = (id: string): SearchHit => ({ id, name: id, catalog: 'winget' });

class FakeBackend {
  readonly searches: { query: string; answer: (result: SearchResult) => void }[] = [];
  readonly versionCalls: { ids: string[]; answer: () => void }[] = [];

  search(query: string): Promise<SearchResult> {
    return new Promise((answer) => this.searches.push({ query, answer }));
  }

  latestVersions(hits: SearchHit[]): Promise<Record<string, string>> {
    const ids = hits.map((entry) => entry.id);
    return new Promise((resolve) => {
      const answer = () => resolve(Object.fromEntries(ids.map((id) => [id, '1.0'])));
      this.versionCalls.push({ ids, answer });
    });
  }
}

describe('Search', () => {
  let backend: FakeBackend;
  let search: Search;

  beforeEach(() => {
    vi.useFakeTimers();
    backend = new FakeBackend();
    TestBed.configureTestingModule({ providers: [{ provide: Backend, useValue: backend }] });
    search = TestBed.inject(Search);
  });

  afterEach(() => vi.useRealTimers());

  async function type(text: string): Promise<void> {
    search.set(text);
    await vi.advanceTimersByTimeAsync(150);
  }

  async function answer(index: number, ...ids: string[]): Promise<void> {
    backend.searches[index].answer({ hits: ids.map(hit), truncated: false });
    await vi.advanceTimersByTimeAsync(0);
  }

  const shown = () => search.result()?.hits.map((entry) => entry.id);

  it('waits for a pause in typing', async () => {
    search.set('f');
    await vi.advanceTimersByTimeAsync(100);
    search.set('fi');
    await vi.advanceTimersByTimeAsync(100);
    expect(backend.searches).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(50);
    expect(backend.searches.map((entry) => entry.query)).toEqual(['fi']);
  });

  it('never lets a late answer replace a newer one', async () => {
    await type('fire');
    await type('firefox');
    await answer(1, 'Mozilla.Firefox');
    await answer(0, 'Some.Firewall');
    expect(shown()).toEqual(['Mozilla.Firefox']);
    expect(search.answered()).toBe('firefox');
  });

  it('drops an answer that arrives after the search was cleared', async () => {
    await type('fire');
    search.set('');
    await answer(0, 'Some.Firewall');
    expect(search.result()).toBeNull();
    expect(search.searching()).toBe(false);
  });

  it('asks for versions in batches of ten', async () => {
    const ids = Array.from({ length: 23 }, (_, index) => `App.${index}`);
    await type('app');
    await answer(0, ...ids);
    for (const size of [10, 10, 3]) {
      const call = backend.versionCalls.at(-1)!;
      expect(call.ids).toHaveLength(size);
      call.answer();
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(Object.keys(search.versions())).toHaveLength(23);
    expect(search.loadingVersions()).toBe(false);
  });

  it('stops asking for versions once the query changes', async () => {
    const ids = Array.from({ length: 30 }, (_, index) => `App.${index}`);
    await type('app');
    await answer(0, ...ids);
    search.set('other');
    backend.versionCalls[0].answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(backend.versionCalls).toHaveLength(1);
  });
});
