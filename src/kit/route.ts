/**
 * URL to "what should be on screen". Pure, so every deep link has a test.
 *
 *   exhaustednormie.com/            the home mechanic's daily
 *   exhaustednormie.com/tower       a mechanic's daily
 *   exhaustednormie.com/7           the exact level shown in Short #7
 *   ...?d=2027-01-20                a specific day's level
 *   ...?s=48213                     a specific seed (Endless, testing)
 *   ...?code=three-word-code        member unlock, works on any of the above
 *
 * The number form exists because links in Shorts are not clickable: a viewer
 * has to type the address, and "slash seven" is the shortest thing to type.
 */
import { isDate } from './daily';

/** One entry of content/shorts.json. A Short pins its level by date or by seed. */
export interface ShortEntry {
  n: number;
  mechanic: string;
  date?: string;
  seed?: number;
  title?: string;
}

export interface SiteContent {
  /** Mechanic that plays at the bare domain. */
  home: string;
  shorts: ShortEntry[];
}

export interface Route {
  mechanic: string;
  /** Set when a specific day was asked for (by ?d= or by a Short). */
  date?: string;
  /** Set when a specific seed was asked for (by ?s= or by a Short). */
  seed?: number;
  /** Set when the path was a Short number that exists. */
  short?: number;
  /** Member code from ?code=, trimmed. */
  code?: string;
  /** True when the path named nothing we know and we fell back to home. */
  unknownPath: boolean;
}

function param(search: string, name: string): string | undefined {
  const query = search.startsWith('?') ? search.slice(1) : search;
  for (const part of query.split('&')) {
    const eq = part.indexOf('=');
    const key = eq < 0 ? part : part.slice(0, eq);
    if (key !== name) continue;
    const raw = eq < 0 ? '' : part.slice(eq + 1);
    try {
      return decodeURIComponent(raw.replace(/\+/g, ' '));
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function parseRoute(pathname: string, search: string, content: SiteContent, mechanicIds: readonly string[]): Route {
  const slug = pathname
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.html$/i, '')
    .toLowerCase();

  const home = mechanicIds.includes(content.home) ? content.home : (mechanicIds[0] as string);
  const route: Route = { mechanic: home, unknownPath: false };

  if (slug === '' || slug === 'index') {
    // home
  } else if (/^\d{1,6}$/.test(slug)) {
    const entry = content.shorts.find((s) => s.n === Number(slug) && mechanicIds.includes(s.mechanic));
    if (entry) {
      route.mechanic = entry.mechanic;
      route.short = entry.n;
      if (entry.date !== undefined && isDate(entry.date)) route.date = entry.date;
      if (entry.seed !== undefined && Number.isInteger(entry.seed)) route.seed = entry.seed >>> 0;
    } else {
      route.unknownPath = true;
    }
  } else if (mechanicIds.includes(slug)) {
    route.mechanic = slug;
  } else {
    route.unknownPath = true;
  }

  // A Short pins its level, so ?d= and ?s= only apply to the other pages.
  if (route.short === undefined) {
    const d = param(search, 'd');
    if (d !== undefined && isDate(d)) route.date = d;
    const s = param(search, 's');
    if (s !== undefined && /^\d{1,10}$/.test(s)) route.seed = Number(s) >>> 0;
  }

  const code = param(search, 'code');
  if (code !== undefined && code.trim() !== '') route.code = code.trim().slice(0, 80);
  return route;
}

/** The path that reopens the same level: "7" for a Short, otherwise "tower", "tower?d=..." or "tower?s=...". */
export function pathFor(route: Route): string {
  if (route.short !== undefined) return String(route.short);
  if (route.seed !== undefined) return `${route.mechanic}?s=${route.seed}`;
  if (route.date !== undefined) return `${route.mechanic}?d=${route.date}`;
  return route.mechanic;
}
