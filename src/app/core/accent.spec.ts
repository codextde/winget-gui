import { contrast, legible, textOn } from './accent';

describe('accent colours', () => {
  const colors = ['#005fb8', '#60cdff', '#ffb900', '#e81123', '#107c10', '#ffffff', '#000000'];

  it('picks a readable text colour for every accent', () => {
    for (const color of colors) {
      expect(contrast(color, textOn(color))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('makes accent-coloured text readable on light and dark surfaces', () => {
    for (const color of colors) {
      for (const surface of ['#f3f3f3', '#383838']) {
        expect(contrast(legible(color, surface), surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('leaves a colour alone that is fine already', () => {
    expect(legible('#005fb8', '#f3f3f3')).toBe('#005fb8');
  });
});
