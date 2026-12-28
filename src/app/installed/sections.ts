import { InstalledApp } from '../core/api';

export interface Sections {
  updates: InstalledApp[];
  others: InstalledApp[];
  system: InstalledApp[];
}

/** Every app lands in exactly one section; the order inside stays. */
export function intoSections(
  apps: readonly InstalledApp[],
  ignored: ReadonlySet<string>,
  filter: string,
): Sections {
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  const sections: Sections = { updates: [], others: [], system: [] };
  for (const app of apps) {
    const text = `${app.name} ${app.id} ${app.publisher ?? ''}`.toLowerCase();
    if (!words.every((word) => text.includes(word))) continue;
    if (app.update && !ignored.has(app.id)) sections.updates.push(app);
    else if (app.system) sections.system.push(app);
    else sections.others.push(app);
  }
  return sections;
}
