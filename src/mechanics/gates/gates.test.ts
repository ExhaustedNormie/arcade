import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { addDays, seedFor } from '../../kit/daily';
import { replay, scorePercent } from '../../kit/mechanic';
import type { Thing } from '../../kit/numbers';
import { Rng } from '../../kit/rng';
import { GEN_VERSION, LABEL_READER_MAX_PCT, MAX_SCORE_RANGE, generateDetailed, generateGates, isShippable } from './generator';
import { gatesLogic } from './logic';
import { advance, exhaustiveBest, labelPlay, legalLanes, solveGates, start, validate, type GatesLevel } from './rules';

const add = (n: number): Thing => ({ kind: 'op', op: { t: 'add', n } });
const sub = (n: number): Thing => ({ kind: 'op', op: { t: 'sub', n } });
const mul = (n: number): Thing => ({ kind: 'op', op: { t: 'mul', n } });
const div = (n: number): Thing => ({ kind: 'op', op: { t: 'div', n } });
const alien = (value: number): Thing => ({ kind: 'enemy', value });
const none: Thing = { kind: 'empty' };

function road(rows: Thing[][], boss: number, maxScore = 0): GatesLevel {
  return { mechanic: 'gates', gen: 0, seed: 0, lanes: 3, rows, boss, maxScore };
}

describe('gate run rules (draft v0.1)', () => {
  const level = road(
    [
      [add(5), mul(2), alien(30)],
      [sub(4), none, add(50)],
      [div(2), alien(8), alien(100)],
    ],
    20,
  );

  it('starts in the middle lane with Power 10 and can reach the neighbors', () => {
    const state = start(level);
    expect(state).toEqual({ row: 0, lane: 1, power: 10, status: 'playing', picks: [] });
    expect(legalLanes(level, state)).toEqual([0, 1, 2]);
  });

  it('shifts at most one lane per row', () => {
    const left = advance(level, start(level), 0); // +5 -> 15
    expect(left.power).toBe(15);
    expect(legalLanes(level, left)).toEqual([0, 1]);
    expect(() => advance(level, left, 2)).toThrow();
  });

  it('resolves cells with the shared arithmetic', () => {
    let state = advance(level, start(level), 1); // ×2 -> 20
    expect(state.power).toBe(20);
    state = advance(level, state, 2); // +50 -> 70
    expect(state.power).toBe(70);
    state = advance(level, state, 1); // alien 8 -> 78
    expect(state.power).toBe(78);
    expect(state.status).toBe('playing'); // the boss is still ahead
    state = advance(level, state, 1); // boss 20 -> 98
    expect(state).toEqual({ row: 4, lane: 1, power: 98, status: 'won', picks: [1, 2, 1, 1] });
  });

  it('kills on a stronger pack, and a tie is a loss', () => {
    expect(advance(level, start(level), 2).status).toBe('lost'); // 30 against 10
    const tie = road([[alien(10), alien(10), alien(10)]], 1);
    expect(advance(tie, start(tie), 1).status).toBe('lost');
  });

  it('finds the exact best route, including one that greed would miss', () => {
    // The ×2 on the right looks best, but from there the +90 is two lanes away.
    const trap = road(
      [
        [none, none, mul(2)],
        [add(90), none, none],
      ],
      5,
    );
    const solved = solveGates(trap);
    expect(solved.best).toBe(105); // skip the ×2, take +90, then boss 5
    expect(solved.route).toEqual([0, 0, 0]);
    expect(replay(gatesLogic, trap, solved.route).outcome).toEqual({ status: 'won', score: 105 });
    const reader = labelPlay(trap).outcome; // takes the ×2 and ends on 25
    expect(reader).toEqual({ status: 'won', score: 25 });
  });

  it('reports an unwinnable road as best 0', () => {
    const wall = road([[alien(99), alien(99), alien(99)]], 5);
    expect(solveGates(wall)).toEqual({ best: 0, exact: true, route: [] });
    expect(exhaustiveBest(wall)).toBe(0);
  });

  it('rejects things the draft rules do not allow on the road', () => {
    expect(validate(level)).toEqual([]);
    expect(validate(road([[{ kind: 'armor' }, none, none]], 5)).join(' ')).toContain('cannot stand on the road');
    expect(validate(road([[none, none]], 5)).join(' ')).toContain('one cell per lane');
    expect(validate(road([[mul(1), none, none]], 5)).join(' ')).toContain('not allowed');
  });
});

describe('gate run solver', () => {
  it('matches brute force over every lane path on 400 random roads', () => {
    const rng = new Rng(777);
    let unwinnable = 0;
    for (let i = 0; i < 400; i++) {
      const rows: Thing[][] = [];
      for (let r = rng.int(1, 7); r > 0; r--) {
        const row: Thing[] = [];
        for (let l = 0; l < 3; l++) {
          const roll = rng.below(100);
          row.push(
            roll < 30 ? alien(rng.int(1, 60)) : roll < 50 ? add(rng.int(1, 40)) : roll < 62 ? mul(rng.int(2, 3)) : roll < 77 ? sub(rng.int(1, 30)) : roll < 87 ? div(rng.int(2, 4)) : none,
          );
        }
        rows.push(row);
      }
      const level = road(rows, rng.int(1, 80));
      expect(validate(level)).toEqual([]);
      const solved = solveGates(level);
      expect(solved.best, `road ${i}: ${JSON.stringify(level)}`).toBe(exhaustiveBest(level));
      if (solved.best > 0) expect(replay(gatesLogic, level, solved.route).outcome).toEqual({ status: 'won', score: solved.best });
      else unwinnable++;
    }
    expect(unwinnable).toBeGreaterThan(20);
    expect(unwinnable).toBeLessThan(380);
  });
});

describe('gate run generator', () => {
  const dailySeeds: number[] = [];
  for (let day = 0; day < 365; day++) dailySeeds.push(seedFor('gates', addDays('2027-01-16', day)));

  it('ships a sound, gated road for every day of the first year, with no fallback', () => {
    for (const seed of dailySeeds) {
      const made = generateDetailed(seed);
      expect(made.fallback, `seed ${seed} fell back`).toBe(false);
      const level = made.level;
      expect(validate(level)).toEqual([]);
      expect(isShippable(level)).toBe(true);
      expect(level.rows.length).toBeGreaterThanOrEqual(6);
      expect(level.rows.length).toBeLessThanOrEqual(8);
      expect(level.maxScore).toBeGreaterThanOrEqual(MAX_SCORE_RANGE[0]);
      expect(level.maxScore).toBeLessThanOrEqual(MAX_SCORE_RANGE[1]);
      expect(solveGates(level).best).toBe(level.maxScore);
      expect(exhaustiveBest(level)).toBe(level.maxScore);
      const reader = labelPlay(level).outcome;
      expect(reader.status).toBe('won');
      expect(scorePercent(reader.score, level.maxScore)).toBeLessThanOrEqual(LABEL_READER_MAX_PCT);
    }
  });

  // GENERATOR OUTPUT IS A CONTRACT. See the note in tower.test.ts.
  const GOLDEN: string = '67149101ae662ef557db5d7e20c74b3abdbc1b2c35565ae563f53b968ae0b14f';

  it('produces exactly the recorded roads for the first 30 dailies (golden)', () => {
    const hash = createHash('sha256');
    for (const seed of dailySeeds.slice(0, 30)) hash.update(JSON.stringify(generateGates(seed)));
    const digest = hash.digest('hex');
    if (GOLDEN === '') {
      console.log(`gates GOLDEN (gen ${GEN_VERSION}) = '${digest}'`);
      expect.fail('GOLDEN is empty: paste the printed value into gates.test.ts');
    }
    expect(digest).toBe(GOLDEN);
  });
});
