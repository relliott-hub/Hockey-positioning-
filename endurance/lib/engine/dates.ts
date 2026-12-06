import type { DateStr, DayIndex } from "./types";

// All dates are handled as local calendar dates (YYYY-MM-DD) to avoid
// time-zone drift. Internally we use UTC midnight Date objects for arithmetic.

export function parseDate(d: DateStr): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

export function formatDate(d: Date): DateStr {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: DateStr, n: number): DateStr {
  const x = parseDate(d);
  x.setUTCDate(x.getUTCDate() + n);
  return formatDate(x);
}

export function daysBetween(a: DateStr, b: DateStr): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86_400_000);
}

/** Monday = 0 ... Sunday = 6 */
export function dayIndex(d: DateStr): DayIndex {
  return ((parseDate(d).getUTCDay() + 6) % 7) as DayIndex;
}

export function mondayOf(d: DateStr): DateStr {
  return addDays(d, -dayIndex(d));
}

export function localToday(): DateStr {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function prettyDate(d: DateStr): string {
  const x = parseDate(d);
  const month = x.toLocaleString("en-CA", { month: "short", timeZone: "UTC" });
  return `${DAY_SHORT[dayIndex(d)]} ${month} ${x.getUTCDate()}`;
}

export function fmtMin(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} h` : `${h} h ${r} min`;
}

/** Compact duration for tight columns: "45m", "3h", "3h20". */
export function fmtShort(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m}m`;
  const r = m % 60;
  return r ? `${Math.floor(m / 60)}h${String(r).padStart(2, "0")}` : `${m / 60}h`;
}
