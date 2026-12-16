/**
 * The arithmetic of the whole arcade.
 *
 * Every mechanic resolves "the Marine meets a thing" through `enter`, so a
 * number means the same in the tower, on the gate road and in whatever comes
 * next: beat an alien by being strictly stronger and absorb it, a tie is a
 * loss, a trap that leaves 0 or less kills. The rulings live in docs/RULES.md.
 *
 * Integers only. No floats survive a call: division floors.
 */

/** Power the Marine starts every run with. */
export const START_POWER = 10;

/** An arithmetic operator shown on a gate, a crate or a trap. */
export type Op =
  | { t: 'add'; n: number }
  | { t: 'sub'; n: number }
  | { t: 'mul'; n: number }
  | { t: 'div'; n: number };

/** Something the Marine can walk into. */
export type Thing =
  | { kind: 'empty' }
  | { kind: 'enemy'; value: number }
  | { kind: 'boss'; value: number }
  | { kind: 'op'; op: Op }
  | { kind: 'armor' };

/** The Marine's numbers. */
export interface Body {
  power: number;
  armor: number;
  alive: boolean;
}

export const EMPTY: Thing = { kind: 'empty' };

export function freshBody(): Body {
  return { power: START_POWER, armor: 0, alive: true };
}

/** Result of an operator with no armor involved. Division rounds down. */
export function applyOp(power: number, op: Op): number {
  switch (op.t) {
    case 'add':
      return power + op.n;
    case 'sub':
      return power - op.n;
    case 'mul':
      return power * op.n;
    case 'div':
      return Math.floor(power / op.n);
  }
}

/** Subtracting and dividing operators are traps; adding and multiplying ones are pickups. */
export function isTrap(op: Op): boolean {
  return op.t === 'sub' || op.t === 'div';
}

/**
 * What entering a thing does to the Marine. Pure: returns a new Body.
 *
 * - enemy or boss: Power must be strictly greater, then Power += value.
 * - pickup (+X, ×M): applied as written.
 * - trap (−X, ÷D): one armor charge, if held, is spent to soften it. A −X trap
 *   then takes floor(X / 2); a dividing trap does nothing. A trap that would
 *   leave Power at 0 or below kills.
 * - armor: +1 charge.
 */
export function enter(body: Body, thing: Thing): Body {
  if (!body.alive) return body;
  switch (thing.kind) {
    case 'empty':
      return body;
    case 'armor':
      return { power: body.power, armor: body.armor + 1, alive: true };
    case 'enemy':
    case 'boss':
      return body.power > thing.value
        ? { power: body.power + thing.value, armor: body.armor, alive: true }
        : { power: body.power, armor: body.armor, alive: false };
    case 'op': {
      const op = thing.op;
      if (!isTrap(op)) return { power: applyOp(body.power, op), armor: body.armor, alive: true };
      let power: number;
      let armor = body.armor;
      if (armor > 0) {
        armor -= 1;
        power = op.t === 'sub' ? body.power - Math.floor(op.n / 2) : body.power;
      } else {
        power = applyOp(body.power, op);
      }
      return power > 0 ? { power, armor, alive: true } : { power: 0, armor, alive: false };
    }
  }
}

/** Would entering this thing kill the Marine right now? */
export function isFatal(body: Body, thing: Thing): boolean {
  return !enter(body, thing).alive;
}

/** Short on-screen label: "23", "+15", "−20", "×2", "÷2". */
export function thingLabel(thing: Thing): string {
  switch (thing.kind) {
    case 'empty':
      return '';
    case 'armor':
      return 'ARMOR';
    case 'enemy':
    case 'boss':
      return String(thing.value);
    case 'op':
      return opLabel(thing.op);
  }
}

export function opLabel(op: Op): string {
  switch (op.t) {
    case 'add':
      return `+${op.n}`;
    case 'sub':
      return `−${op.n}`;
    case 'mul':
      return `×${op.n}`;
    case 'div':
      return `÷${op.n}`;
  }
}

/** True when the value is a whole number that is safe to do integer math on. */
export function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 4_294_967_295;
}
