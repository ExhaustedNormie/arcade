# CLAUDE.md

Rules for Claude Code in this repository. Read `docs/TASKS.md` for what to do and `docs/RULES.md` for how the games work. This file says how to work here.

## What this is

Exhausted Normie Arcade: the mini-games that fake mobile ads show, playable instantly at exhaustednormie.com. A static site on GitHub Pages. TypeScript, Vite, plain Canvas 2D, zero runtime dependencies. Each mini-game ("mechanic") is a plugin folder under `src/mechanics/`.

## Commands

```bash
npm run dev      # local server; open /tower, /gates, /1
npm run check    # type-check: headless project first, then everything
npm test         # all tests, about 3 seconds
npm run build    # production build + deep-link pages + size budget
npm run all      # check, test, build. Run this before every commit.
npm run daily -- --days=14 --verbose        # preview dailies
npm run daily -- --days=365 --stats         # generator statistics
```

A ticket is done when `npm run all` passes and its exit test in `docs/TASKS.md` is met. Then tick the box and add one line on what changed.

## Rule 1: logic is headless

- All rules, generators and solvers live in `src/kit/` and in each mechanic's files other than `view.ts` and `index.ts`. These compile without the DOM library (`tsconfig.logic.json`) and are scanned by `src/arch.test.ts`.
- In headless code: no `document`, `window`, `localStorage`, `fetch`; no `Date`, `performance` or timers; no `Math.random` (use `kit/rng`); integers only (`Math.floor`, `Math.imul`, `Math.min`, `Math.max`; no trig, no `sqrt`, no `pow`).
- State is immutable. `apply` returns a new state. Levels and actions are plain JSON.
- A view never computes a rule. It calls `ctx.dispatch(action)` and draws what the logic returns. If a view needs a number, add a function to the mechanic's `rules.ts` and test it.
- Time lives in views. Logic sees discrete actions only.
- All arithmetic goes through `kit/numbers.ts` `enter()`. Do not re-implement "beat an alien" or "apply a gate" in a mechanic.

## Rule 2: the load budget

- First load of any page (HTML + shell script + one mechanic chunk) stays under 60 kB gzipped. One mechanic chunk stays under 30 kB. `tools/size.ts` fails the build otherwise.
- No runtime dependency without a line in `docs/TASKS.md` "Questions" approved by the owner. Dev dependencies are fine.
- The shell must never import `src/mechanics/logics.ts` or a mechanic directly. Mechanics load through `registry.ts` only, so each stays its own chunk.
- No web fonts. No image or sound may block the first frame; art and audio load after it and stay under 300 kB per page.
- No WebGL, WebAssembly, workers or `SharedArrayBuffer` in the shell or kit. A single mechanic may bring its own renderer inside its own chunk, with approval.
- Static files only. No server, no secrets in the repo, no plaintext member codes.

## Rule 3: touch first

- One finger does everything. No hover, no keyboard requirement, no right-click.
- Design space is 720 wide and 1280 to 1600 tall. Touch targets are at least 96 design units. Read sizes from `ctx.width` and `ctx.height`; never assume 1280.
- No audio before the first touch. No modal before the first level. The page opens straight into play.
- Saves are losable. Every `localStorage` access goes through `shell/save.ts` and may fail silently.

## Rule 4: scope

- One ticket per session, from `docs/TASKS.md`. If the ticket runs 50% over its hours, stop and write what to cut.
- Anything not in the ticket goes under "Questions" in `docs/TASKS.md`, not into code. That includes new mechanics, new kit modules and refactors.
- The kit grows by extraction only: code moves into `src/kit/` or `src/shell/` when a second mechanic needs it, not before.
- Do not make design calls. A rule the docs do not settle is a question for the owner; propose a ruling in one sentence.

## Rule 5: generator output is a contract

A change that alters the level of any existing seed must, in the same commit: bump that mechanic's `GEN_VERSION`, re-record its `GOLDEN` hash on purpose (empty it, run the test, paste the printed value), and say so in the commit message. Baked days in `content/daily/` are never overwritten.

## Adding a mechanic

1. Rules draft agreed in chat and written into `docs/RULES.md`.
2. `src/mechanics/<id>/rules.ts` (state, actions, solver), `generator.ts`, `logic.ts` exporting a `MechanicLogic`. Add it to `logics.ts`.
3. `<id>.test.ts`: the rules, solver against brute force, 365 dailies with no fallback, a golden hash. The contract test in `conformance.test.ts` then covers it automatically.
4. Only then `view.ts` and `index.ts`, and one line in `registry.ts`.
5. `content/daily/<id>.json` starts as `{}`.

## Locked decisions (do not reopen; put objections under "Questions")

TypeScript strict · Vite · Canvas 2D · no engine, no runtime dependencies · GitHub Pages at the domain root · flat pages `/tower`, `/gates`, `/N` per Short · UTC daily per mechanic, first run ranked · share text format in `kit/daily.ts` · Patreon with free join first, monthly code checked against `public/members.json` · launch 2027-01-16, feature freeze 2027-01-13.

## Style

Small files, plain names, a comment block at the top of each file saying what it is for. Comments explain why. No classes where a function will do. US spelling in everything a player reads.
