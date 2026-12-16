/**
 * Tower Raid: level data, one run's state and what a tap does.
 *
 * Ruleset v1.0 from docs/RULES.md. A raid is a graph of rooms. The player taps
 * any room on the frontier (an unentered room one step from somewhere the
 * Marine can already stand); the Marine walks there through cleared rooms and
 * enters it. The arithmetic of entering is the kit's `enter`; this file adds
 * what is specific to the tower: the graph, keys and doors, and being stranded.
 *
 * Headless: no DOM, no clock, no randomness. Rooms carry a layout cell
 * (column, tier) for the view, and the rules never read it.
 */
import type { Outcome, Status } from '../../kit/mechanic';
import { START_POWER, enter, isCount, thingLabel, type Thing } from '../../kit/numbers';

export const ROOM_KINDS = ['EMPTY', 'ENEMY', 'BOSS', 'KEY', 'DOOR', 'TRAP_SUB', 'TRAP_HALF', 'CRATE_ADD', 'CRATE_MUL', 'ARMOR'] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

export interface Room {
  kind: RoomKind;
  /** N for ENEMY, B for BOSS, X for TRAP_SUB and CRATE_ADD, M for CRATE_MUL, the key id for KEY and DOOR, otherwise 0. */
  value: number;
  /** Layout only: [column, tier], tier 0 at the bottom. */
  cell: [number, number];
}

/** [a, b] is a two-way link. [a, b, 1] is a one-way drop from a to b. */
export type Edge = [number, number] | [number, number, 1];

export interface TowerLevel {
  mechanic: 'tower';
  /** Generator version that made it. */
  gen: number;
  seed: number;
  /** Index of the entry room. */
  start: number;
  rooms: Room[];
  edges: Edge[];
  /** Highest final Power any order of moves can reach (exact). */
  maxScore: number;
}

export interface TowerState {
  /** Bitmask of entered rooms. */
  entered: number;
  /** Room the Marine stands in. */
  at: number;
  power: number;
  armor: number;
  status: Status;
  /** Rooms tapped so far, in order. */
  route: number[];
}

/** The bitmask and the solver's state key assume this many rooms at most. */
export const MAX_ROOMS = 24;
export const MAX_ARMOR = 7;

interface Links {
  out: number[][];
  oneWay: boolean;
}

const linkCache = new WeakMap<TowerLevel, Links>();

/** Rooms reachable in one step from each room, built once per level object. */
export function links(level: TowerLevel): Links {
  let found = linkCache.get(level);
  if (!found) {
    const out: number[][] = level.rooms.map(() => []);
    let oneWay = false;
    for (const edge of level.edges) {
      (out[edge[0]] as number[]).push(edge[1]);
      if (edge.length === 2) (out[edge[1]] as number[]).push(edge[0]);
      else oneWay = true;
    }
    found = { out, oneWay };
    linkCache.set(level, found);
  }
  return found;
}

/** The kit "thing" a room resolves as. Keys, doors and empty rooms do nothing to the numbers. */
export function thingOf(room: Room): Thing {
  switch (room.kind) {
    case 'ENEMY':
      return { kind: 'enemy', value: room.value };
    case 'BOSS':
      return { kind: 'boss', value: room.value };
    case 'TRAP_SUB':
      return { kind: 'op', op: { t: 'sub', n: room.value } };
    case 'TRAP_HALF':
      return { kind: 'op', op: { t: 'div', n: 2 } };
    case 'CRATE_ADD':
      return { kind: 'op', op: { t: 'add', n: room.value } };
    case 'CRATE_MUL':
      return { kind: 'op', op: { t: 'mul', n: room.value } };
    case 'ARMOR':
      return { kind: 'armor' };
    default:
      return { kind: 'empty' };
  }
}

/** A key is held once its room has been entered. Keys are never consumed. */
export function holdsKey(level: TowerLevel, entered: number, keyId: number): boolean {
  for (let i = 0; i < level.rooms.length; i++) {
    const room = level.rooms[i] as Room;
    if (room.kind === 'KEY' && room.value === keyId && (entered & (1 << i)) !== 0) return true;
  }
  return false;
}

/** Bitmask of entered rooms the Marine can walk to from where he stands. */
export function standable(level: TowerLevel, entered: number, at: number): number {
  const { out, oneWay } = links(level);
  // With only two-way links every entered room stays reachable.
  if (!oneWay) return entered;
  let seen = 1 << at;
  const stack = [at];
  while (stack.length > 0) {
    const room = stack.pop() as number;
    for (const next of out[room] as number[]) {
      const bit = 1 << next;
      if ((entered & bit) !== 0 && (seen & bit) === 0) {
        seen |= bit;
        stack.push(next);
      }
    }
  }
  return seen;
}

/**
 * Rooms that can be tapped now, in ascending order. A door is left out until
 * its key is held. Rooms that would kill are included: fatal taps are legal.
 */
export function frontier(level: TowerLevel, entered: number, at: number): number[] {
  const { out } = links(level);
  const reach = standable(level, entered, at);
  let seen = 0;
  const list: number[] = [];
  for (let room = 0; room < level.rooms.length; room++) {
    if ((reach & (1 << room)) === 0) continue;
    for (const next of out[room] as number[]) {
      const bit = 1 << next;
      if ((entered & bit) !== 0 || (seen & bit) !== 0) continue;
      seen |= bit;
      const target = level.rooms[next] as Room;
      if (target.kind === 'DOOR' && !holdsKey(level, entered, target.value)) continue;
      list.push(next);
    }
  }
  return list.sort((a, b) => a - b);
}

export function start(level: TowerLevel): TowerState {
  return { entered: 1 << level.start, at: level.start, power: START_POWER, armor: 0, status: 'playing', route: [] };
}

export function legalMoves(level: TowerLevel, state: TowerState): number[] {
  return state.status === 'playing' ? frontier(level, state.entered, state.at) : [];
}

/** Enters a frontier room. Pure: returns the next state. Throws on an illegal tap. */
export function move(level: TowerLevel, state: TowerState, room: number): TowerState {
  if (state.status !== 'playing') throw new Error('The raid is over.');
  if (!frontier(level, state.entered, state.at).includes(room)) throw new Error(`Room ${room} cannot be entered now.`);

  const target = level.rooms[room] as Room;
  const body = enter({ power: state.power, armor: state.armor, alive: true }, thingOf(target));
  const route = [...state.route, room];
  if (!body.alive) {
    return { entered: state.entered, at: state.at, power: body.power, armor: body.armor, status: 'lost', route };
  }
  const entered = state.entered | (1 << room);
  if (target.kind === 'BOSS') {
    return { entered, at: room, power: body.power, armor: body.armor, status: 'won', route };
  }
  // Stranded is lost: nothing left to tap and the boss is still alive.
  const stranded = frontier(level, entered, room).length === 0;
  return { entered, at: room, power: body.power, armor: body.armor, status: stranded ? 'lost' : 'playing', route };
}

export function outcome(_level: TowerLevel, state: TowerState): Outcome {
  return { status: state.status, score: state.status === 'won' ? state.power : 0 };
}

export interface Preview {
  power: number;
  armor: number;
  dies: boolean;
  clears: boolean;
}

/** What tapping a room would do, for the "Power 10 → 16" hint. */
export function preview(level: TowerLevel, state: TowerState, room: number): Preview {
  const target = level.rooms[room] as Room;
  const body = enter({ power: state.power, armor: state.armor, alive: true }, thingOf(target));
  return { power: body.power, armor: body.armor, dies: !body.alive, clears: body.alive && target.kind === 'BOSS' };
}

/**
 * The rooms the Marine walks through to reach a frontier room, ending with
 * that room. Empty when the room cannot be reached. Shortest path through
 * cleared rooms.
 */
export function pathTo(level: TowerLevel, state: TowerState, room: number): number[] {
  const { out } = links(level);
  const from = new Map<number, number>([[state.at, -1]]);
  const queue = [state.at];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head] as number;
    for (const next of out[here] as number[]) {
      if (next === room) {
        const path = [room];
        for (let r = here; r !== state.at && r !== -1; r = from.get(r) as number) path.push(r);
        return path.reverse();
      }
      if ((state.entered & (1 << next)) !== 0 && !from.has(next)) {
        from.set(next, here);
        queue.push(next);
      }
    }
  }
  return [];
}

/** Structural problems of a level, in plain words. Empty when the level is sound. */
export function validate(input: unknown): string[] {
  const problems: string[] = [];
  const level = input as Partial<TowerLevel> | null;
  if (typeof level !== 'object' || level === null) return ['level is not an object'];
  if (level.mechanic !== 'tower') problems.push('mechanic must be "tower"');
  if (!isCount(level.gen) || !isCount(level.seed)) problems.push('gen and seed must be whole numbers');
  if (!Array.isArray(level.rooms) || level.rooms.length < 2 || level.rooms.length > MAX_ROOMS) {
    return [...problems, `rooms must be a list of 2 to ${MAX_ROOMS}`];
  }
  const count = level.rooms.length;
  if (!isCount(level.start) || level.start >= count) problems.push('start is not a room');
  if (!isCount(level.maxScore)) problems.push('maxScore must be a whole number');

  const cells = new Set<string>();
  const keys = new Map<number, number>();
  const doors = new Map<number, number>();
  let bosses = 0;
  let armor = 0;
  level.rooms.forEach((room, i) => {
    if (typeof room !== 'object' || room === null || !ROOM_KINDS.includes(room.kind)) {
      problems.push(`room ${i} has an unknown kind`);
      return;
    }
    if (!isCount(room.value)) problems.push(`room ${i} value must be a whole number`);
    if (!Array.isArray(room.cell) || room.cell.length !== 2 || !isCount(room.cell[0]) || !isCount(room.cell[1])) {
      problems.push(`room ${i} needs a [column, tier] cell`);
    } else {
      const cell = `${room.cell[0]},${room.cell[1]}`;
      if (cells.has(cell)) problems.push(`two rooms share cell ${cell}`);
      cells.add(cell);
    }
    if (room.kind === 'BOSS') bosses++;
    if (room.kind === 'ARMOR') armor++;
    if (room.kind === 'KEY') keys.set(room.value, (keys.get(room.value) ?? 0) + 1);
    if (room.kind === 'DOOR') doors.set(room.value, (doors.get(room.value) ?? 0) + 1);
    if (room.kind === 'CRATE_MUL' && room.value < 2) problems.push(`room ${i}: a multiplier must be 2 or more`);
  });
  if (bosses !== 1) problems.push(`a raid has exactly one boss, found ${bosses}`);
  if (armor > MAX_ARMOR) problems.push(`at most ${MAX_ARMOR} armor rooms`);
  for (const [id, n] of doors) {
    if (n !== 1) problems.push(`key id ${id} has ${n} doors, expected exactly one`);
    if (!keys.has(id)) problems.push(`door ${id} has no key`);
  }
  for (const [id, n] of keys) {
    if (n !== 1) problems.push(`key id ${id} appears ${n} times`);
    if (!doors.has(id)) problems.push(`key ${id} has no door`);
  }
  if (isCount(level.start) && level.start < count && (level.rooms[level.start] as Room).kind !== 'EMPTY') {
    problems.push('the entry room must be EMPTY');
  }

  if (!Array.isArray(level.edges)) return [...problems, 'edges must be a list'];
  const seen = new Set<string>();
  level.edges.forEach((edge, i) => {
    const ok =
      Array.isArray(edge) &&
      (edge.length === 2 || (edge.length === 3 && edge[2] === 1)) &&
      isCount(edge[0]) &&
      isCount(edge[1]) &&
      edge[0] < count &&
      edge[1] < count &&
      edge[0] !== edge[1];
    if (!ok) {
      problems.push(`edge ${i} is malformed`);
      return;
    }
    const a = edge[0] < edge[1] ? edge[0] : edge[1];
    const b = edge[0] < edge[1] ? edge[1] : edge[0];
    const pair = `${a}-${b}`;
    if (seen.has(pair)) problems.push(`rooms ${pair} are linked twice`);
    seen.add(pair);
  });
  return problems;
}

/** Short label for a room: "23", "+29", "×2", "÷2", "KEY", "DOOR", "BOSS 76". */
export function roomLabel(room: Room): string {
  switch (room.kind) {
    case 'EMPTY':
      return '';
    case 'KEY':
      return 'KEY';
    case 'DOOR':
      return 'DOOR';
    case 'BOSS':
      return `BOSS ${room.value}`;
    default:
      return thingLabel(thingOf(room));
  }
}

/** A terminal dump of the tower, top tier first, as "index:label". */
export function describe(level: TowerLevel): string {
  const lines = [`Tower seed=${level.seed} gen=${level.gen} rooms=${level.rooms.length} max=${level.maxScore}`];
  let top = 0;
  let wide = 0;
  for (const room of level.rooms) {
    if (room.cell[1] > top) top = room.cell[1];
    if (room.cell[0] > wide) wide = room.cell[0];
  }
  for (let tier = top; tier >= 0; tier--) {
    let line = `  tier ${tier} |`;
    for (let col = 0; col <= wide; col++) {
      const index = level.rooms.findIndex((room) => room.cell[0] === col && room.cell[1] === tier);
      const text = index < 0 ? '' : `${index}:${index === level.start ? 'START' : roomLabel(level.rooms[index] as Room)}`;
      line += ` ${text.padEnd(12)}`;
    }
    lines.push(line.trimEnd());
  }
  lines.push(`  links: ${level.edges.map((edge) => `${edge[0]}${edge.length === 3 ? '>' : '-'}${edge[1]}`).join(' ')}`);
  return lines.join('\n');
}

export function routeText(level: TowerLevel, route: readonly number[]): string {
  return route.map((index) => roomLabel(level.rooms[index] as Room)).join(' > ');
}
