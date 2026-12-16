import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { addDays, seedFor } from '../../kit/daily';
import { replay, scorePercent } from '../../kit/mechanic';
import { Rng } from '../../kit/rng';
import { LAUNCH_DAY_GODOT, LAUNCH_DAY_ROUTE, room, tower } from './fixtures';
import { GEN_VERSION, MAX_SCORE_RANGE, OBVIOUS_MAX_PCT, generateDetailed, generateTower, isShippable } from './generator';
import { towerLogic } from './logic';
import { frontier, legalMoves, move, pathTo, preview, start, validate, type Edge, type Room, type RoomKind, type TowerLevel } from './rules';
import { exhaustiveBest, obviousPlay, solveTower } from './solver';

describe('tower rules (docs/RULES.md)', () => {
  it('starts on the entry with Power 10 and offers the rooms one step away', () => {
    const state = start(LAUNCH_DAY_GODOT);
    expect(state.power).toBe(10);
    expect(legalMoves(LAUNCH_DAY_GODOT, state)).toEqual([1, 2, 3]);
  });

  it('lets the Marine walk through cleared rooms to any frontier room', () => {
    let state = start(LAUNCH_DAY_GODOT);
    state = move(LAUNCH_DAY_GODOT, state, 3); // alien 6 -> Power 16
    expect(state.power).toBe(16);
    expect(legalMoves(LAUNCH_DAY_GODOT, state)).toEqual([1, 2, 6]);
    expect(pathTo(LAUNCH_DAY_GODOT, state, 1)).toEqual([0, 1]); // back through the entry
    state = move(LAUNCH_DAY_GODOT, state, 1); // ×2 -> 32
    expect(state.power).toBe(32);
    expect(state.at).toBe(1);
  });

  it('allows fatal taps and ends the raid on them', () => {
    const state = move(LAUNCH_DAY_GODOT, start(LAUNCH_DAY_GODOT), 2); // alien 23 against Power 10
    expect(state.status).toBe('lost');
    expect(preview(LAUNCH_DAY_GODOT, start(LAUNCH_DAY_GODOT), 2).dies).toBe(true);
    expect(legalMoves(LAUNCH_DAY_GODOT, state)).toEqual([]);
    expect(() => move(LAUNCH_DAY_GODOT, state, 1)).toThrow();
  });

  it('refuses a tap on a room that is not on the frontier', () => {
    expect(() => move(LAUNCH_DAY_GODOT, start(LAUNCH_DAY_GODOT), 12)).toThrow();
  });

  it('keeps a door shut until its key is held, and never consumes the key', () => {
    // 0 start - 1 door - 3 boss, and 0 - 2 key
    const level = tower(
      [room('EMPTY', 0, 0, 0), room('DOOR', 1, 0, 1), room('KEY', 1, 1, 0), room('BOSS', 5, 0, 2)],
      [
        [0, 1],
        [0, 2],
        [1, 3],
      ],
    );
    let state = start(level);
    expect(legalMoves(level, state)).toEqual([2]);
    state = move(level, state, 2);
    expect(legalMoves(level, state)).toEqual([1]);
    state = move(level, state, 1);
    expect(state.power).toBe(10); // a door does nothing to the numbers
    state = move(level, state, 3);
    expect(state.status).toBe('won');
    expect(state.power).toBe(15); // boss biomass counts
  });

  it('counts being stranded as a loss', () => {
    // The key is behind its own door: after the crate nothing can be tapped.
    const level = tower(
      [room('EMPTY', 0, 0, 0), room('CRATE_ADD', 5, 1, 0), room('DOOR', 1, 0, 1), room('KEY', 1, 0, 2), room('BOSS', 5, 0, 3)],
      [
        [0, 1],
        [0, 2],
        [2, 3],
        [3, 4],
      ],
    );
    const state = move(level, start(level), 1);
    expect(state.status).toBe('lost');
    expect(solveTower(level).best).toBe(0);
    expect(exhaustiveBest(level)).toBe(0);
  });

  it('supports one-way drops: you cannot climb back up', () => {
    // 0 -> 1 is a drop. Room 2 hangs off the entry and is lost once you drop.
    const edges: Edge[] = [
      [0, 1, 1],
      [0, 2],
      [1, 3],
    ];
    const level = tower([room('EMPTY', 0, 0, 1), room('EMPTY', 0, 0, 0), room('CRATE_ADD', 7, 1, 1), room('BOSS', 12, 1, 0)], edges);
    const dropped = move(level, start(level), 1);
    expect(legalMoves(level, dropped)).toEqual([3]); // the crate is out of reach now
    expect(move(level, dropped, 3).status).toBe('lost'); // 10 does not beat 12
    const solved = solveTower(level);
    expect(solved.route).toEqual([2, 1, 3]); // crate first, then drop
    expect(solved.best).toBe(29);
  });

  it('previews what a tap would do', () => {
    const state = start(LAUNCH_DAY_GODOT);
    expect(preview(LAUNCH_DAY_GODOT, state, 3)).toEqual({ power: 16, armor: 0, dies: false, clears: false });
    expect(preview(LAUNCH_DAY_GODOT, state, 1)).toEqual({ power: 20, armor: 0, dies: false, clears: false });
  });

  it('reports structural problems in a level loaded from JSON', () => {
    expect(validate(LAUNCH_DAY_GODOT)).toEqual([]);
    expect(validate(null).length).toBeGreaterThan(0);
    const noBoss = tower([room('EMPTY', 0, 0, 0), room('ENEMY', 3, 0, 1)], [[0, 1]]);
    expect(validate(noBoss).join(' ')).toContain('exactly one boss');
    const lonelyDoor = tower([room('EMPTY', 0, 0, 0), room('DOOR', 1, 0, 1), room('BOSS', 3, 0, 2)], [
      [0, 1],
      [1, 2],
    ]);
    expect(validate(lonelyDoor).join(' ')).toContain('has no key');
    const badEdge = tower([room('EMPTY', 0, 0, 0), room('BOSS', 3, 0, 1)], [[0, 5]]);
    expect(validate(badEdge).join(' ')).toContain('malformed');
  });
});

describe('tower solver', () => {
  it('agrees with the archived Godot solver on the old launch-day raid: MaxScore 228', () => {
    const solved = solveTower(LAUNCH_DAY_GODOT);
    expect(solved.best).toBe(228);
    expect(solved.exact).toBe(true);
    expect(replay(towerLogic, LAUNCH_DAY_GODOT, solved.route).outcome).toEqual({ status: 'won', score: 228 });
    // The route Godot printed is also optimal here.
    expect(replay(towerLogic, LAUNCH_DAY_GODOT, LAUNCH_DAY_ROUTE).outcome).toEqual({ status: 'won', score: 228 });
    expect(exhaustiveBest(LAUNCH_DAY_GODOT)).toBe(228);
  });

  it('agrees with Godot on the obvious player for that raid: survives with 92%', () => {
    const obvious = obviousPlay(LAUNCH_DAY_GODOT).outcome;
    expect(obvious.status).toBe('won');
    expect(obvious.score).toBe(211);
    expect(scorePercent(obvious.score, 228)).toBe(92);
  });

  // Random small towers with every feature the rules have: doors, armor,
  // one-way drops, traps that kill and layouts that cannot be won.
  function randomSmallTower(rng: Rng): TowerLevel {
    const count = rng.int(4, 9);
    const kinds: RoomKind[] = [];
    for (let i = 0; i < count; i++) {
      const roll = rng.below(100);
      kinds.push(roll < 45 ? 'ENEMY' : roll < 57 ? 'CRATE_ADD' : roll < 65 ? 'CRATE_MUL' : roll < 75 ? 'TRAP_SUB' : roll < 83 ? 'TRAP_HALF' : roll < 90 ? 'ARMOR' : 'EMPTY');
    }
    kinds[0] = 'EMPTY';
    kinds[count - 1] = 'BOSS';
    if (count >= 5 && rng.chance(35)) {
      const a = rng.int(1, count - 2);
      let b = rng.int(1, count - 2);
      if (b === a) b = a === 1 ? 2 : a - 1;
      kinds[a] = 'KEY';
      kinds[b] = 'DOOR';
    }
    const rooms: Room[] = kinds.map((kind, i) => {
      let value = 0;
      if (kind === 'ENEMY') value = rng.int(1, 40);
      else if (kind === 'BOSS') value = rng.int(3, 60);
      else if (kind === 'CRATE_ADD') value = rng.int(1, 30);
      else if (kind === 'CRATE_MUL') value = rng.int(2, 3);
      else if (kind === 'TRAP_SUB') value = rng.int(1, 25);
      else if (kind === 'KEY' || kind === 'DOOR') value = 1;
      return { kind, value, cell: [i % 3, Math.floor(i / 3)] };
    });
    const edges: Edge[] = [];
    const linked = new Set<string>();
    const link = (a: number, b: number): void => {
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (a === b || linked.has(key)) return;
      linked.add(key);
      edges.push(rng.chance(15) ? [a, b, 1] : [a, b]);
    };
    for (let i = 1; i < count; i++) link(rng.below(i), i);
    for (let k = rng.int(0, 3); k > 0; k--) link(rng.below(count), rng.below(count));
    return tower(rooms, edges);
  }

  it('matches exhaustive search through the real rules on 400 small towers', () => {
    const rng = new Rng(4242);
    let winnable = 0;
    let unwinnable = 0;
    let withOneWay = 0;
    let withDoor = 0;
    let withArmor = 0;
    for (let i = 0; i < 400; i++) {
      const level = randomSmallTower(rng);
      expect(validate(level)).toEqual([]);
      const solved = solveTower(level);
      const brute = exhaustiveBest(level);
      expect(solved.best, `tower ${i}: ${JSON.stringify(level)}`).toBe(brute);
      if (solved.best > 0) {
        winnable++;
        expect(replay(towerLogic, level, solved.route).outcome).toEqual({ status: 'won', score: solved.best });
      } else {
        unwinnable++;
        expect(solved.route).toEqual([]);
      }
      if (level.edges.some((edge) => edge.length === 3)) withOneWay++;
      if (level.rooms.some((r) => r.kind === 'DOOR')) withDoor++;
      if (level.rooms.some((r) => r.kind === 'ARMOR')) withArmor++;
    }
    // The sample really covers the cases it claims to.
    expect(winnable).toBeGreaterThan(100);
    expect(unwinnable).toBeGreaterThan(30);
    expect(withOneWay).toBeGreaterThan(100);
    expect(withDoor).toBeGreaterThan(50);
    expect(withArmor).toBeGreaterThan(50);
  });
});

describe('tower generator', () => {
  const dailySeeds: number[] = [];
  for (let day = 0; day < 365; day++) dailySeeds.push(seedFor('tower', addDays('2027-01-16', day)));

  it('ships a sound, gated raid for every day of the first year, with no fallback', () => {
    let worstTries = 0;
    for (const seed of dailySeeds) {
      const made = generateDetailed(seed);
      expect(made.fallback, `seed ${seed} fell back`).toBe(false);
      if (made.tries > worstTries) worstTries = made.tries;
      const level = made.level;
      expect(validate(level)).toEqual([]);
      expect(isShippable(level)).toBe(true);
      expect(level.gen).toBe(GEN_VERSION);
      expect(level.rooms.length).toBeGreaterThanOrEqual(13);
      expect(level.rooms.length).toBeLessThanOrEqual(15);
      expect(level.maxScore).toBeGreaterThanOrEqual(MAX_SCORE_RANGE[0]);
      expect(level.maxScore).toBeLessThanOrEqual(MAX_SCORE_RANGE[1]);

      const solved = solveTower(level);
      expect(solved.best).toBe(level.maxScore);
      expect(replay(towerLogic, level, solved.route).outcome).toEqual({ status: 'won', score: level.maxScore });

      const obvious = obviousPlay(level).outcome;
      expect(obvious.status).toBe('won');
      expect(scorePercent(obvious.score, level.maxScore)).toBeLessThanOrEqual(OBVIOUS_MAX_PCT);

      // Boss is 40 to 60% of the best arrival Power (rounded down).
      const boss = (level.rooms.find((r) => r.kind === 'BOSS') as Room).value;
      const arrival = level.maxScore - boss;
      expect(boss * 100).toBeGreaterThanOrEqual(arrival * 40 - 100);
      expect(boss * 100).toBeLessThanOrEqual(arrival * 60);
    }
    expect(worstTries).toBeLessThanOrEqual(60);
  });

  it('has the profile the ruleset describes', () => {
    for (const seed of dailySeeds.slice(0, 120)) {
      const level = generateTower(seed);
      const count = (kind: RoomKind): number => level.rooms.filter((r) => r.kind === kind).length;
      expect(count('BOSS')).toBe(1);
      expect(count('TRAP_SUB')).toBe(1);
      expect(count('TRAP_HALF')).toBe(1);
      expect(count('CRATE_MUL')).toBe(1);
      expect(count('CRATE_ADD')).toBeGreaterThanOrEqual(1);
      expect(count('CRATE_ADD')).toBeLessThanOrEqual(2);
      expect(count('ENEMY')).toBeGreaterThanOrEqual(4);
      expect(count('KEY')).toBe(count('DOOR'));
      expect(level.rooms[level.start]?.cell[1]).toBe(0); // entry on the bottom tier
      expect(level.edges.every((edge) => edge.length === 2)).toBe(true); // v0.1 emits two-way links only
      expect(frontier(level, 1 << level.start, level.start).length).toBeGreaterThanOrEqual(2);
    }
  });

  // GENERATOR OUTPUT IS A CONTRACT. If this fails you changed what an existing
  // seed produces. If that was on purpose: bump GEN_VERSION, empty GOLDEN, run
  // the test once to print the new value, paste it in, and re-bake the dailies.
  const GOLDEN: string = 'a0b6c5929b29e826ac6d6ca0d4f361e4f8322a388f18503b989e2514a1aac249';

  it('produces exactly the recorded raids for the first 30 dailies (golden)', () => {
    const hash = createHash('sha256');
    for (const seed of dailySeeds.slice(0, 30)) hash.update(JSON.stringify(generateTower(seed)));
    const digest = hash.digest('hex');
    if (GOLDEN === '') {
      console.log(`tower GOLDEN (gen ${GEN_VERSION}) = '${digest}'`);
      expect.fail('GOLDEN is empty: paste the printed value into tower.test.ts');
    }
    expect(digest).toBe(GOLDEN);
  });
});
