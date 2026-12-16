# Rules

Source of truth for how the games work. The code lives in `src/kit/` and in each mechanic's `rules.ts`. If this file and the code disagree, fix one of them in the same commit as a test.

There are three parts: the rules every mechanic shares, Tower Raid (ruleset v1.0, carried over from the Godot prototype) and Gate Run (draft v0.1, not yet ruled on).

## 1. Shared rules (every mechanic)

These are implemented once, in `src/kit/numbers.ts` (`enter`), and every mechanic resolves "the Marine meets a thing" through that one function. A number therefore means the same thing in every game.

- The Marine starts every run with **Power 10**.
- All values are whole numbers. Division rounds down.

| Thing | Shown as | On entering |
| --- | --- | --- |
| Alien | red number N | Power > N: Power += N. Otherwise the Marine dies. |
| Boss | BOSS and B | Power > B: Power += B and the level is cleared. Otherwise the Marine dies. |
| Pickup | green +X or ×M | Power += X, or Power ×= M. |
| Trap | orange −X or ÷D | Power −= X, or Power = floor(Power / D). |
| Armor | ARMOR | +1 armor charge. |

### Rulings

1. **A tie is a loss.** Power must be strictly greater than an alien or the boss.
2. **Boss biomass counts.** Final Power = Power on arrival + B. The share percentage uses that final Power.
3. **Traps can kill.** If a trap would leave Power at 0 or below, the Marine dies.
4. **Armor is a stack of charges.** The next trap of either type spends one charge: a −X trap takes floor(X / 2) instead, a dividing trap does nothing. Pickups and fights never spend armor.
5. **Fatal moves are legal.** The numbers are on screen; walking into something stronger is the player's choice. The UI may warn (red outline, "DIES") and may not block.

### Score

- `floor(final_power * 100 / best)`, in integer math, never above 100. A lost run scores 0.
- `best` is the mechanic's MaxScore when it is proven optimal (`exact: true`); the screen and the share text then say "% Optimal Power". A future mechanic without an exact solver must return `exact: false`, and the screen then says "% of par".

### Daily

- The day changes at 00:00 UTC. Daily #1 is 2027-01-16 for every mechanic.
- Each mechanic has its own daily level. The seed is `hashSeed("<mechanic id>:<YYYY-MM-DD>")`.
- A baked level in `content/daily/<id>.json` wins over the generator. A published day never changes.
- The first run of a mechanic's daily is the ranked score. Retries are free and unranked.
- **One streak for the whole arcade.** A day counts when any daily is finished, won or lost. (Ruling to confirm at soft launch: should a loss break the streak?)
- A level featured in a Short is free forever at `/N`, whatever day it came from.

### Share text

Three lines, the address alone on the last:

```
Exhausted Normie · Tower Raid #12
94% Optimal Power 💀
exhaustednormie.com/tower
```

### Members

- Free: every mechanic's daily, unlimited retries, every level from a Short.
- Members: Endless (a fresh seed per run), the archive of past dailies, skins, and the vote on the next mechanic.
- Nothing a member gets changes a ranked score. No pay-to-win, ever.

## 2. Tower Raid (ruleset v1.0)

A raid is a directed graph of rooms. Each room has a kind, a value and a layout cell `(column, tier)`. Rules never read the layout.

- The player taps any room on the **frontier**: an unentered room one step from somewhere the Marine can already stand. The Marine walks there through cleared rooms and enters it.
- Entering a room always resolves it. An unentered room blocks the way past it.
- The raid ends when the Marine enters the boss room (win or death), dies, or is stranded.

| Kind | Value | On entering |
| --- | --- | --- |
| `EMPTY` | none | Nothing. |
| `ENEMY` | N | Alien, shared rule. |
| `BOSS` | B | Boss, shared rule. |
| `KEY` | key id | Holds the key from now on. |
| `DOOR` | key id | Cannot be tapped until the key with the same id is held. Then nothing. |
| `TRAP_SUB` | X | Trap −X. |
| `TRAP_HALF` | none | Trap ÷2. |
| `CRATE_ADD` | X | Pickup +X. |
| `CRATE_MUL` | M | Pickup ×M (M is 2 in v0.1). |
| `ARMOR` | none | Armor. |

### Tower rulings

6. **Doors are rooms, not edges.** A key is not consumed; each key id has exactly one door.
7. **Stranded is lost.** If nothing can be tapped and the boss is not dead, the raid is lost.
8. **One-way links are supported** by state and solver (a drop you cannot climb back up). The v0.1 generator only emits two-way links.
9. **Two taps to move.** The first tap on a frontier room shows what would happen ("12 → 35" or "DIES"); the second tap on the same room commits. (Presentation rule; lives in `view.ts`.)

### MaxScore

`solveTower(level).best` is the highest final Power any order of moves can reach. It is exact: the tests compare it with exhaustive search on 400 small towers that include doors, armor, one-way links and unwinnable layouts, and with the Godot prototype's result (228) on its launch-day raid.

### Generator profile (GEN_VERSION 1)

- Tower: 3 columns × 5 tiers, minus 0 to 2 rooms (13 to 15 rooms), a spanning tree plus 0 to 2 extra walkways.
- Boss on the highest dead end, at tier 2 or above. Entry on the bottom tier.
- Contents: 2 traps (one of each type) on through-rooms, one ×2, one or two +X, a door and key on about 60% of raids, armor on about 43%, aliens everywhere else (at least 4).
- Numbers are sized along a random full-clear route, so a route that enters every room and never dies always exists.
- Boss value is 40 to 60% of the best possible Power on arrival.
- Quality gate (`isShippable`): MaxScore between 100 and 99,999; the first tap offers at least two rooms and at least one safe one; the "obvious" player (grab pickups, weakest alien first, boss as soon as nothing safer is left, traps only when forced) survives and scores 92% or less.

Measured over the 365 dailies from 2027-01-16: no fallbacks, at most 16 attempts per day, MaxScore 102 to 2,317 (median 334), obvious play 59 to 92% (median 77%).

The TypeScript generator does not reproduce the Godot generator's raids for the same date: the random streams differ. Nothing was published, so nothing changed for players.

## 3. Gate Run (DRAFT v0.1, to be ruled on in ticket W1-4)

The swipe-through-the-gates runner. These rules are a first proposal that exists so the plugin contract is tested by a second, very different mechanic. Play 20 runs before trusting any of it.

- The road has 6 to 8 rows of 3 lanes, then the boss, who fills the road.
- The squad starts in the middle lane. Each step it advances one row and may shift **at most one lane**. This is the rule that makes the road a route to plan and not just "pick the bigger number" once per row.
- Each lane of a row holds a gate (+X, −X, ×M, ÷D), an alien pack (N) or nothing. Entering it uses the shared rules: packs are beaten by strictly more Power and **absorbed**.
- Time is not part of the rules. The view scrolls the road at a fixed speed and reports which lane the squad was in when it crossed each row.
- MaxScore is exact (dynamic programming, checked against brute force over every lane path).
- Quality gate: MaxScore 100 to 99,999; the "label reader" (takes ×, then +, then a beatable pack, then an empty lane, then −, then ÷, with no arithmetic or planning) survives and scores 92% or less.

Measured over the same 365 days: no fallbacks, at most 25 attempts, MaxScore 102 to 1,728 (median 325), label reader 58 to 92% (median 84%).

### Open questions for the ruling

- **Absorb or subtract?** In the ads a pack costs you units. Absorbing keeps one arithmetic across the arcade and makes packs a reward; subtracting is closer to the ad. Pick one for the whole arcade.
- **Is one lane per row readable on a phone?** Lanes out of reach are dimmed. Does a new player understand why?
- **Speed.** One row every 1.8 seconds, 13 to 17 seconds a run. Faster is more arcade and less puzzle.
- **Is the label reader at a median of 84% too close to optimal?** If careful reading already wins, the percentage is not worth sharing. Tune the row mix or add a second resource.
