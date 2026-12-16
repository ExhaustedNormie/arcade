/**
 * Deterministic integer random numbers.
 *
 * The same seed gives the same stream in every browser and on every device,
 * which is what makes a daily level "the same raid for everyone". Game logic
 * must take its randomness from here and never from Math.random.
 */
export class Rng {
  private s: number;

  constructor(seed: number) {
    this.s = seed >>> 0;
  }

  /** Next unsigned 32-bit integer (mulberry32). */
  u32(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }

  /** Integer in [0, n). n must be a whole number from 1 to 1,048,576. */
  below(n: number): number {
    // u32 * n stays under 2^53, so this is exact integer arithmetic.
    return Math.floor((this.u32() * n) / 4294967296);
  }

  /** Integer in [lo, hi], both ends included. */
  int(lo: number, hi: number): number {
    return lo + this.below(hi - lo + 1);
  }

  /** True with the given whole-number percentage. */
  chance(percent: number): boolean {
    return this.below(100) < percent;
  }

  /** One element of a non-empty list. */
  pick<T>(list: readonly T[]): T {
    return list[this.below(list.length)] as T;
  }

  /** Shuffles the list in place (Fisher-Yates) and returns it. */
  shuffle<T>(list: T[]): T[] {
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.below(i + 1);
      const tmp = list[i] as T;
      list[i] = list[j] as T;
      list[j] = tmp;
    }
    return list;
  }
}

/**
 * Turns any text into a 32-bit seed (FNV-1a plus a final avalanche mix).
 * Used to derive seeds such as "tower:2027-01-16" without the two mechanics'
 * daily levels being related to each other.
 */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
