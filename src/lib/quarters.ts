export type Quarter = "Q1" | "Q2" | "Q3" | "Q4";

export const QUARTER_MONTHS: Record<Quarter, number[]> = {
  Q1: [1, 2, 3],
  Q2: [4, 5, 6],
  Q3: [7, 8, 9],
  Q4: [10, 11, 12],
};

export const QUARTER_LABELS: Record<Quarter, string> = {
  Q1: "January - March",
  Q2: "April - June",
  Q3: "July - September",
  Q4: "October - December",
};

export const QUARTERS: Quarter[] = ["Q1", "Q2", "Q3", "Q4"];

export function getQuarterLabel(quarter: Quarter, year: number): string {
  return `${QUARTER_LABELS[quarter]} ${year}`;
}

export function getCurrentQuarter(): { quarter: Quarter; year: number } {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  if (month <= 3) return { quarter: "Q1", year };
  if (month <= 6) return { quarter: "Q2", year };
  if (month <= 9) return { quarter: "Q3", year };
  return { quarter: "Q4", year };
}

export function getMonthName(month: number): string {
  const names = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  return names[month - 1] || "";
}
