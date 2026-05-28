export interface BuildYearOptionsConfig {
  currentYear?: number;
  pastYears?: number;
  futureYears?: number;
}

export function buildYearOptions(
  existingYears: Array<number | string | null | undefined>,
  config: BuildYearOptionsConfig = {},
): number[] {
  const currentYear = config.currentYear ?? new Date().getFullYear();
  const pastYears = config.pastYears ?? 10;
  const futureYears = config.futureYears ?? 3;

  const yearSet = new Set<number>();

  for (
    let year = currentYear - pastYears;
    year <= currentYear + futureYears;
    year += 1
  ) {
    yearSet.add(year);
  }

  for (const value of existingYears) {
    const year = typeof value === "string" ? Number(value) : value;
    if (typeof year === "number" && Number.isInteger(year)) {
      yearSet.add(year);
    }
  }

  return Array.from(yearSet).sort((a, b) => b - a);
}
