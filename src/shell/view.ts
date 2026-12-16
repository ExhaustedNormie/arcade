/**
 * The mechanic plugin contract, presentation half.
 *
 * A view draws a state and turns touches into actions. It may animate, wait
 * and decide WHEN an action happens (the runner dispatches a lane when the
 * squad crosses a row), but it never decides WHAT an action does: every rule
 * goes through ctx.dispatch, which calls the mechanic's logic.
 *
 * A view draws with the plain Canvas 2D context it is handed. If one mechanic
 * ever needs real 3D, that mechanic's chunk can bring its own renderer and
 * canvas; nothing in the shell or in the other mechanics pays for it.
 */
import type { MechanicLogic } from '../kit/mechanic';
import type { Fx } from './fx';

export interface ViewContext<L, S, A> {
  readonly level: L;
  readonly logic: MechanicLogic<L, S, A>;
  /** Design-space width. Always 720. */
  readonly width: number;
  /** Design-space height: 1280 on a 9:16 screen, up to 1600 on taller phones. */
  readonly height: number;
  /** The current state of the run. */
  state(): S;
  /** Applies one action through the logic. Ignored once the run is over. */
  dispatch(action: A): void;
  /** Shared juice: floating numbers, shake, hit-stop, bursts. */
  readonly fx: Fx;
}

export interface MechanicView<S, A> {
  /** A quick touch, in design coordinates. */
  tap?(x: number, y: number): void;
  /** Every pointer movement while a finger is down. */
  drag?(x: number, y: number, phase: 'down' | 'move' | 'up'): void;
  /** Advances animations. Real-time mechanics dispatch from here. */
  update?(dt: number): void;
  draw(g: CanvasRenderingContext2D, time: number): void;
  /** Called after each applied action, for floating numbers, shake and sound. */
  applied?(before: S, after: S, action: A): void;
}

export interface Mechanic<L, S, A> {
  logic: MechanicLogic<L, S, A>;
  createView(ctx: ViewContext<L, S, A>): MechanicView<S, A>;
  /** One line that teaches the mechanic, shown until the first action. */
  hint: string;
  /** Baked dailies by date. The shell prefers these over the generator. */
  baked: Record<string, L>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyMechanic = Mechanic<any, any, any>;
