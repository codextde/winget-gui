import { ErrorCode } from '../core/api';
import { de } from './de';
import { en } from './en';
import { sizes } from './format';

const ERROR_CODES: Record<ErrorCode, true> = {
  no_network: true,
  hash_mismatch: true,
  no_installer: true,
  needs_admin: true,
  app_in_use: true,
  other_install_running: true,
  disk_full: true,
  reboot_first: true,
  already_installed: true,
  newer_installed: true,
  blocked_by_policy: true,
  missing_dependency: true,
  not_found: true,
  not_supported: true,
  installer_failed: true,
  winget_missing: true,
  connection_lost: true,
  still_installed: true,
  stopped_waiting: true,
  unknown: true,
};

/** Every text with its path; functions are called with sample values. */
function texts(node: unknown, path = ''): [string, string][] {
  if (typeof node === 'string') return [[path, node]];
  if (typeof node === 'function') {
    return [[path, String((node as (...args: number[]) => unknown)(3, 7))]];
  }
  return Object.entries(node as object).flatMap(([key, value]) => texts(value, `${path}.${key}`));
}

describe('dictionaries', () => {
  it('have the same keys, all filled', () => {
    const [english, german] = [texts(en), texts(de)];
    expect(german.map(([path]) => path).sort()).toEqual(english.map(([path]) => path).sort());
    for (const [path, text] of [...english, ...german]) {
      expect(text.trim(), path).not.toBe('');
      expect(text, path).not.toContain('undefined');
    }
  });

  it('explain every error in both languages', () => {
    for (const code of Object.keys(ERROR_CODES) as ErrorCode[]) {
      for (const dictionary of [en, de]) {
        expect(dictionary.errors[code]?.title, code).toBeTruthy();
        expect(dictionary.errors[code]?.advice, code).toBeTruthy();
      }
    }
  });

  it('get plurals right', () => {
    expect(en.installCount(1)).toBe('Install 1 app');
    expect(en.installCount(12)).toBe('Install 12 apps');
    expect(de.installCount(1)).toBe('1 App installieren');
    expect(de.importMissing(1)).toBe('1 App fehlt auf diesem PC');
    expect(de.importMissing(2)).toBe('2 Apps fehlen auf diesem PC');
    expect(de.moreWaiting(1)).toBe('1 weitere wartet');
  });
});

describe('sizes', () => {
  const MB = 1024 ** 2;

  it('shows both numbers in the unit of the total', () => {
    expect(sizes('en-US', 34 * MB, 62 * MB)).toEqual(['34', '62 MB']);
    expect(sizes('de-DE', 512 * MB, 1536 * MB)).toEqual(['0,5', '1,5\u00a0GB']);
    expect(sizes('en-US', 0, 300)).toEqual(['0', '0 kB']);
  });
});
