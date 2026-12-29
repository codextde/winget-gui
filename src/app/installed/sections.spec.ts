import { InstalledApp } from '../core/api';
import { intoSections } from './sections';

const app = (name: string, update: string | null, system = false): InstalledApp => ({
  id: `Vendor.${name}`,
  name,
  publisher: 'Vendor GmbH',
  version: '1.0',
  update,
  catalog: 'winget',
  scope: null,
  system,
});

const apps = [
  app('Git', '2.0'),
  app('VLC', null),
  app('Runtime', null, true),
  app('Net', '9', true),
];

const names = (ignored: string[], filter = '') => {
  const { updates, others, system } = intoSections(apps, new Set(ignored), filter);
  return [updates, others, system].map((section) => section.map((entry) => entry.name));
};

describe('intoSections', () => {
  it('puts every app into exactly one section, updates first', () => {
    expect(names([])).toEqual([['Git', 'Net'], ['VLC'], ['Runtime']]);
  });

  it('treats an ignored update like none', () => {
    expect(names(['Vendor.Git', 'Vendor.Net'])).toEqual([[], ['Git', 'VLC'], ['Runtime', 'Net']]);
  });

  it('filters by all words in name, id and publisher', () => {
    expect(names([], 'gmbh vlc')).toEqual([[], ['VLC'], []]);
    expect(names([], 'nothing')).toEqual([[], [], []]);
  });
});
