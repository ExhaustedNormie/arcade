/**
 * Tower Raid solver: the exact MaxScore, a route that reaches it, the
 * "obvious player" baseline and a brute-force search used only by tests.
 *
 * Why MaxScore is exact:
 * - A solver state is the set of rooms entered plus the armor charges, and
 *   the Marine's position only when the level has one-way links.
 * - Every rule is monotone in Power (more Power going in never gives less
 *   coming out), so for one state only the highest Power can matter.
 * - Each move enters exactly one new room. States are processed in layers by
 *   number of rooms entered, so a state is final before it is expanded.
 * The tests compare the result with exhaustive search through the real rules.
 */
import type { Outcome, Solution } from '../../kit/mechanic';
import { START_POWER, enter } from '../../kit/numbers';
import { frontier, legalMoves, links, move, outcome, start, thingOf, type Room, type TowerLevel } from './rules';

interface Seen {
  mask: number;
  armor: number;
  at: number;
  power: number;
  /** Key of the state this one was reached from, or -1 for the start. */
  from: number;
  /** Room entered to get here. */
  room: number;
}

export interface TowerSolution extends Solution<number> {
  /** Distinct states the search kept, a measure of how hard the level is to solve. */
  states: number;
}

export function solveTower(level: TowerLevel): TowerSolution {
  const count = level.rooms.length;
  const span = 2 ** count;
  const { oneWay } = links(level);
  // Position is part of the key only when it can matter.
  const keyOf = (mask: number, armor: number, at: number): number => mask + span * (armor + 8 * (oneWay ? at : 0));

  const all = new Map<number, Seen>();
  const first: Seen = { mask: 1 << level.start, armor: 0, at: level.start, power: START_POWER, from: -1, room: level.start };
  const firstKey = keyOf(first.mask, 0, first.at);
  all.set(firstKey, first);

  let layer = new Map<number, Seen>([[firstKey, first]]);
  let best = 0;
  let bestFrom = -1;
  let bestRoom = -1;

  for (let depth = 1; depth < count && layer.size > 0; depth++) {
    const next = new Map<number, Seen>();
    for (const [key, node] of layer) {
      for (const room of frontier(level, node.mask, node.at)) {
        const target = level.rooms[room] as Room;
        const body = enter({ power: node.power, armor: node.armor, alive: true }, thingOf(target));
        if (!body.alive) continue;
        if (target.kind === 'BOSS') {
          if (body.power > best) {
            best = body.power;
            bestFrom = key;
            bestRoom = room;
          }
          continue;
        }
        const nextKey = keyOf(node.mask | (1 << room), body.armor, room);
        const known = next.get(nextKey);
        if (!known || body.power > known.power) {
          next.set(nextKey, { mask: node.mask | (1 << room), armor: body.armor, at: room, power: body.power, from: key, room });
        }
      }
    }
    for (const [key, node] of next) all.set(key, node);
    layer = next;
  }

  const route: number[] = [];
  if (best > 0) {
    route.push(bestRoom);
    for (let key = bestFrom; key !== -1; ) {
      const node = all.get(key) as Seen;
      if (node.from === -1) break;
      route.push(node.room);
      key = node.from;
    }
    route.reverse();
  }
  return { best, exact: true, route, states: all.size };
}

/**
 * The "obvious player": what someone does who reads the numbers but does not
 * plan. Grab every pickup, fight the weakest alien that can be beaten, take
 * the boss as soon as nothing safer is left, step on a trap only when forced.
 * The generator uses it as a quality gate: a daily must be survivable this
 * way and must leave it short of the optimum.
 */
export function obviousPlay(level: TowerLevel): { outcome: Outcome; route: number[] } {
  let state = start(level);
  while (state.status === 'playing') {
    const options = legalMoves(level, state);
    let pick = -1;
    let pickRank = 99;
    let pickCost = 0;
    for (const room of options) {
      const target = level.rooms[room] as Room;
      const body = enter({ power: state.power, armor: state.armor, alive: true }, thingOf(target));
      let rank: number;
      let cost: number;
      if (!body.alive) {
        rank = 4; // only when nothing else is left
        cost = target.value;
      } else if (target.kind === 'ENEMY') {
        rank = 1;
        cost = target.value;
      } else if (target.kind === 'BOSS') {
        rank = 2;
        cost = 0;
      } else if (target.kind === 'TRAP_SUB' || target.kind === 'TRAP_HALF') {
        rank = 3;
        cost = state.power - body.power;
      } else {
        rank = 0; // key, door, armor, crate, empty room
        cost = 0;
      }
      if (rank < pickRank || (rank === pickRank && cost < pickCost)) {
        pick = room;
        pickRank = rank;
        pickCost = cost;
      }
    }
    if (pick === -1) break;
    state = move(level, state, pick);
  }
  return { outcome: outcome(level, state), route: state.route };
}

/**
 * Tries every order of legal taps through the real rules and returns the best
 * final Power (0 when the raid cannot be won). Exponential: for tests on small
 * towers only.
 */
export function exhaustiveBest(level: TowerLevel): number {
  let best = 0;
  const walk = (state: ReturnType<typeof start>): void => {
    if (state.status === 'won') {
      if (state.power > best) best = state.power;
      return;
    }
    if (state.status === 'lost') return;
    for (const room of legalMoves(level, state)) walk(move(level, state, room));
  };
  walk(start(level));
  return best;
}
