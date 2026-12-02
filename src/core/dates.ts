/**
 * Calendar math on `YYYY-MM-DD` strings only. Day differences use Date.UTC on the
 * calendar parts, which has no daylight-saving shifts, so they are exact.
 */

export type DateStr = string;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseDate(d: DateStr): { y: number; m: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!match) throw new Error(`Bad date string: ${d}`);
  return { y: Number(match[1]), m: Number(match[2]), day: Number(match[3]) };
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateStr(y: number, m: number, day: number): DateStr {
  return `${String(y).padStart(4, '0')}-${pad(m)}-${pad(day)}`;
}

/** The local calendar date of a Date (defaults to now). */
export function localDateStr(at: Date = new Date()): DateStr {
  return toDateStr(at.getFullYear(), at.getMonth() + 1, at.getDate());
}

function utcDayNumber(d: DateStr): number {
  const { y, m, day } = parseDate(d);
  return Date.UTC(y, m - 1, day) / 86_400_000;
}

/** Whole calendar days from a to b (b − a). */
export function daysBetween(a: DateStr, b: DateStr): number {
  return utcDayNumber(b) - utcDayNumber(a);
}

export function addDays(d: DateStr, n: number): DateStr {
  const { y, m, day } = parseDate(d);
  const t = new Date(Date.UTC(y, m - 1, day + n));
  return toDateStr(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** "42 years, 322 days": full years since birth, then days since the last birthday. */
export function ageYearsDays(birth: DateStr, on: DateStr): { years: number; days: number } {
  const b = parseDate(birth);
  const o = parseDate(on);
  let years = o.y - b.y;
  if (o.m < b.m || (o.m === b.m && o.day < b.day)) years -= 1;
  const by = b.y + years;
  // A Feb 29 birthday falls on Feb 28 in non-leap years.
  const lastBirthday = toDateStr(by, b.m, Math.min(b.day, daysInMonth(by, b.m)));
  return { years, days: daysBetween(lastBirthday, on) };
}

/** "Aug 21, 1959" */
export function formatDateStr(d: DateStr): string {
  const { y, m, day } = parseDate(d);
  return `${MONTHS[m - 1]} ${day}, ${y}`;
}
