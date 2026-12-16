/**
 * Tower Raid generator: a seed in, a solver-verified raid out.
 *
 * Pipeline:
 * 1. Take the 3 x 5 grid, drop 0 to 2 rooms, grow a random tree from the
 *    entry and add up to two extra walkways.
 * 2. Put the boss on the highest dead end, so nothing can sit behind it.
 * 3. Hand out roles: door and key, two traps on through-rooms, the ×2, one or
 *    two crates, armor. Everything else is an alien.
 * 4. Walk a random full-clear route and size each number against the Marine's
 *    Power on arrival, so a route that enters every room always exists.
 * 5. Solve with a zero-value boss to get the best possible arrival Power and
 *    set the boss to 40 to 60% of it.
 * 6. Quality gate: reject raids that are too small, that give no real first
 *    choice, or where the obvious player dies or scores above 92%.
 *
 * GENERATOR OUTPUT IS A CONTRACT. Changing anything below that alters the
 * level of an existing seed means: bump GEN_VERSION, re-record the golden
 * hashes in generator.test.ts on purpose, and re-bake unpublished dailies.
 */
import { enter } from '../../kit/numbers';
import { Rng, hashSeed } from '../../kit/rng';
import { frontier, move, start, thingOf, type Edge, type Room, type RoomKind, type TowerLevel } from './rules';
import { obviousPlay, solveTower } from './solver';

export const GEN_VERSION = 1;

// ---- Tuning knobs. Ticket W1-3 plays 20 raids and adjusts these. ----
export const COLS = 3;
export const TIERS = 5;
/** Rooms removed from the full grid: 0 to this many. */
const REMOVE_ROOMS_MAX = 2;
/** Links added on top of the spanning tree: 0 to this many. */
const EXTRA_WALKWAYS_MAX = 2;
/** The boss must sit at least this high. */
const MIN_BOSS_TIER = 2;
const DOOR_CHANCE_PCT = 60;
const ARMOR_CHANCE_PCT = 50;
const MIN_ALIENS = 4;
/** An alien is this share of the Marine's Power when the sizing route reaches it. */
const ALIEN_PCT: readonly [number, number] = [35, 90];
const CRATE_ADD_PCT: readonly [number, number] = [20, 60];
const TRAP_SUB_PCT: readonly [number, number] = [20, 45];
/** The boss is this share of the best possible Power on arrival. */
const BOSS_PCT: readonly [number, number] = [40, 60];
export const MAX_SCORE_RANGE: readonly [number, number] = [100, 99_999];
/** The obvious player must survive and score no more than this. */
export const OBVIOUS_MAX_PCT = 92;
const MAX_ATTEMPTS = 80;
// ----------------------------------------------------------------------

export interface Generated {
  level: TowerLevel;
  /** Attempts used, starting at 1. */
  tries: number;
  /** True when no attempt passed the quality gate and the last sound raid was shipped anyway. */
  fallback: boolean;
}

const cellOf = (col: number, tier: number): number => tier * COLS + col;

function gridNeighbors(cell: number): number[] {
  const col = cell % COLS;
  const tier = (cell - col) / COLS;
  const list: number[] = [];
  if (col > 0) list.push(cellOf(col - 1, tier));
  if (col < COLS - 1) list.push(cellOf(col + 1, tier));
  if (tier > 0) list.push(cellOf(col, tier - 1));
  if (tier < TIERS - 1) list.push(cellOf(col, tier + 1));
  return list;
}

/** Is every cell still reachable from the entry if `without` is removed? */
function staysConnected(present: ReadonlySet<number>, entry: number, without: number): boolean {
  const seen = new Set<number>([entry]);
  const stack = [entry];
  while (stack.length > 0) {
    for (const next of gridNeighbors(stack.pop() as number)) {
      if (next !== without && present.has(next) && !seen.has(next)) {
        seen.add(next);
        stack.push(next);
      }
    }
  }
  return seen.size === present.size - 1;
}

/** Rooms reachable from room 0 without passing through `blocked`. */
function reachableAvoiding(adjacent: readonly number[][], blocked: number): Set<number> {
  const seen = new Set<number>([0]);
  const stack = [0];
  while (stack.length > 0) {
    for (const next of adjacent[stack.pop() as number] as number[]) {
      if (next !== blocked && !seen.has(next)) {
        seen.add(next);
        stack.push(next);
      }
    }
  }
  return seen;
}

function percentOf(power: number, range: readonly [number, number], rng: Rng): number {
  return Math.floor((power * rng.int(range[0], range[1])) / 100);
}

function buildTower(rng: Rng, seed: number): TowerLevel | null {
  // 1. Cells, tree, extra walkways. Room 0 is the entry on the bottom tier.
  const entry = cellOf(rng.below(COLS), 0);
  const present = new Set<number>();
  for (let cell = 0; cell < COLS * TIERS; cell++) present.add(cell);
  for (let k = rng.int(0, REMOVE_ROOMS_MAX); k > 0; k--) {
    const removable = [...present].filter((cell) => cell !== entry && staysConnected(present, entry, cell));
    if (removable.length === 0) break;
    present.delete(rng.pick(removable));
  }

  const cells: number[] = [entry];
  const indexOf = new Map<number, number>([[entry, 0]]);
  const edges: Edge[] = [];
  const linked = new Set<string>();
  const pairKey = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);
  while (cells.length < present.size) {
    const open: [number, number][] = [];
    for (const from of cells) {
      for (const to of gridNeighbors(from)) {
        if (present.has(to) && !indexOf.has(to)) open.push([from, to]);
      }
    }
    if (open.length === 0) return null;
    const [from, to] = rng.pick(open);
    indexOf.set(to, cells.length);
    cells.push(to);
    edges.push([indexOf.get(from) as number, indexOf.get(to) as number]);
    linked.add(pairKey(from, to));
  }
  const spare: [number, number][] = [];
  for (const from of cells) {
    for (const to of gridNeighbors(from)) {
      if (from < to && present.has(to) && !linked.has(pairKey(from, to))) spare.push([from, to]);
    }
  }
  rng.shuffle(spare);
  for (let k = rng.int(0, EXTRA_WALKWAYS_MAX); k > 0 && spare.length > 0; k--) {
    const [from, to] = spare.pop() as [number, number];
    edges.push([indexOf.get(from) as number, indexOf.get(to) as number]);
  }

  const count = cells.length;
  const adjacent: number[][] = cells.map(() => []);
  for (const [a, b] of edges) {
    (adjacent[a] as number[]).push(b);
    (adjacent[b] as number[]).push(a);
  }
  const tierOf = (room: number): number => Math.floor((cells[room] as number) / COLS);

  // 2. Boss on the highest dead end.
  const deadEnds: number[] = [];
  for (let room = 1; room < count; room++) {
    if ((adjacent[room] as number[]).length === 1) deadEnds.push(room);
  }
  if (deadEnds.length === 0) return null;
  const top = Math.max(...deadEnds.map(tierOf));
  if (top < MIN_BOSS_TIER) return null;
  const boss = rng.pick(deadEnds.filter((room) => tierOf(room) === top));

  // 3. Roles.
  const kinds: RoomKind[] = cells.map(() => 'ENEMY');
  kinds[0] = 'EMPTY';
  kinds[boss] = 'BOSS';
  const free = new Set<number>();
  for (let room = 1; room < count; room++) if (room !== boss) free.add(room);

  if (rng.chance(DOOR_CHANCE_PCT)) {
    // A door that matters stands on every way to the boss, with its key on the entry side.
    const choices: { door: number; keys: number[] }[] = [];
    for (const door of free) {
      const side = reachableAvoiding(adjacent, door);
      if (side.has(boss)) continue;
      const keys = [...side].filter((room) => free.has(room) && room !== door);
      if (keys.length > 0) choices.push({ door, keys });
    }
    if (choices.length > 0) {
      const choice = rng.pick(choices);
      const key = rng.pick(choice.keys);
      kinds[choice.door] = 'DOOR';
      kinds[key] = 'KEY';
      free.delete(choice.door);
      free.delete(key);
    }
  }

  const through = rng.shuffle([...free].filter((room) => (adjacent[room] as number[]).length >= 2));
  if (through.length < 2) return null;
  kinds[through[0] as number] = 'TRAP_SUB';
  kinds[through[1] as number] = 'TRAP_HALF';
  free.delete(through[0] as number);
  free.delete(through[1] as number);

  const pool = rng.shuffle([...free]);
  const take = (kind: RoomKind): void => {
    const room = pool.pop();
    if (room !== undefined) kinds[room] = kind;
  };
  take('CRATE_MUL');
  for (let k = rng.int(1, 2); k > 0; k--) take('CRATE_ADD');
  if (rng.chance(ARMOR_CHANCE_PCT)) take('ARMOR');
  if (kinds.filter((kind) => kind === 'ENEMY').length < MIN_ALIENS) return null;

  const rooms: Room[] = cells.map((cell, room) => ({
    kind: kinds[room] as RoomKind,
    value: kinds[room] === 'KEY' || kinds[room] === 'DOOR' ? 1 : kinds[room] === 'CRATE_MUL' ? 2 : 0,
    cell: [cell % COLS, Math.floor(cell / COLS)],
  }));
  const draft: TowerLevel = { mechanic: 'tower', gen: GEN_VERSION, seed, start: 0, rooms, edges, maxScore: 0 };

  // 4. Size the numbers along a random route that clears every room before the boss.
  let state = start(draft);
  let cleared = 1;
  for (;;) {
    const options = frontier(draft, state.entered, state.at).filter((room) => room !== boss);
    if (options.length === 0) break;
    const room = rng.pick(options);
    const target = rooms[room] as Room;
    const power = state.power;
    if (target.kind === 'ENEMY') {
      target.value = Math.min(power - 1, Math.max(1, percentOf(power, ALIEN_PCT, rng)));
    } else if (target.kind === 'CRATE_ADD') {
      target.value = Math.max(1, percentOf(power, CRATE_ADD_PCT, rng));
    } else if (target.kind === 'TRAP_SUB') {
      target.value = Math.max(1, percentOf(power, TRAP_SUB_PCT, rng));
    }
    if (!enter({ power, armor: state.armor, alive: true }, thingOf(target)).alive) return null;
    state = move(draft, state, room);
    cleared++;
    if (state.status !== 'playing') return null;
  }
  if (cleared !== count - 1) return null;

  // 5. Boss value from the best possible arrival Power.
  const arrival = solveTower(draft).best; // boss is worth 0 here
  if (arrival < 2) return null;
  const bossValue = Math.min(arrival - 1, Math.max(1, percentOf(arrival, BOSS_PCT, rng)));
  (rooms[boss] as Room).value = bossValue;

  return { mechanic: 'tower', gen: GEN_VERSION, seed, start: 0, rooms, edges, maxScore: arrival + bossValue };
}

/** The quality gate for a daily. Each reason it can fail is one line here. */
export function isShippable(level: TowerLevel): boolean {
  if (level.maxScore < MAX_SCORE_RANGE[0] || level.maxScore > MAX_SCORE_RANGE[1]) return false;

  // A real choice on the first tap: at least two rooms, at least one of them safe.
  const first = start(level);
  const options = frontier(level, first.entered, first.at);
  if (options.length < 2) return false;
  const safe = options.some((room) => enter({ power: first.power, armor: 0, alive: true }, thingOf(level.rooms[room] as Room)).alive);
  if (!safe) return false;

  // Cautious, unplanned play survives, and planning is worth something.
  const obvious = obviousPlay(level).outcome;
  if (obvious.status !== 'won') return false;
  return Math.floor((obvious.score * 100) / level.maxScore) <= OBVIOUS_MAX_PCT;
}

export function generateDetailed(rawSeed: number): Generated {
  const seed = rawSeed >>> 0;
  let lastSound: TowerLevel | null = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const level = buildTower(new Rng(hashSeed(`tower:${GEN_VERSION}:${seed}:${attempt}`)), seed);
    if (!level) continue;
    if (isShippable(level)) return { level, tries: attempt + 1, fallback: false };
    lastSound = level;
  }
  if (!lastSound) throw new Error(`Tower generator found no sound raid for seed ${seed}.`);
  return { level: lastSound, tries: MAX_ATTEMPTS, fallback: true };
}

export function generateTower(seed: number): TowerLevel {
  return generateDetailed(seed).level;
}
