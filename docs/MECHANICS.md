# Mechanics

How a mini-game plugs into the arcade, and how well the ad mechanics on the list fit.

## The contract

A mechanic is a folder `src/mechanics/<id>/` with two halves.

**Logic** (`rules.ts`, `generator.ts`, `logic.ts`) is headless. It exports one `MechanicLogic<Level, State, Action>` (see `src/kit/mechanic.ts`):

| Member | What it does |
| --- | --- |
| `id`, `title`, `genVersion` | URL slug, display name, generator version |
| `generate(seed)` | Deterministic level from a seed. The level is plain JSON. |
| `validate(level)` | Structural problems of a level loaded from a file |
| `best(level)`, `solve(level)` | The stored best score; the recomputed best with a route and an `exact` flag |
| `start(level)` | The state a run begins in |
| `actions(level, state)` | The legal actions now |
| `apply(level, state, action)` | The next state. Pure. |
| `outcome(level, state)` | Playing, won (with a score) or lost |
| `baseline`, `describe`, `routeText` | Optional helpers for the daily tool |

**View** (`view.ts`, `index.ts`) draws a state on a Canvas 2D context and turns touches into actions through `ctx.dispatch` (see `src/shell/view.ts`). A view may animate and may choose when an action happens. It never decides what an action does.

Everything else is the shell's job and comes for free: the page, the canvas and its scaling, touch input, floating numbers and shake, the end sheet, share, save and streak, the daily seed, deep links, and the member unlock.

`src/kit/conformance.ts` is the contract as a test. Any logic listed in `logics.ts` is checked for determinism, JSON safety, a solver route that really reaches the stored best, purity of `apply`, runs that always end, and no random run beating an "exact" best.

## What "time" and "physics" mean here

Logic sees discrete actions only. Three patterns cover every mechanic on the list:

1. **Turn-based** (Tower Raid). One action per tap.
2. **Real-time on rails** (Gate Run). The view owns the clock and the scrolling; the logic sees one choice per row. The run is replayable and exactly solvable.
3. **Simulated** (draw a line, pull a pin with loose objects). The action is the player's input (a polyline, a pin index). `apply` advances a small fixed-step simulation that lives in the logic, written with integer or basic-arithmetic math so it runs the same in tests. There is no exact optimum, so `solve` returns the generator's own solution as a par with `exact: false`.

## Paper test: the ad mechanics against the contract

| Ad mechanic | Fits as | Solver | New kit code | Cost |
| --- | --- | --- | --- | --- |
| Tower room-picking by number | Turn-based graph | Exact | none | built |
| Gate runner (swipe through +50, ÷10, ×2) | Real-time on rails | Exact | none | built as a draft |
| Choice gate (pick +5 or ×2) | Gate Run logic, 2 lanes, static view | Exact | none | about 3 h |
| Stick-figure tower, hex field, pyramid of numbers | Tower Raid logic with a new generator profile and view | Exact | none | about 4 h each |
| Stepping stones that crack behind you | Turn-based graph with one-use rooms | Exact | none | 5 to 7 h |
| Pull the pin, discrete version | Turn-based: chambers and pins, contents fall by rule | Exact (at most a few hundred pin orders) | none | 6 to 8 h |
| Draw a line to shield the hero | Simulated | Par only | a small 2D simulation (circles against line segments) | 10 to 14 h for the first, less after |
| Draw the symbol on the enemy | Gesture match, then shared arithmetic | Exact on the arithmetic | a stroke recognizer | 6 to 8 h |
| Swing the chain, aim and release | Simulated, timing skill | Par only | the same 2D simulation | 10 h or more |
| Pull the pin with liquids and loose balls | Simulated with many bodies | Par only | particles, much tuning | 15 to 20 h, not recommended |
| True 3D scenes (third-person castle, crowds of hundreds) | Its own renderer inside its own chunk | Depends | three.js in that chunk (about 130 kB) and 3D assets | 20 h or more, not before v1 |

Three things do not fit cleanly, and it is better to know now:

- **Physics mechanics cannot promise "% Optimal".** They get "% of par". The share line changes for them, and that is a product decision as much as a technical one.
- **Story ads** (rescue the girl, the king and the dungeon) are not mechanics. They are two still frames before and after a level, which the shell can show for any mechanic. Not built; about 2 h when wanted.
- **Real 3D** breaks the load budget for the page that uses it and needs assets this project does not have. The fake-3D road covers the runner ads without it.

## The kit grows by extraction

Nothing is added to `src/kit/` or `src/shell/` for a mechanic that does not exist yet. When a second mechanic needs code the first one has, move it then. The 2D simulation, for example, gets written inside the first mechanic that needs it and moves to the kit when the second one arrives.
