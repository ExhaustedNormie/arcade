/**
 * The save, in one localStorage key. In-app browsers can wipe storage at any
 * time, so every read and write is allowed to fail and nothing in the game
 * depends on a save being there. The rules for what a run does to the save
 * are pure functions in kit/streak.ts.
 */
import { emptySave, parseSave, type Save } from '../kit/streak';

const KEY = 'en.save.v1';

export function loadSave(): Save {
  try {
    return parseSave(window.localStorage.getItem(KEY));
  } catch {
    return emptySave();
  }
}

export function storeSave(save: Save): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Private tabs and some in-app browsers refuse writes. The run still counts on screen.
  }
}
