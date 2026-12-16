/**
 * Hand-written towers for tests.
 *
 * LAUNCH_DAY_GODOT is the raid the archived Godot prototype printed for
 * 2027-01-16 (see the old plan, "Launch-day raid, as the tool prints it").
 * The Godot solver gave MaxScore 228 and the obvious player 92%. The
 * TypeScript port must agree on both, which ties the two implementations
 * together even though their generators draw different raids.
 */
import type { Edge, Room, RoomKind, TowerLevel } from './rules';

function room(kind: RoomKind, value: number, col: number, tier: number): Room {
  return { kind, value, cell: [col, tier] };
}

export function tower(rooms: Room[], edges: Edge[], maxScore = 0): TowerLevel {
  return { mechanic: 'tower', gen: 0, seed: 0, start: 0, rooms, edges, maxScore };
}

export const LAUNCH_DAY_GODOT: TowerLevel = tower(
  [
    room('EMPTY', 0, 1, 0), // 0 START
    room('CRATE_MUL', 2, 2, 0), // 1 ×2
    room('ENEMY', 23, 0, 0), // 2
    room('ENEMY', 6, 1, 1), // 3
    room('CRATE_ADD', 29, 0, 1), // 4
    room('ENEMY', 26, 2, 1), // 5
    room('TRAP_HALF', 0, 1, 2), // 6
    room('KEY', 1, 0, 2), // 7
    room('DOOR', 1, 1, 3), // 8
    room('ENEMY', 37, 0, 3), // 9
    room('TRAP_SUB', 39, 2, 3), // 10
    room('ENEMY', 33, 2, 2), // 11
    room('BOSS', 76, 0, 4), // 12
  ],
  [
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 5],
    [2, 4],
    [3, 6],
    [4, 7],
    [5, 11],
    [6, 8],
    [6, 11],
    [8, 9],
    [8, 10],
    [9, 12],
    [10, 11],
  ],
  228,
);

/** Optimal route the Godot tool printed: 6 > ×2 > 23 > ÷2 > +29 > 26 > KEY > DOOR > 37 > 33 > BOSS. */
export const LAUNCH_DAY_ROUTE = [3, 1, 2, 6, 4, 5, 7, 8, 9, 11, 12];

export { room };
