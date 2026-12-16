/**
 * What a finished run does to the save. Pure, so the rule is testable and the
 * shell only has to read and write one string in localStorage.
 *
 * Rules (docs/RULES.md, "Daily"):
 * - The first run of a mechanic's daily is the ranked one. Retries are free and unranked.
 * - One streak for the whole arcade: a day counts when any daily is finished, won or lost.
 * - A missing or corrupt save is a fresh start. Saves are treated as losable.
 */
import { addDays, isDate } from './daily';

export interface Save {
  v: 1;
  /** date -> mechanic id -> ranked percentage of that day's first run. */
  days: Record<string, Record<string, number>>;
  streak: number;
  bestStreak: number;
  /** Last date on which a daily was finished, or "" for never. */
  lastDay: string;
  /** Hash of the member code that unlocked this device, or "" when locked. */
  member: string;
}

const KEEP_DAYS = 60;

export function emptySave(): Save {
  return { v: 1, days: {}, streak: 0, bestStreak: 0, lastDay: '', member: '' };
}

/** Reads a save from stored text. Anything unexpected gives a fresh save. */
export function parseSave(text: string | null | undefined): Save {
  if (!text) return emptySave();
  try {
    const raw = JSON.parse(text) as Partial<Save> | null;
    if (!raw || raw.v !== 1 || typeof raw.days !== 'object' || raw.days === null) return emptySave();
    const save = emptySave();
    for (const date of Object.keys(raw.days)) {
      const entry = raw.days[date];
      if (!isDate(date) || typeof entry !== 'object' || entry === null) continue;
      const clean: Record<string, number> = {};
      for (const id of Object.keys(entry)) {
        const percent = entry[id];
        if (typeof percent === 'number' && Number.isInteger(percent) && percent >= 0 && percent <= 100) clean[id] = percent;
      }
      save.days[date] = clean;
    }
    if (typeof raw.streak === 'number' && Number.isInteger(raw.streak) && raw.streak >= 0) save.streak = raw.streak;
    if (typeof raw.bestStreak === 'number' && Number.isInteger(raw.bestStreak) && raw.bestStreak >= 0) save.bestStreak = raw.bestStreak;
    if (typeof raw.lastDay === 'string' && isDate(raw.lastDay)) save.lastDay = raw.lastDay;
    if (typeof raw.member === 'string') save.member = raw.member;
    return save;
  } catch {
    return emptySave();
  }
}

/** The ranked result already stored for this daily, or null when it has not been played. */
export function rankedResult(save: Save, date: string, mechanicId: string): number | null {
  const percent = save.days[date]?.[mechanicId];
  return percent === undefined ? null : percent;
}

/** The streak to show today: it is still alive if the last finished day was today or yesterday. */
export function liveStreak(save: Save, today: string): number {
  if (save.lastDay === today || save.lastDay === addDays(today, -1)) return save.streak;
  return 0;
}

/**
 * Records a finished daily run. Returns the new save and whether this run was
 * the ranked one. A second run of the same daily changes nothing.
 */
export function recordRun(save: Save, date: string, mechanicId: string, percent: number): { save: Save; ranked: boolean } {
  if (rankedResult(save, date, mechanicId) !== null) return { save, ranked: false };

  const days: Record<string, Record<string, number>> = {};
  const oldest = addDays(date, -KEEP_DAYS);
  for (const day of Object.keys(save.days)) {
    if (day > oldest) days[day] = { ...save.days[day] };
  }
  days[date] = { ...(days[date] ?? {}), [mechanicId]: percent };

  let streak = save.streak;
  if (save.lastDay !== date) {
    streak = save.lastDay === addDays(date, -1) ? save.streak + 1 : 1;
  }
  const bestStreak = streak > save.bestStreak ? streak : save.bestStreak;
  return { save: { v: 1, days, streak, bestStreak, lastDay: date, member: save.member }, ranked: true };
}
