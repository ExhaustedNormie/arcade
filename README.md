# Exhausted Normie Arcade

The games the mobile ads promised, playable instantly at [exhaustednormie.com](https://exhaustednormie.com). No ads, no bait-and-switch.

TypeScript, Vite and plain Canvas 2D. No engine and no runtime dependencies: the first load of a game is about 15 kB.

## Quick start

Needs Node 22 or newer.

```bash
npm install
npm run all      # type-check, 80 tests, production build, size budget
npm run dev      # then open http://localhost:5173/tower or /gates on your phone (same Wi-Fi)
```

## Addresses

| Address | Opens |
| --- | --- |
| `/` | Today's level of the home mechanic (`content/shorts.json`, `home`) |
| `/tower`, `/gates` | Today's level of that mechanic |
| `/7` | The exact level shown in Short #7 (`content/shorts.json`) |
| `/tower?d=2027-01-20` | A specific day |
| `/gates?s=48213` | A specific seed |
| `?code=three-word-code` | Member unlock, on any of the above |

## Everyday commands

```bash
npm run daily -- --from=2027-01-16 --days=14 --verbose   # preview dailies, with a dump of each level
npm run daily -- --days=365 --stats                      # generator statistics
npm run daily -- --from=2027-01-16 --days=31 --bake      # freeze days into content/daily/
npm run code -- "three word code" --write                # make this month's member code
```

To give a Short its own address, add a line to `content/shorts.json` and deploy:

```json
{ "n": 3, "mechanic": "gates", "date": "2027-01-18", "title": "The x2 trap" }
```

## Layout

```text
src/kit/          headless shared kit: numbers, rng, mechanic contract, daily, streak, routes
src/shell/        the page: canvas, input, juice, end sheet, save, share, member unlock
src/mechanics/    one folder per mini-game: rules, generator, logic (headless) + view, index
content/          Shorts list, vote strip, baked dailies
public/           members.json (hashes of the current member codes)
tools/            daily preview and bake, deep-link pages, size budget, member code
docs/             RULES.md, TASKS.md, MECHANICS.md
```

## Deploy

`.github/workflows/deploy.yml` runs `npm run all` and publishes `dist/` to GitHub Pages on every push to `main`. The custom domain is set in the repository's Pages settings; no CNAME file is needed when deploying from Actions.

The Godot 4.7 prototype this grew out of lives in its own repository, `ExhaustedNormie/hive-raid` (tag `godot-final`).
