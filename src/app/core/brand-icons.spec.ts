import { CURATED } from '../discover/curated';
import { BRAND_ICONS } from '../discover/brand-icons';
import { glyphOn } from './brand-icons';

describe('brand icons', () => {
  it('belong to apps that Discover shows', () => {
    const ids = new Set(CURATED.flatMap((group) => group.apps.map((app) => app.id)));
    expect(Object.keys(BRAND_ICONS).filter((id) => !ids.has(id))).toEqual([]);
  });

  it('stay readable on light brand colours', () => {
    expect(glyphOn('#90e59a')).toBe('#1b1b1b');
    expect(glyphOn('#14263f')).toBe('#ffffff');
  });
});
