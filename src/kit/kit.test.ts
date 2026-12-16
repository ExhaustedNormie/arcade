import { describe, expect, it } from 'vitest';
import { LAUNCH_DATE, addDays, clock, dailyNumber, dateFromUnix, dayIndex, isDate, secondsUntilNext, seedFor, shareText } from './daily';
import { replay, scorePercent } from './mechanic';
import { START_POWER, applyOp, enter, freshBody, isFatal, opLabel, thingLabel, type Body } from './numbers';
import { Rng, hashSeed } from './rng';
import { parseRoute, pathFor, type SiteContent } from './route';
import { emptySave, liveStreak, parseSave, rankedResult, recordRun } from './streak';

describe('rng', () => {
  it('gives the same stream for the same seed', () => {
    const a = new Rng(20270116);
    const b = new Rng(20270116);
    for (let i = 0; i < 1000; i++) expect(a.u32()).toBe(b.u32());
  });

  it('is pinned: these values must never change, they are what makes a seed a level', () => {
    const rng = new Rng(1);
    expect([rng.u32(), rng.u32(), rng.u32()]).toEqual([2693262067, 11749833, 2265367787]);
    expect(hashSeed('tower:2027-01-16')).toBe(hashSeed('tower:2027-01-16'));
    expect(hashSeed('tower:2027-01-16')).not.toBe(hashSeed('gates:2027-01-16'));
  });

  it('stays inside its bounds', () => {
    const rng = new Rng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i++) {
      const v = rng.int(3, 9);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(9);
      seen.add(v);
    }
    expect(seen.size).toBe(7);
    expect(rng.shuffle([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('numbers: the rulings every mechanic shares', () => {
  const at = (power: number, armor = 0): Body => ({ power, armor, alive: true });

  it('starts at Power 10', () => {
    expect(START_POWER).toBe(10);
    expect(freshBody()).toEqual({ power: 10, armor: 0, alive: true });
  });

  it('beats an alien only when strictly stronger, then absorbs it', () => {
    expect(enter(at(10), { kind: 'enemy', value: 9 })).toEqual(at(19));
    expect(enter(at(10), { kind: 'enemy', value: 10 }).alive).toBe(false); // a tie is a loss
    expect(enter(at(10), { kind: 'enemy', value: 11 }).alive).toBe(false);
  });

  it('counts boss biomass in the final Power', () => {
    expect(enter(at(100), { kind: 'boss', value: 76 })).toEqual(at(176));
    expect(enter(at(76), { kind: 'boss', value: 76 }).alive).toBe(false);
  });

  it('applies pickups as written and floors division', () => {
    expect(applyOp(15, { t: 'add', n: 29 })).toBe(44);
    expect(applyOp(15, { t: 'mul', n: 2 })).toBe(30);
    expect(applyOp(15, { t: 'div', n: 2 })).toBe(7);
    expect(applyOp(15, { t: 'sub', n: 4 })).toBe(11);
  });

  it('lets traps kill when they leave 0 or less', () => {
    expect(enter(at(1), { kind: 'op', op: { t: 'div', n: 2 } }).alive).toBe(false);
    expect(enter(at(20), { kind: 'op', op: { t: 'sub', n: 20 } }).alive).toBe(false);
    expect(enter(at(20), { kind: 'op', op: { t: 'sub', n: 19 } })).toEqual(at(1));
    expect(isFatal(at(20), { kind: 'op', op: { t: 'sub', n: 25 } })).toBe(true);
  });

  it('spends one armor charge on the next trap of either type', () => {
    expect(enter(at(50, 1), { kind: 'op', op: { t: 'sub', n: 39 } })).toEqual(at(31, 0)); // takes floor(39 / 2)
    expect(enter(at(50, 2), { kind: 'op', op: { t: 'div', n: 2 } })).toEqual(at(50, 1)); // halving does nothing
    expect(enter(at(50, 1), { kind: 'op', op: { t: 'add', n: 5 } })).toEqual(at(55, 1)); // pickups do not spend armor
    expect(enter(at(50, 1), { kind: 'enemy', value: 10 })).toEqual(at(60, 1));
    expect(enter(at(50), { kind: 'armor' })).toEqual(at(50, 1));
  });

  it('labels things the way the screen shows them', () => {
    expect(opLabel({ t: 'add', n: 15 })).toBe('+15');
    expect(opLabel({ t: 'sub', n: 20 })).toBe('−20');
    expect(opLabel({ t: 'mul', n: 2 })).toBe('×2');
    expect(opLabel({ t: 'div', n: 2 })).toBe('÷2');
    expect(thingLabel({ kind: 'enemy', value: 23 })).toBe('23');
  });

  it('scores floor(score * 100 / best), 0 for a loss, never above 100', () => {
    expect(scorePercent(211, 228)).toBe(92);
    expect(scorePercent(228, 228)).toBe(100);
    expect(scorePercent(0, 228)).toBe(0);
    expect(scorePercent(500, 228)).toBe(100);
    expect(scorePercent(10, 0)).toBe(0);
  });
});

describe('daily', () => {
  it('converts Unix time to a UTC date without a clock', () => {
    expect(dateFromUnix(0)).toBe('1970-01-01');
    expect(dateFromUnix(1800057600)).toBe('2027-01-16'); // 2027-01-16T00:00:00Z
    expect(dateFromUnix(1800057599)).toBe('2027-01-15');
    expect(dateFromUnix(1800143999)).toBe('2027-01-16');
  });

  it('agrees with the platform calendar on 4,000 scattered days', () => {
    const rng = new Rng(99);
    for (let i = 0; i < 4000; i++) {
      const unix = rng.below(1000000) * 4000 + rng.below(4000);
      expect(dateFromUnix(unix)).toBe(new Date(unix * 1000).toISOString().slice(0, 10));
    }
  });

  it('numbers the dailies from launch day', () => {
    expect(LAUNCH_DATE).toBe('2027-01-16');
    expect(dailyNumber('2027-01-16')).toBe(1);
    expect(dailyNumber('2027-01-17')).toBe(2);
    expect(dailyNumber('2027-02-15')).toBe(31);
    expect(dailyNumber('2026-12-16')).toBe(-30);
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(dayIndex('1970-01-02')).toBe(1);
  });

  it('accepts only real dates', () => {
    expect(isDate('2027-01-16')).toBe(true);
    expect(isDate('2027-02-30')).toBe(false);
    expect(isDate('2027-1-16')).toBe(false);
    expect(isDate('tomorrow')).toBe(false);
  });

  it('counts down to 00:00 UTC', () => {
    expect(secondsUntilNext(1800057600)).toBe(86400);
    expect(secondsUntilNext(1800057600 + 86399)).toBe(1);
    expect(clock(25389)).toBe('07:03:09');
  });

  it('gives each mechanic its own seed for a day', () => {
    expect(seedFor('tower', '2027-01-16')).not.toBe(seedFor('gates', '2027-01-16'));
    expect(seedFor('tower', '2027-01-16')).not.toBe(seedFor('tower', '2027-01-17'));
    expect(Number.isInteger(seedFor('tower', '2027-01-16'))).toBe(true);
  });

  it('writes the share text with the address on its own last line', () => {
    const text = shareText({ title: 'Tower Raid', label: '#1', percent: 94, won: true, exact: true, path: 'tower' });
    expect(text.split('\n')).toEqual(['Exhausted Normie · Tower Raid #1', '94% Optimal Power \u{1F480}', 'exhaustednormie.com/tower']);
    const lost = shareText({ title: 'Gate Run', label: 'Short #7', percent: 0, won: false, exact: true, path: '7' });
    expect(lost.split('\n')[1]).toContain('KIA');
    expect(lost.split('\n')[2]).toBe('exhaustednormie.com/7');
  });
});

describe('streak and save', () => {
  it('ranks only the first run of a daily', () => {
    const first = recordRun(emptySave(), '2027-01-16', 'tower', 94);
    expect(first.ranked).toBe(true);
    const retry = recordRun(first.save, '2027-01-16', 'tower', 100);
    expect(retry.ranked).toBe(false);
    expect(rankedResult(retry.save, '2027-01-16', 'tower')).toBe(94);
  });

  it('keeps one streak across mechanics and counts a day once', () => {
    let save = recordRun(emptySave(), '2027-01-16', 'tower', 94).save;
    save = recordRun(save, '2027-01-16', 'gates', 80).save;
    expect(save.streak).toBe(1);
    save = recordRun(save, '2027-01-17', 'gates', 0).save; // a lost run still counts as showing up
    expect(save.streak).toBe(2);
    save = recordRun(save, '2027-01-19', 'tower', 70).save; // missed the 18th
    expect(save.streak).toBe(1);
    expect(save.bestStreak).toBe(2);
  });

  it('shows the streak as alive today and the day after, then as 0', () => {
    const save = recordRun(emptySave(), '2027-01-16', 'tower', 94).save;
    expect(liveStreak(save, '2027-01-16')).toBe(1);
    expect(liveStreak(save, '2027-01-17')).toBe(1);
    expect(liveStreak(save, '2027-01-18')).toBe(0);
  });

  it('treats a missing or corrupt save as a fresh start', () => {
    expect(parseSave(null)).toEqual(emptySave());
    expect(parseSave('not json')).toEqual(emptySave());
    expect(parseSave('{"v":2}')).toEqual(emptySave());
    expect(parseSave('{"v":1,"days":{"bad":{"tower":50},"2027-01-16":{"tower":250,"gates":80}},"streak":-4}')).toEqual({
      ...emptySave(),
      days: { '2027-01-16': { gates: 80 } },
    });
    const save = recordRun(emptySave(), '2027-01-16', 'tower', 94).save;
    expect(parseSave(JSON.stringify(save))).toEqual(save);
  });

  it('forgets days older than two months so the save stays small', () => {
    let save = emptySave();
    for (let i = 0; i < 100; i++) save = recordRun(save, addDays('2027-01-16', i), 'tower', 50).save;
    expect(Object.keys(save.days).length).toBe(60);
    expect(save.streak).toBe(100);
  });
});

describe('routes and deep links', () => {
  const content: SiteContent = {
    home: 'tower',
    shorts: [
      { n: 1, mechanic: 'tower', date: '2027-01-16' },
      { n: 2, mechanic: 'gates', seed: 48213 },
    ],
  };
  const ids = ['tower', 'gates'];

  it('opens the home mechanic at the bare domain', () => {
    expect(parseRoute('/', '', content, ids)).toEqual({ mechanic: 'tower', unknownPath: false });
    expect(parseRoute('/index.html', '', content, ids).mechanic).toBe('tower');
  });

  it('opens a mechanic by its slug, with or without a slash or .html', () => {
    expect(parseRoute('/gates', '', content, ids).mechanic).toBe('gates');
    expect(parseRoute('/gates/', '', content, ids).mechanic).toBe('gates');
    expect(parseRoute('/Gates.html', '', content, ids).mechanic).toBe('gates');
  });

  it('opens the exact level of a Short by its number', () => {
    expect(parseRoute('/1', '', content, ids)).toEqual({ mechanic: 'tower', short: 1, date: '2027-01-16', unknownPath: false });
    expect(parseRoute('/2', '?s=5', content, ids)).toEqual({ mechanic: 'gates', short: 2, seed: 48213, unknownPath: false });
  });

  it('falls back to home for an unknown path and says so', () => {
    expect(parseRoute('/99', '', content, ids)).toEqual({ mechanic: 'tower', unknownPath: true });
    expect(parseRoute('/nonsense', '', content, ids).unknownPath).toBe(true);
  });

  it('reads a day, a seed and a member code from the query', () => {
    expect(parseRoute('/tower', '?d=2027-01-20', content, ids).date).toBe('2027-01-20');
    expect(parseRoute('/tower', '?d=2027-13-40', content, ids).date).toBeUndefined();
    expect(parseRoute('/gates', '?s=48213', content, ids).seed).toBe(48213);
    expect(parseRoute('/gates', '?s=abc', content, ids).seed).toBeUndefined();
    expect(parseRoute('/1', '?code=acid+marine%20hive', content, ids).code).toBe('acid marine hive');
  });

  it('builds the path that reopens the same level', () => {
    expect(pathFor(parseRoute('/2', '', content, ids))).toBe('2');
    expect(pathFor(parseRoute('/tower', '', content, ids))).toBe('tower');
    expect(pathFor(parseRoute('/tower', '?d=2027-01-20', content, ids))).toBe('tower?d=2027-01-20');
    expect(pathFor(parseRoute('/gates', '?s=7', content, ids))).toBe('gates?s=7');
  });
});

describe('replay', () => {
  it('stops applying actions once a run is over', () => {
    const counter = {
      id: 'count',
      title: 'Count',
      genVersion: 1,
      generate: () => 3,
      validate: () => [],
      best: () => 3,
      solve: () => ({ best: 3, exact: true, route: [1, 1, 1] }),
      start: () => 0,
      actions: (level: number, state: number) => (state < level ? [1] : []),
      apply: (_level: number, state: number, action: number) => state + action,
      outcome: (level: number, state: number) => ({ status: state >= level ? ('won' as const) : ('playing' as const), score: state >= level ? state : 0 }),
    };
    expect(replay(counter, 3, [1, 1, 1, 1, 1]).outcome).toEqual({ status: 'won', score: 3 });
  });
});
