/**
 * Gate Run: the swipe-through-the-gates runner, as headless rules.
 *
 * DRAFT RULES v0.1 (docs/RULES.md, "Gate Run"). They are a first proposal to
 * be played and ruled on in ticket W1-5, not a locked design.
 *
 * The road has rows of three lanes. Each step the squad advances one row and
 * may shift at most one lane, which is what turns "pick the bigger number"
 * into a route to plan. Entering a cell resolves it with the same arithmetic
 * as every other mechanic (kit `enter`): gates add, subtract, multiply and
 * divide, an alien pack is beaten by strictly more Power and absorbed. After
 * the last row the boss fills the road.
 *
 * Time is not part of the rules. The view scrolls the road and decides which
 * lane the squad is in when it crosses a row; the logic only sees one lane
 * choice per row. That keeps runs replayable and the optimum exactly solvable.
 */
import type { Outcome, Solution, Status } from '../../kit/mechanic';
import { START_POWER, enter, isCount, thingLabel, type Thing } from '../../kit/numbers';

export interface GatesLevel {
  mechanic: 'gates';
  gen: number;
  seed: number;
  lanes: number;
  /** rows[i][lane] is what stands in that lane of row i. Row 0 is met first. */
  rows: Thing[][];
  /** Boss value. The boss is the step after the last row, in every lane. */
  boss: number;
  /** Highest final Power any lane path can reach (exact). */
  maxScore: number;
}

export interface GatesState {
  /** Rows passed so far. Equal to rows.length while the boss is still ahead. */
  row: number;
  lane: number;
  power: number;
  status: Status;
  /** Lane chosen at each step so far. */
  picks: number[];
}

export const MAX_ROWS = 12;

export function startLane(level: GatesLevel): number {
  return Math.floor(level.lanes / 2);
}

export function start(level: GatesLevel): GatesState {
  return { row: 0, lane: startLane(level), power: START_POWER, status: 'playing', picks: [] };
}

/** Lanes the squad can be in at the next step: its own lane or a neighbor. */
export function reachableLanes(level: GatesLevel, lane: number): number[] {
  const list: number[] = [];
  for (let l = lane - 1; l <= lane + 1; l++) {
    if (l >= 0 && l < level.lanes) list.push(l);
  }
  return list;
}

export function legalLanes(level: GatesLevel, state: GatesState): number[] {
  return state.status === 'playing' ? reachableLanes(level, state.lane) : [];
}

/** What stands ahead in a lane at the next step: a row cell, or the boss. */
export function ahead(level: GatesLevel, state: GatesState, lane: number): Thing {
  return state.row < level.rows.length ? ((level.rows[state.row] as Thing[])[lane] as Thing) : { kind: 'boss', value: level.boss };
}

/** Advances one step into the given lane. Pure. Throws on an unreachable lane. */
export function advance(level: GatesLevel, state: GatesState, lane: number): GatesState {
  if (state.status !== 'playing') throw new Error('The run is over.');
  if (!reachableLanes(level, state.lane).includes(lane)) throw new Error(`Lane ${lane} cannot be reached from lane ${state.lane}.`);

  const atBoss = state.row >= level.rows.length;
  const body = enter({ power: state.power, armor: 0, alive: true }, ahead(level, state, lane));
  const picks = [...state.picks, lane];
  if (!body.alive) return { row: state.row, lane, power: body.power, status: 'lost', picks };
  return { row: state.row + 1, lane, power: body.power, status: atBoss ? 'won' : 'playing', picks };
}

export function outcome(_level: GatesLevel, state: GatesState): Outcome {
  return { status: state.status, score: state.status === 'won' ? state.power : 0 };
}

/**
 * Exact MaxScore by dynamic programming over (row, lane).
 *
 * Valid because every thing on the road is monotone in Power: arriving with
 * more never leaves you with less, so only the best Power per lane matters.
 * The tests compare this with brute force over every lane path.
 */
export function solveGates(level: GatesLevel): Solution<number> {
  const lanes = level.lanes;
  let power: number[] = [];
  for (let l = 0; l < lanes; l++) power.push(l === startLane(level) ? START_POWER : -1);
  const cameFrom: number[][] = [];

  for (const row of level.rows) {
    const next: number[] = [];
    const from: number[] = [];
    for (let l = 0; l < lanes; l++) {
      let best = -1;
      let bestFrom = -1;
      for (let p = l - 1; p <= l + 1; p++) {
        const arriving = p >= 0 && p < lanes ? (power[p] as number) : -1;
        if (arriving <= 0) continue;
        const body = enter({ power: arriving, armor: 0, alive: true }, row[l] as Thing);
        if (body.alive && body.power > best) {
          best = body.power;
          bestFrom = p;
        }
      }
      next.push(best);
      from.push(bestFrom);
    }
    cameFrom.push(from);
    power = next;
  }

  let lane = -1;
  for (let l = 0; l < lanes; l++) {
    if ((power[l] as number) > level.boss && (lane === -1 || (power[l] as number) > (power[lane] as number))) lane = l;
  }
  if (lane === -1) return { best: 0, exact: true, route: [] };

  const best = (power[lane] as number) + level.boss;
  const route: number[] = [lane]; // the boss step, taken in the lane we arrive in
  for (let i = level.rows.length - 1; i >= 0; i--) {
    route.push(lane);
    lane = (cameFrom[i] as number[])[lane] as number;
  }
  return { best, exact: true, route: route.reverse() };
}

/**
 * The "label reader": someone who steers by what the signs look like and does
 * no arithmetic or planning. Multiply beats add beats a beatable alien pack
 * beats an empty lane beats subtract beats divide; never into something fatal
 * unless every reachable lane is. The generator requires a daily to be
 * survivable this way and to leave it short of the optimum.
 */
export function labelPlay(level: GatesLevel): { outcome: Outcome; route: number[] } {
  let state = start(level);
  while (state.status === 'playing') {
    let pick = -1;
    let pickRank = 99;
    let pickTie = 0;
    for (const lane of reachableLanes(level, state.lane)) {
      const thing = ahead(level, state, lane);
      const fatal = !enter({ power: state.power, armor: 0, alive: true }, thing).alive;
      let rank: number;
      let tie = 0; // lower is preferred
      if (fatal) {
        rank = 6;
      } else if (thing.kind === 'boss') {
        rank = 0;
      } else if (thing.kind === 'op' && thing.op.t === 'mul') {
        rank = 0;
        tie = -thing.op.n;
      } else if (thing.kind === 'op' && thing.op.t === 'add') {
        rank = 1;
        tie = -thing.op.n;
      } else if (thing.kind === 'enemy') {
        rank = 2;
        tie = -thing.value;
      } else if (thing.kind === 'op' && thing.op.t === 'sub') {
        rank = 4;
        tie = thing.op.n;
      } else if (thing.kind === 'op') {
        rank = 5;
        tie = thing.op.n;
      } else {
        rank = 3;
      }
      if (rank < pickRank || (rank === pickRank && tie < pickTie)) {
        pick = lane;
        pickRank = rank;
        pickTie = tie;
      }
    }
    if (pick === -1) break;
    state = advance(level, state, pick);
  }
  return { outcome: outcome(level, state), route: state.picks };
}

/** Every lane path through the real rules. For tests: 3^(rows + 1) runs. */
export function exhaustiveBest(level: GatesLevel): number {
  let best = 0;
  const walk = (state: GatesState): void => {
    if (state.status === 'won') {
      if (state.power > best) best = state.power;
      return;
    }
    if (state.status === 'lost') return;
    for (const lane of reachableLanes(level, state.lane)) walk(advance(level, state, lane));
  };
  walk(start(level));
  return best;
}

export function validate(input: unknown): string[] {
  const level = input as Partial<GatesLevel> | null;
  if (typeof level !== 'object' || level === null) return ['level is not an object'];
  const problems: string[] = [];
  if (level.mechanic !== 'gates') problems.push('mechanic must be "gates"');
  if (!isCount(level.gen) || !isCount(level.seed)) problems.push('gen and seed must be whole numbers');
  if (!isCount(level.lanes) || level.lanes < 2 || level.lanes > 5) problems.push('lanes must be 2 to 5');
  if (!isCount(level.boss) || level.boss < 1) problems.push('boss must be a whole number from 1');
  if (!isCount(level.maxScore)) problems.push('maxScore must be a whole number');
  if (!Array.isArray(level.rows) || level.rows.length < 1 || level.rows.length > MAX_ROWS) {
    return [...problems, `rows must be a list of 1 to ${MAX_ROWS}`];
  }
  level.rows.forEach((row, i) => {
    if (!Array.isArray(row) || row.length !== level.lanes) {
      problems.push(`row ${i} must have one cell per lane`);
      return;
    }
    row.forEach((thing, lane) => {
      const where = `row ${i} lane ${lane}`;
      if (typeof thing !== 'object' || thing === null) problems.push(`${where} is not a thing`);
      else if (thing.kind === 'enemy') {
        if (!isCount(thing.value) || thing.value < 1) problems.push(`${where}: alien value must be 1 or more`);
      } else if (thing.kind === 'op') {
        const op = thing.op;
        const known = op && (op.t === 'add' || op.t === 'sub' || op.t === 'mul' || op.t === 'div');
        if (!known || !isCount(op.n) || op.n < 1) problems.push(`${where}: malformed gate`);
        else if ((op.t === 'mul' || op.t === 'div') && op.n < 2) problems.push(`${where}: ×1 and ÷1 gates are not allowed`);
      } else if (thing.kind !== 'empty') {
        // Armor and bosses on the road are not part of the draft rules; the solver assumes neither.
        problems.push(`${where}: "${String(thing.kind)}" cannot stand on the road`);
      }
    });
  });
  return problems;
}

/** A terminal dump of the road, far end first. Aliens are shown as "a33". */
export function describe(level: GatesLevel): string {
  const cell = (thing: Thing): string => (thing.kind === 'enemy' ? `a${thing.value}` : thing.kind === 'empty' ? '.' : thingLabel(thing)).padStart(6);
  const lines = [`Road seed=${level.seed} gen=${level.gen} rows=${level.rows.length} boss=${level.boss} max=${level.maxScore}`];
  lines.push(`  boss  | ${String(level.boss).padStart(6)}`);
  for (let i = level.rows.length - 1; i >= 0; i--) {
    lines.push(`  row ${String(i).padEnd(2)}|${(level.rows[i] as Thing[]).map(cell).join('')}`);
  }
  return lines.join('\n');
}

/** A route as lane letters and what was met, e.g. "C ×2 > R +50 > C a8 > BOSS 20". */
export function routeText(level: GatesLevel, route: readonly number[]): string {
  const names = level.lanes === 3 ? ['L', 'C', 'R'] : [];
  return route
    .map((lane, i) => {
      if (i >= level.rows.length) return `BOSS ${level.boss}`;
      const thing = (level.rows[i] as Thing[])[lane] as Thing;
      const label = thing.kind === 'enemy' ? `a${thing.value}` : thing.kind === 'empty' ? '.' : thingLabel(thing);
      return `${names[lane] ?? lane} ${label}`;
    })
    .join(' > ');
}
