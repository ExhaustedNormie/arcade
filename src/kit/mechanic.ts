/**
 * The mechanic plugin contract, headless half.
 *
 * A mechanic is a folder under src/mechanics/<id>/ with two halves:
 *
 *   logic  - this interface. Pure functions over plain JSON-safe data. No DOM,
 *            no clock, no Math.random. It is what the tests, the daily baker
 *            and the solver use, and it compiles without the DOM library.
 *   view   - src/shell/view.ts. Draws a state and turns touches into actions.
 *            The view never computes a rule; it asks the logic.
 *
 * L = level (what generate makes; JSON-safe so it can be baked to a file)
 * S = state (one run in progress; treated as immutable)
 * A = action (one player decision; JSON-safe so a run can be replayed)
 */

export type Status = 'playing' | 'won' | 'lost';

/** How a run stands. `score` is the final Power of a won run, otherwise 0. */
export interface Outcome {
  status: Status;
  score: number;
}

/**
 * The best known result for a level and the actions that reach it.
 * `exact` is true when `best` is the proven optimum (shown as "% Optimal")
 * and false when it is only the best a search or a designer found (shown as
 * "% of par"). Physics-driven mechanics will be the second kind.
 */
export interface Solution<A> {
  best: number;
  exact: boolean;
  route: A[];
}

export interface MechanicLogic<L, S, A> {
  /** URL slug and save key: "tower" is played at exhaustednormie.com/tower. */
  readonly id: string;
  /** Name shown in the share text, e.g. "Tower Raid". */
  readonly title: string;
  /** Bump when generate() would give a different level for an existing seed. */
  readonly genVersion: number;

  /** Deterministic: the same seed always returns a deep-equal level. */
  generate(seed: number): L;
  /** Structural problems of a level loaded from JSON. Empty when it is sound. */
  validate(level: unknown): string[];
  /** The stored best score of a level (MaxScore, or par when not exact). */
  best(level: L): number;
  /** Recomputes the best score and a route that reaches it. */
  solve(level: L): Solution<A>;

  /** The state a run starts in. */
  start(level: L): S;
  /**
   * Every legal action right now, or a representative finite sample when the
   * action space is continuous. Empty once the run is over.
   */
  actions(level: L, state: S): A[];
  /** Applies one action and returns the next state. Must not mutate `state`. */
  apply(level: L, state: S, action: A): S;
  /** Whether the run is still going, and the score if it is won. */
  outcome(level: L, state: S): Outcome;

  // Optional, for the daily tool and for tuning. Never used by the game loop.
  /** What an unplanning player ends with. The generator's quality gate is built on it. */
  baseline?(level: L): Outcome;
  /** A terminal dump of the level. */
  describe?(level: L): string;
  /** A route in words, e.g. "6 > ×2 > 23 > BOSS 76". */
  routeText?(level: L, route: readonly A[]): string;
}

/** Replays a list of actions from the start. This is also how a claimed solution is verified. */
export function replay<L, S, A>(logic: MechanicLogic<L, S, A>, level: L, route: readonly A[]): { state: S; outcome: Outcome } {
  let state = logic.start(level);
  for (const action of route) {
    if (logic.outcome(level, state).status !== 'playing') break;
    state = logic.apply(level, state, action);
  }
  return { state, outcome: logic.outcome(level, state) };
}

/** The share percentage: floor(score * 100 / best) in integer math, clamped to 0..100. A lost run scores 0. */
export function scorePercent(score: number, best: number): number {
  if (best <= 0 || score <= 0) return 0;
  const percent = Math.floor((score * 100) / best);
  return percent > 100 ? 100 : percent;
}
