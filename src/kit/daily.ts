/**
 * The daily level: UTC dates, the daily number, the seed and the share text.
 *
 * Nothing here reads the clock. The shell passes in the current Unix time,
 * so every function is a pure calculation that the tests can pin down.
 * Dates are "YYYY-MM-DD" strings in UTC.
 */
import { hashSeed } from './rng';

/** Daily #1. The day changes at 00:00 UTC. */
export const LAUNCH_DATE = '2027-01-16';
export const SITE = 'exhaustednormie.com';
export const BRAND = 'Exhausted Normie';

const DAY = 86400;

/** Days since 1970-01-01 for a civil date (proleptic Gregorian). */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(days: number): [number, number, number] {
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const year = yoe + era * 400 + (month <= 2 ? 1 : 0);
  return [year, month, day];
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

/** True for a real calendar date written as YYYY-MM-DD. */
export function isDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  return dateFromDayIndex(dayIndex(text)) === text;
}

/** Days since 1970-01-01. The text must already be in YYYY-MM-DD form. */
export function dayIndex(date: string): number {
  return daysFromCivil(Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10)));
}

export function dateFromDayIndex(days: number): string {
  const [year, month, day] = civilFromDays(days);
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** The UTC date of a Unix time in seconds. */
export function dateFromUnix(unixSeconds: number): string {
  return dateFromDayIndex(Math.floor(unixSeconds / DAY));
}

export function addDays(date: string, days: number): string {
  return dateFromDayIndex(dayIndex(date) + days);
}

/** Daily #1 is the launch date. Earlier dates give 0 and below, which is fine before launch. */
export function dailyNumber(date: string): number {
  return dayIndex(date) - dayIndex(LAUNCH_DATE) + 1;
}

/** The seed of a mechanic's daily level. Each mechanic gets its own, unrelated stream. */
export function seedFor(mechanicId: string, date: string): number {
  return hashSeed(`${mechanicId}:${date}`);
}

/** Seconds until the next 00:00 UTC, from 1 to 86400. */
export function secondsUntilNext(unixSeconds: number): number {
  return DAY - (((unixSeconds % DAY) + DAY) % DAY);
}

/** "07:03:09" for the countdown on the end screen. */
export function clock(seconds: number): string {
  const s = seconds < 0 ? 0 : Math.floor(seconds);
  return `${pad(Math.floor(s / 3600), 2)}:${pad(Math.floor((s % 3600) / 60), 2)}:${pad(s % 60, 2)}`;
}

export interface ShareInput {
  /** Mechanic title, e.g. "Tower Raid". */
  title: string;
  /** What is being shared, e.g. "#12" for a daily or "Short #7" for a level from a Short. */
  label: string;
  percent: number;
  won: boolean;
  /** False when the best score is a par and not a proven optimum. */
  exact: boolean;
  /** Path after the domain that reopens this exact level, e.g. "tower" or "7". */
  path: string;
}

/**
 * The text behind the Share button. Three lines, and the last one is the
 * address on its own so it survives being pasted anywhere.
 */
export function shareText(input: ShareInput): string {
  const measure = input.exact ? 'Optimal Power' : 'of par';
  const result = input.won ? `${input.percent}% ${measure} \u{1F480}` : `KIA. 0% ${measure} ☠️`;
  return `${BRAND} · ${input.title} ${input.label}\n${result}\n${SITE}/${input.path}`;
}
