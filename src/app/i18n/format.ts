const UNITS = [
  { unit: 'gigabyte', size: 1024 ** 3, digits: 1 },
  { unit: 'megabyte', size: 1024 ** 2, digits: 0 },
  { unit: 'kilobyte', size: 1024, digits: 0 },
] as const;

/** Both sizes in the unit of the total: ["34", "62 MB"]. */
export function sizes(region: string, done: number, total: number): [string, string] {
  const { unit, size, digits } = UNITS.find((entry) => total >= entry.size) ?? UNITS[2];
  const format = { minimumFractionDigits: digits, maximumFractionDigits: digits };
  return [
    new Intl.NumberFormat(region, format).format(done / size),
    new Intl.NumberFormat(region, { ...format, style: 'unit', unit }).format(total / size),
  ];
}

export function percent(region: string, fraction: number): string {
  return new Intl.NumberFormat(region, { style: 'percent', maximumFractionDigits: 0 }).format(
    fraction,
  );
}

/** "Docker Desktop and Git" */
export function listed(region: string, names: Iterable<string>): string {
  return new Intl.ListFormat(region).format(names);
}

export function time(region: string, date: Date): string {
  return new Intl.DateTimeFormat(region, { hour: '2-digit', minute: '2-digit' }).format(date);
}
