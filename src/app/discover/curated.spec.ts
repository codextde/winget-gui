import { CURATED, editionId } from './curated';

const apps = CURATED.flatMap((group) => group.apps);

describe('curated apps', () => {
  it('have unique ids', () => {
    const ids = apps.flatMap((app) => (app.german ? [app.id, app.german] : [app.id]));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('are described in both languages', () => {
    for (const app of apps) expect(app.en && app.de, app.id).toBeTruthy();
  });
});

describe('editionId', () => {
  const firefox = apps.find((app) => app.id === 'Mozilla.Firefox')!;
  const none = new Map<string, unknown>();

  it('picks the edition for the language', () => {
    expect(editionId(firefox, 'en', none)).toBe('Mozilla.Firefox');
    expect(editionId(firefox, 'de', none)).toBe('Mozilla.Firefox.de');
  });

  it('sticks to the edition that is installed', () => {
    const english = new Map([['Mozilla.Firefox', true]]);
    expect(editionId(firefox, 'de', english)).toBe('Mozilla.Firefox');
  });
});
