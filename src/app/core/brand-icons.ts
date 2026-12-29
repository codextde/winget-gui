import { Injectable, signal } from '@angular/core';

/** Logos of well-known apps, shown until an app is installed and Windows has its real icon. */
@Injectable({ providedIn: 'root' })
export class BrandIcons {
  private readonly urls = signal<Readonly<Record<string, string>>>({});

  constructor() {
    void import('../discover/brand-icons').then(({ BRAND_ICONS }) =>
      this.urls.set(
        Object.fromEntries(
          Object.entries(BRAND_ICONS).map(([id, [color, path]]) => [id, tile(color, path)]),
        ),
      ),
    );
  }

  /** Also for editions in other languages: "Mozilla.Firefox.de", "Mozilla.Firefox.pt-BR". */
  url(id: string): string | undefined {
    return this.urls()[id] ?? this.urls()[id.replace(/\.[a-z]{2,3}(-[A-Z]{2})?$/, '')];
  }
}

export function tile(color: string, path: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="9" fill="${color}"/><path transform="translate(8 8)" fill="${glyphOn(color)}" d="${path}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function glyphOn(color: string): string {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  return red * 0.299 + green * 0.587 + blue * 0.114 > 170 ? '#1b1b1b' : '#ffffff';
}
