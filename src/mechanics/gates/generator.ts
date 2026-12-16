/**
 * Gate Run generator (draft, see rules.ts).
 *
 * 1. Pick 6 to 8 rows and a random lane walk (one lane per row at most).
 * 2. Fill each row. The cell on the walk is sized so the walk survives it;
 *    the other cells are sized around the same Power, so some are better,
 *    some worse and some fatal.
 * 3. Solve with a zero-value boss for the best arrival Power and set the boss
 *    to 40 to 60% of it.
 * 4. Quality gate: reject roads that are too small or where the "label
 *    reader" dies or scores above 92%.
 *
 * GENERATOR OUTPUT IS A CONTRACT, exactly as for the tower: a change that
 * alters an existing seed bumps GEN_VERSION and re-records the golden hashes.
 */
import { START_POWER, enter, type Thing } from '../../kit/numbers';
import { Rng, hashSeed } from '../../kit/rng';
import { labelPlay, solveGates, type GatesLevel } from './rules';

export const GEN_VERSION = 1;

// ---- Tuning knobs. Ticket W1-5 plays 20 runs and adjusts these. ----
const LANES = 3;
const ROWS: readonly [number, number] = [6, 8];
/** Row mix in percent: gate rows, alien rows, the rest are mixed. */
const GATE_ROW_PCT = 40;
const ALIEN_ROW_PCT = 40;
/** At most this many ×2 gates on the sizing walk, so numbers stay readable. */
const WALK_MULTIPLIERS_MAX = 2;
const BOSS_PCT: readonly [number, number] = [40, 60];
export const MAX_SCORE_RANGE: readonly [number, number] = [100, 99_999];
export const LABEL_READER_MAX_PCT = 92;
const MAX_ATTEMPTS = 80;
// ---------------------------------------------------------------------

export interface Generated {
  level: GatesLevel;
  tries: number;
  fallback: boolean;
}

/** Gate numbers read better rounded: 12 stays 12, 47 becomes 45. */
function tidy(n: number): number {
  if (n < 12) return n < 1 ? 1 : n;
  return n - (n % 5);
}

function share(power: number, lo: number, hi: number, rng: Rng): number {
  return Math.floor((power * rng.int(lo, hi)) / 100);
}

function alien(power: number, lo: number, hi: number, rng: Rng): Thing {
  return { kind: 'enemy', value: Math.max(1, share(power, lo, hi, rng)) };
}

/** A gate that helps: mostly +X, sometimes ×2. */
function goodGate(power: number, rng: Rng, allowMul: boolean): Thing {
  if (allowMul && rng.chance(30)) return { kind: 'op', op: { t: 'mul', n: 2 } };
  return { kind: 'op', op: { t: 'add', n: tidy(Math.max(2, share(power, 20, 70, rng))) } };
}

/** A gate that hurts but does not kill at this Power. */
function badGate(power: number, rng: Rng): Thing {
  if (rng.chance(40)) return { kind: 'op', op: { t: 'div', n: rng.chance(70) ? 2 : 3 } };
  const n = Math.min(power - 1, tidy(Math.max(1, share(power, 20, 60, rng))));
  return { kind: 'op', op: { t: 'sub', n: Math.max(1, n) } };
}

function buildRoad(rng: Rng, seed: number): GatesLevel | null {
  const rowCount = rng.int(ROWS[0], ROWS[1]);
  const rows: Thing[][] = [];
  let lane = Math.floor(LANES / 2);
  let power = START_POWER;
  let multipliers = 0;

  for (let i = 0; i < rowCount; i++) {
    lane = Math.min(LANES - 1, Math.max(0, lane + rng.int(-1, 1)));
    const roll = rng.below(100);
    const kind = roll < GATE_ROW_PCT ? 'gates' : roll < GATE_ROW_PCT + ALIEN_ROW_PCT ? 'aliens' : 'mixed';
    const row: Thing[] = [];
    for (let l = 0; l < LANES; l++) {
      const gateCell = kind === 'gates' || (kind === 'mixed' && rng.chance(50));
      let thing: Thing;
      if (l === lane) {
        // On the walk: always survivable, usually helpful.
        if (gateCell) {
          thing = rng.chance(15) && power >= 8 ? badGate(power, rng) : goodGate(power, rng, multipliers < WALK_MULTIPLIERS_MAX);
        } else {
          thing = alien(power, 35, 90, rng);
          if (thing.kind === 'enemy' && thing.value >= power) thing = { kind: 'enemy', value: power - 1 };
        }
        if (thing.kind === 'op' && thing.op.t === 'mul') multipliers++;
      } else if (gateCell) {
        // Off the walk: a tempting sign that may or may not be the better one.
        thing = rng.chance(45) ? goodGate(power, rng, rng.chance(35)) : badGate(Math.max(2, power), rng);
      } else {
        // Off the walk: empty, a snack, or a pack that kills at this Power.
        thing = rng.chance(20) ? { kind: 'empty' } : alien(power, 50, 170, rng);
      }
      row.push(thing);
    }
    const body = enter({ power, armor: 0, alive: true }, row[lane] as Thing);
    if (!body.alive) return null;
    power = body.power;
    rows.push(row);
  }

  const draft: GatesLevel = { mechanic: 'gates', gen: GEN_VERSION, seed, lanes: LANES, rows, boss: 0, maxScore: 0 };
  const arrival = solveGates(draft).best; // boss is worth 0 here
  if (arrival < 2) return null;
  const boss = Math.min(arrival - 1, Math.max(1, share(arrival, BOSS_PCT[0], BOSS_PCT[1], rng)));
  return { ...draft, boss, maxScore: arrival + boss };
}

export function isShippable(level: GatesLevel): boolean {
  if (level.maxScore < MAX_SCORE_RANGE[0] || level.maxScore > MAX_SCORE_RANGE[1]) return false;
  const reader = labelPlay(level).outcome;
  if (reader.status !== 'won') return false;
  return Math.floor((reader.score * 100) / level.maxScore) <= LABEL_READER_MAX_PCT;
}

export function generateDetailed(rawSeed: number): Generated {
  const seed = rawSeed >>> 0;
  let lastSound: GatesLevel | null = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const level = buildRoad(new Rng(hashSeed(`gates:${GEN_VERSION}:${seed}:${attempt}`)), seed);
    if (!level) continue;
    if (isShippable(level)) return { level, tries: attempt + 1, fallback: false };
    lastSound = level;
  }
  if (!lastSound) throw new Error(`Gate Run generator found no sound road for seed ${seed}.`);
  return { level: lastSound, tries: MAX_ATTEMPTS, fallback: true };
}

export function generateGates(seed: number): GatesLevel {
  return generateDetailed(seed).level;
}
