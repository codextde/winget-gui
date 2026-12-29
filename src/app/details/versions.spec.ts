import { kindForVersion } from './versions';

describe('kindForVersion', () => {
  const versions = ['3.0', '2.0', '1.0'];

  it('updates to newer versions and installs everything else', () => {
    expect(kindForVersion({ installed: '2.0', versions }, '3.0')).toBe('upgrade');
    expect(kindForVersion({ installed: '2.0', versions }, '1.0')).toBe('install');
    expect(kindForVersion({ installed: null, versions }, '3.0')).toBe('install');
    expect(kindForVersion({ installed: '2.0.1-custom', versions }, '3.0')).toBe('install');
  });
});
