# Tasks

The only backlog. One ticket per Claude Code session. Tick a box and add one line on what changed. Hours are budgets, not targets: when a ticket runs 50% over, stop and cut scope.

Budget: 40 hours from Dec 16, hard ceiling 50. Launch: Saturday 2027-01-16. Feature freeze: Wednesday 2027-01-13. Launch content: the shell and two mechanics, Tower Raid and Gate Run.

Hours used so far: 0 of 40.

## Week 1 (Wed Dec 16 to Sun Dec 20): new stack live on phones, both mechanics judged

- [x] W1-0 Scaffold: shell, kit, plugin contract, Tower Raid port, Gate Run draft, tests, tools, CI workflow. (Done in the planning session; 80 tests green, first load 15 kB.)
- [x] W1-1 (1.0 h) Put the arcade live from its own repository. The Godot original stays in `hive-raid` and moves to `og.exhaustednormie.com`.
    1. Create an empty public repository `ExhaustedNormie/arcade` on GitHub, with no README and no license.
    2. From this folder: `git push -u origin main`.
    3. In `arcade`: Settings > Pages > Source: GitHub Actions. If the first run failed at the deploy step because Pages was still off, re-run it from the Actions tab.
    4. Move the domain and keep the original at `og.exhaustednormie.com`. In `hive-raid`: Settings > Pages > change the custom domain from `exhaustednormie.com` to `og.exhaustednormie.com` and save. At Namecheap: Advanced DNS > add a CNAME record with host `og` and value `exhaustednormie.github.io`; leave the other records alone. In `arcade`: Settings > Pages > add `exhaustednormie.com`, wait for the DNS check, and tick Enforce HTTPS. Tick it in `hive-raid` too once its check passes. If `og.exhaustednormie.com` shows a 404 after the check passes, re-run the last green run in `hive-raid` (Actions > "Close W1-2: phone smoke test" > Re-run all jobs).
    - Exit: `curl -sI --compressed https://exhaustednormie.com/tower` returns 200 (not 301) with `content-encoding: gzip`; `/gates` and `/1` too; `/nonsense` shows today's raid; desktop DevTools shows 3 requests and under 20 kB for `/tower`; `https://og.exhaustednormie.com` plays the Godot build.
    - Done Dec 19: the arcade serves `exhaustednormie.com` over HTTPS from its own repository; `/tower`, `/gates` and `/1` return 200; an unknown address shows "No such level" and today's raid; each page makes 3 requests; the Godot original plays at `og.exhaustednormie.com`. gzip confirmed for content-encoding. 1.0 h used.
- [ ] W1-2 (1.0 h) Phone gate. This is the test the stack decision rests on. iPhone Safari, iPhone Chrome, a link opened from the YouTube app, and one borrowed Android from the last 3 to 4 years. On mobile data, first visit and second visit. Record per device: the "first frame" number in the footer, taps and drags register, same level on all devices, and whether Gate Run scrolls without visible stutter for a whole run. Pass: first frame under 2,000 ms cold on every device, and Gate Run smooth on the Android. If it fails, write the numbers under "Questions" and stop.
- [ ] W1-3 (2.0 h) Tower Raid: play 20 dailies on a phone (`npm run daily -- --mechanic=tower --days=20 --verbose` shows them). Write down what feels dull or unfair. Tune the constants at the top of `src/mechanics/tower/generator.ts`, bump `GEN_VERSION`, re-record the golden hash.
- [ ] W1-4 (2.0 h) Gate Run: play 20 dailies on a phone. Rule on the four open questions in `docs/RULES.md` section 3 and write the rulings there. Tune `src/mechanics/gates/generator.ts` and the speed constants in `view.ts`, bump `GEN_VERSION`, re-record the golden hash. Exit: a yes or no on "Gate Run is fun enough to launch with". If no, see the cut list.
- [ ] W1-5 (1.0 h) Stranger test 1: one person who has never seen it plays both games on their own phone while you watch and say nothing. Log every hesitation.
- [ ] W1-6 (1.0 h) Buffer. If unused: start W2-1.

## Week 2 (Dec 21 to 27): the whole daily loop on placeholder shapes

- [ ] W2-1 (2.0 h) Readability from the stranger's notes, both mechanics: a one-line legend until the first kill, "beat >N" on aliens, a clear cue for lanes out of reach, bigger numbers where they were misread. Exit: a new player gets through one level of each without asking what a color means and dies only on purpose.
- [ ] W2-2 (1.5 h) End sheet, finished: "Yesterday's 100% route" for free players and today's for members (replay the solver's route through the same view), final share text, KIA wording.
- [ ] W2-3 (1.0 h) Bake launch day plus 30 for both mechanics (`npm run daily -- --from=2027-01-16 --days=31 --bake`). Add a test: every baked level validates and its `maxScore` equals the solver's.
- [ ] W2-4 (1.0 h) Page counter with two numbers per path: levels started and Patreon clicks. Under 5 kB, loaded after the first frame, no cookies. Which service is an open question; propose two.
- [ ] W2-5 (1.5 h) Stranger test 2 on the real URL. Exit: a stranger plays today's daily on a phone and shares a score without being told how.
- [ ] W2-6 (1.0 h) Buffer for Christmas week.

## Week 3 (Dec 28 to Jan 3): art, juice, first Shorts

- [ ] W3-0 (1.0 h) Look test: can code draw and voice the game well enough to skip the asset packs? Run it before W3-1. Tower Raid only. Work on a branch named `look-a` and commit there; do not merge it and do not push.
    - Feel: at arm's length on a phone, the daily raid reads as one finished flat-art game and not as a prototype. The tower looks like a place worth raiding. The Marine has a clear silhouette. Each alien kind is told apart by its shape as well as its color, and the boss looks like the reason you came. Every number is still the first thing the eye lands on. A kill, a trap and a death each have their own sound, and a player can tell them apart with eyes closed.
    - Must not happen: a number that is harder to read than on the placeholder build; anything that looks like a character, ship or station from a film or from another game; a pause before the first frame; any sound before the first touch.
    - Allowed: anything built into the browser. For drawing: Canvas 2D paths, gradients, shadows, and an off-screen canvas to draw a figure once and reuse it. For sound: WebAudio oscillators, noise, filters and envelopes. What both mechanics show (the Marine, aliens, the boss, traps, armor) goes in `src/shell/paint.ts`. Rooms, links and doors go in `src/mechanics/tower/view.ts`. Six synthesized effects (select, kill, armor, trap, death, win) go in a new `src/shell/sound.ts`, imported after the first frame, with the audio context created on the first touch.
    - Not allowed: image, font or sound files; runtime dependencies; WebGL; any change to rules, generators, solvers, golden hashes or existing tests.
    - Machine exit: `npm run all` passes, so the 60 kB first-load budget and the 30 kB chunk budget still hold, and the size report still ends with `art and sound 0.0 kB of 300.0 kB (0 files)`.
    - Owner exit: `npm run build`, then `npm run preview`, open the Network address plus `/tower` on my phone and hold it next to two of the ad screenshots. One ruling: yes or no. A near miss gets one more entry with the same brief and a different model, on a branch named `look-b`. Two entries at most.
    - Yes: merge the winning branch. W3-1 is dropped and W3-4 shrinks to 0.5 h, which pays for this ticket. W3-2 and W3-3 are rewritten as code-drawn briefs before they start, with Gate Run as a hive trench: walls of generated panels and lights rushing past the road.
    - No: delete the branches and buy the packs as planned. The hour comes out of W4-7. Either way the plan stays at 40 hours.
- [ ] W3-1 (0.5 h) One cohesive 2D asset pack and one SFX pack, bought or generated. Check both licences allow commercial web use. Exit: one atlas per mechanic, WebP, under 300 kB per page.
- [ ] W3-2 (2.5 h) Skin Tower Raid: rooms, links, one sprite per room kind, the Marine. Sprite versions of the helpers go in `src/shell/paint.ts`. Layout stays driven by `cell`.
- [ ] W3-3 (1.5 h) Skin Gate Run: road, gates, alien packs, the squad.
- [ ] W3-4 (1.0 h) Sound: six effects, loaded after the first frame, played only after the first touch. Number pop on Power changes.
- [ ] W3-5 (2.5 h) Shorts: record five runs, cut three (the hook devlog, "the ×2 trap" on Gate Run, rectangles to art). Each gets an entry in `content/shorts.json` and its address `exhaustednormie.com/N` on screen for the full length and spoken once. Schedule, do not post.
- [ ] Decision on Jan 3: a third mechanic at launch only if both stranger tests passed by Dec 27 and hours used are 24 or fewer. Otherwise it becomes the first member vote.

## Week 4 (Jan 4 to 10): members and soft launch

- [ ] W4-1 (1.0 h) Member unlock on a real phone: January code made with `npm run code -- "three word code" --write`, the `?code=` link from a Patreon post unlocks in one tap, Endless works, last month's code still works.
- [ ] W4-2 (1.0 h) Archive for members: a list of past baked days per mechanic.
- [ ] W4-3 (0.5 h) Vote percentages in `content/vote.json` shown on the end sheet. One palette-swap skin behind the unlock.
- [ ] W4-4 (2.0 h) Patreon page: free tier on, $3 and $10 tiers, first three posts, the January code post. Ko-fi link. Set `PATREON_URL` in `src/shell/config.ts`.
- [ ] W4-5 (1.0 h) Link previews: one share image per mechanic, title and description per page (`tools/pages.ts` already writes the tags).
- [ ] W4-6 (1.5 h) Soft launch to 10 people. Post Short #1. Log every confusion.
- [ ] W4-7 (1.0 h) Buffer.

## Week 5 (Jan 11 to 16): harden and launch

- [ ] W5-1 (2.5 h) Fix the top five soft-launch problems. Nothing new after Jan 13.
- [ ] W5-2 (1.0 h) Device matrix again on the real URL. Set `SHOW_STATS` to false. Check the size budget still passes with art.
- [ ] W5-3 (2.0 h) Three more Shorts cut and scheduled, each with its `/N` page. Channel profile link set to the bare domain.
- [ ] W5-4 (1.0 h) Jan 15: bake check for Jan 16 to Feb 15, final deploy, tag `v0.1`.
- [ ] W5-5 (1.5 h) Jan 16: launch posts (Short, Patreon, wherever you already are). Watch the counter, answer comments.

## Cut list, in order, when a week overruns

1. Palette-swap skin (half of W4-3)
2. Archive list (W4-2); keep "yesterday's route"
3. Vote percentages; show the two names as plain text
4. Share images per Short; keep one per mechanic (part of W4-5)
5. Tower armor (set `ARMOR_CHANCE_PCT` to 0)
6. Gate Run art; ship it as clean flat shapes with sound
7. Gate Run itself: launch with Tower Raid alone and "Gate Run: members vote". Decide no later than Dec 27.

## Stretch, only inside the 50-hour ceiling

- "Pick a Gate" (the choice-gate ad): the Gate Run logic with two lanes, no lane limit and a static view. About 3 h.
- A second tower layout (hex field or pyramid): the Tower Raid logic with a different generator profile and view. About 4 h.

## Questions

(Claude Code: add blocked or out-of-scope items here instead of building them.)

- W2-4: which page counter? It must count two events per path, weigh under 5 kB and need no cookie banner.
- Before launch the heading shows a negative daily number ("#-27" on Dec 19), because Daily #1 is Jan 16. Should days before launch say "Preview" instead, so stranger tests and early shares do not show a negative number?
