import { Injectable, signal } from '@angular/core';

const STORAGE_KEY = 'winget-gui.ignored-updates';

/** Apps whose updates the user doesn't want to see. */
@Injectable({ providedIn: 'root' })
export class IgnoreList {
  private readonly stored = signal(read());
  readonly ids = this.stored.asReadonly();

  add(id: string): void {
    this.save(new Set(this.stored()).add(id));
  }

  remove(id: string): void {
    this.save(new Set([...this.stored()].filter((entry) => entry !== id)));
  }

  private save(ids: ReadonlySet<string>): void {
    this.stored.set(ids);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids]));
  }
}

function read(): ReadonlySet<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}
