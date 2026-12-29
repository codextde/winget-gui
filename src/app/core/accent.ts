import { Status } from './api';

const STORAGE_KEY = 'winget-gui.accent';
/** The surfaces accent-coloured text stands on; see styles.css. */
const SURFACES = { light: '#f3f3f3', dark: '#383838' };

export function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

export function textOn(background: string): string {
  return contrast(background, '#ffffff') >= 4.5 ? '#ffffff' : '#000000';
}

/** The colour itself, or as much darker/lighter as text needs on `surface`. */
export function legible(color: string, surface: string): string {
  const towards = textOn(surface) === '#ffffff' ? 255 : 0;
  for (let share = 0; share < 1; share += 0.05) {
    const candidate = mix(color, towards, share);
    if (contrast(candidate, surface) >= 4.5) return candidate;
  }
  return towards ? '#ffffff' : '#000000';
}

export function applyAccent(accent: Status['accent']): void {
  const root = document.documentElement.style;
  for (const theme of ['light', 'dark'] as const) {
    const names = [`--accent-${theme}`, `--on-accent-${theme}`, `--accent-text-${theme}`];
    if (accent && isColor(accent[theme])) {
      const color = accent[theme];
      const values = [color, textOn(color), legible(color, SURFACES[theme])];
      names.forEach((name, index) => root.setProperty(name, values[index]));
    } else {
      names.forEach((name) => root.removeProperty(name));
    }
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(accent));
}

/** The colour of the last start, so the window doesn't change colour while it opens. */
export function applyLastAccent(): void {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) applyAccent(JSON.parse(stored) as Status['accent']);
}

function isColor(value: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(value);
}

function channels(color: string): number[] {
  return [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
}

function mix(color: string, towards: number, share: number): string {
  const mixed = channels(color).map((value) => Math.round(value + (towards - value) * share));
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

function luminance(color: string): number {
  const [r, g, b] = channels(color).map((value) => {
    const share = value / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
