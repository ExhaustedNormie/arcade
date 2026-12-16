import { describe, expect, it } from 'vitest';
import { checkMechanic } from '../kit/conformance';
import { addDays, seedFor } from '../kit/daily';
import { logics, mechanicIds } from './logics';
import { registeredIds, registry } from './registry';

/**
 * Every mechanic in logics.ts gets the whole plugin contract checked here.
 * A new mechanic needs no new test file to get this coverage.
 */
describe('mechanic plugin contract', () => {
  it('lists each mechanic once, and the same ones in logics.ts and registry.ts', () => {
    expect(new Set(mechanicIds).size).toBe(mechanicIds.length);
    expect([...registeredIds].sort()).toEqual([...mechanicIds].sort());
    for (const logic of logics) expect(registry[logic.id]?.title).toBe(logic.title);
  });

  for (const logic of logics) {
    it(`${logic.id}: deterministic, JSON-safe, solvable, pure and bounded over 90 dailies and 40 odd seeds`, () => {
      const seeds: number[] = [];
      for (let day = 0; day < 90; day++) seeds.push(seedFor(logic.id, addDays('2027-01-16', day)));
      for (let i = 0; i < 40; i++) seeds.push(Math.imul(i, 2654435761) >>> 0);
      const report = checkMechanic(logic, { seeds, playouts: 25 });
      expect(report.problems).toEqual([]);
      expect(report.checks).toBeGreaterThan(1000);
      console.log(`${logic.id}: ${report.checks} contract checks`);
    });
  }
});
