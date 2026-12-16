/**
 * The contract of src/kit/mechanic.ts as an executable check.
 *
 * Every mechanic gets this battery for free: add its logic to
 * src/mechanics/logics.ts and src/mechanics/conformance.test.ts runs it.
 * It returns a list of problems in plain words instead of throwing, so the
 * same function can back a test, a CI step or a bake tool.
 */
import type { MechanicLogic } from './mechanic';
import { replay, scorePercent } from './mechanic';
import { Rng } from './rng';

export interface ConformanceOptions {
  /** Seeds to generate and check. */
  seeds: readonly number[];
  /** Random playouts per seed (default 20). */
  playouts?: number;
  /** A run longer than this many actions counts as never ending (default 500). */
  maxSteps?: number;
}

export interface ConformanceReport {
  problems: string[];
  /** Number of individual assertions that were evaluated. */
  checks: number;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as object)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

export function checkMechanic<L, S, A>(logic: MechanicLogic<L, S, A>, options: ConformanceOptions): ConformanceReport {
  const problems: string[] = [];
  let checks = 0;
  const playouts = options.playouts ?? 20;
  const maxSteps = options.maxSteps ?? 500;
  const expect = (ok: boolean, message: string): void => {
    checks++;
    if (!ok && problems.length < 50) problems.push(`${logic.id}: ${message}`);
  };

  expect(/^[a-z][a-z0-9-]{1,23}$/.test(logic.id), `id "${logic.id}" must be a short lowercase URL slug`);
  expect(Number.isInteger(logic.genVersion) && logic.genVersion >= 1, 'genVersion must be a whole number from 1');

  for (const seed of options.seeds) {
    const tag = `seed ${seed}`;
    const level = logic.generate(seed);
    const json = JSON.stringify(level);

    // Deterministic and JSON-safe, so a level can be baked to a file.
    expect(JSON.stringify(logic.generate(seed)) === json, `${tag}: generate is not deterministic`);
    const reloaded = JSON.parse(json) as L;
    expect(JSON.stringify(reloaded) === json, `${tag}: level does not survive a JSON round trip`);
    const structural = logic.validate(reloaded);
    expect(structural.length === 0, `${tag}: validate reports ${structural.join('; ')}`);

    // The stored best score is what the solver finds, and the route really reaches it.
    const solution = logic.solve(reloaded);
    const best = logic.best(reloaded);
    expect(best > 0, `${tag}: best score must be positive, got ${best}`);
    expect(solution.best === best, `${tag}: solve finds ${solution.best} but the level stores ${best}`);
    const proof = replay(logic, reloaded, solution.route);
    expect(proof.outcome.status === 'won', `${tag}: the solver's route ends ${proof.outcome.status}`);
    expect(proof.outcome.score === solution.best, `${tag}: the solver's route scores ${proof.outcome.score}, not ${solution.best}`);

    // A fresh run is in play and offers something to do.
    deepFreeze(reloaded);
    const first = logic.start(reloaded);
    expect(logic.outcome(reloaded, first).status === 'playing', `${tag}: a run does not start in play`);
    expect(logic.actions(reloaded, first).length > 0, `${tag}: no legal action at the start`);

    // Random play: apply never mutates, every run ends, nobody beats an exact optimum.
    const rng = new Rng(seed ^ 0x5eed);
    for (let p = 0; p < playouts; p++) {
      let state = deepFreeze(logic.start(reloaded));
      let steps = 0;
      let failed = false;
      while (logic.outcome(reloaded, state).status === 'playing' && steps < maxSteps) {
        const legal = logic.actions(reloaded, state);
        if (legal.length === 0) {
          expect(false, `${tag}: still playing but no legal action after ${steps} steps`);
          failed = true;
          break;
        }
        try {
          state = deepFreeze(logic.apply(reloaded, state, rng.pick(legal)));
        } catch (error) {
          expect(false, `${tag}: apply threw on a legal action (${String(error)})`);
          failed = true;
          break;
        }
        steps++;
      }
      if (failed) break;
      const end = logic.outcome(reloaded, state);
      expect(end.status !== 'playing', `${tag}: a random run did not end within ${maxSteps} actions`);
      expect(logic.actions(reloaded, state).length === 0 || end.status === 'playing', `${tag}: actions offered after the run ended`);
      expect(end.status === 'won' ? end.score > 0 : end.score === 0, `${tag}: score ${end.score} does not fit status ${end.status}`);
      if (solution.exact) {
        expect(end.score <= best, `${tag}: a random run scored ${end.score}, above the "exact" best ${best}`);
      }
      const percent = scorePercent(end.score, best);
      expect(percent >= 0 && percent <= 100, `${tag}: share percentage ${percent} is out of range`);
    }
  }
  return { problems, checks };
}
