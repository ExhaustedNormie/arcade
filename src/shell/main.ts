/**
 * The shell: one page that opens straight into a level.
 *
 * URL -> route -> lazy mechanic chunk -> level -> run. No menu, no title
 * screen, no audio before the first touch. Everything a mechanic needs from
 * the page (canvas, input, juice, end sheet, save, share, daily seed, member
 * unlock) is here, so a new mechanic is a folder and two lines of registry.
 */
import site from '../../content/shorts.json';
import voteData from '../../content/vote.json';
import { dailyNumber, dateFromUnix, secondsUntilNext, seedFor, shareText } from '../kit/daily';
import { scorePercent, type Outcome } from '../kit/mechanic';
import { parseRoute, pathFor, type Route, type SiteContent } from '../kit/route';
import { liveStreak, recordRun } from '../kit/streak';
import { registeredIds, registry } from '../mechanics/registry';
import { END_DELAY_MS, SHOW_STATS } from './config';
import { hideEnd, showEnd, toast, type Vote } from './endscreen';
import { Fx } from './fx';
import { COLOR, text } from './paint';
import { loadSave, storeSave } from './save';
import { Stage } from './stage';
import { checkCode, fetchMembers } from './unlock';
import type { AnyMechanic, MechanicView } from './view';

const unixNow = (): number => Math.floor(Date.now() / 1000);

async function tryCode(code: string): Promise<boolean> {
  const members = await fetchMembers();
  if (!members) return false;
  const hash = await checkCode(code, members);
  if (!hash) return false;
  storeSave({ ...loadSave(), member: hash });
  return true;
}

async function boot(): Promise<void> {
  const route: Route = parseRoute(window.location.pathname, window.location.search, site as SiteContent, registeredIds);
  const entry = registry[route.mechanic];
  if (!entry) throw new Error(`No mechanic "${route.mechanic}" in the registry.`);
  const mechanic: AnyMechanic = (await entry.load()).default;
  const logic = mechanic.logic;

  // Which level: a pinned seed, a pinned day, or today's daily.
  const today = dateFromUnix(unixNow());
  const date = route.date ?? today;
  const isDaily = route.seed === undefined && date === today;
  const genStart = performance.now();
  let level: unknown = route.seed === undefined ? mechanic.baked[date] : undefined;
  if (level === undefined || logic.validate(level).length > 0) {
    level = logic.generate(route.seed ?? seedFor(logic.id, date));
  }
  const best = logic.best(level);
  const exact = logic.solve(level).exact;
  const genMs = performance.now() - genStart;

  const label = route.short !== undefined ? `Short #${route.short}` : route.seed !== undefined ? 'Endless' : `#${dailyNumber(date)}`;
  const heading = `${logic.title} ${label}`;

  const fx = new Fx();
  let state: unknown = logic.start(level);
  let view: MechanicView<unknown, unknown>;
  let over = false;
  let acted = false;
  let firstFrameMs = 0;

  const stage = new Stage(document.getElementById('stage') as HTMLCanvasElement, {
    tap: (x, y) => view.tap?.(x, y),
    drag: (x, y, phase) => view.drag?.(x, y, phase),
  });

  const finish = (outcome: Outcome): void => {
    over = true;
    const percent = scorePercent(outcome.score, best);
    let save = loadSave();
    let ranked = false;
    if (isDaily) {
      const recorded = recordRun(save, date, logic.id, percent);
      ranked = recorded.ranked;
      if (ranked) {
        save = recorded.save;
        storeSave(save);
      }
    }
    window.setTimeout(() => {
      showEnd({
        won: outcome.status === 'won',
        percent,
        score: outcome.score,
        best,
        exact,
        heading,
        ranked,
        streak: liveStreak(save, today),
        shareText: shareText({ title: logic.title, label, percent, won: outcome.status === 'won', exact, path: pathFor(route) }),
        member: save.member !== '',
        secondsToNext: isDaily ? () => secondsUntilNext(unixNow()) : null,
        others: registeredIds.filter((id) => id !== logic.id).map((id) => ({ path: id, title: (registry[id] as { title: string }).title })),
        vote: voteData as Vote,
        onRetry: restart,
        onEndless: () => {
          // A fresh seed per raid. Math.random is fine here: this is the shell, not logic.
          window.location.assign(`/${logic.id}?s=${Math.floor(Math.random() * 4294967295)}`);
        },
        onCode: tryCode,
      });
    }, END_DELAY_MS);
  };

  const context = {
    level,
    logic,
    fx,
    get width(): number {
      return stage.W;
    },
    get height(): number {
      return stage.H;
    },
    state: (): unknown => state,
    dispatch(action: unknown): void {
      if (over) return;
      const before = state;
      state = logic.apply(level, state, action);
      acted = true;
      view.applied?.(before, state, action);
      const outcome = logic.outcome(level, state);
      if (outcome.status !== 'playing') finish(outcome);
    },
  };

  function restart(): void {
    hideEnd();
    state = logic.start(level);
    over = false;
    view = mechanic.createView(context);
  }
  view = mechanic.createView(context);

  if (route.unknownPath) toast('No such level. Here is today’s raid.');
  if (route.code !== undefined) {
    void tryCode(route.code).then((ok) => toast(ok ? 'Member unlocked on this device.' : 'That member code did not match.'));
  }

  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const viewDt = fx.update(dt);
    if (viewDt > 0) view.update?.(viewDt);

    const [shakeX, shakeY] = fx.offset();
    stage.begin(shakeX, shakeY);
    const g = stage.g;
    text(g, heading.toUpperCase(), 40, 64, 26, COLOR.dim, 'left');
    view.draw(g, now / 1000);
    fx.draw(g);
    if (!acted) wrapText(g, mechanic.hint, stage.W / 2, 232, stage.W - 96, 26);
    if (SHOW_STATS) {
      const stats = `first frame ${Math.round(firstFrameMs)} ms · gen + solve ${genMs.toFixed(1)} ms · ${logic.id} g${logic.genVersion}`;
      text(g, stats, stage.W / 2, stage.H - 24, 18, COLOR.dim, 'center', 400);
    }

    if (firstFrameMs === 0) {
      // Milliseconds from navigation start to the first drawn frame: the number to beat on a phone.
      firstFrameMs = performance.now();
      document.getElementById('boot')?.remove();
      document.documentElement.dataset.firstFrame = String(Math.round(firstFrameMs));
    }
    window.requestAnimationFrame(frame);
  };
  window.requestAnimationFrame(frame);
}

/** Centered text wrapped to a width, for the one-line hint. */
function wrapText(g: CanvasRenderingContext2D, value: string, x: number, y: number, maxWidth: number, size: number): void {
  const words = value.split(' ');
  let line = '';
  let row = 0;
  for (const word of words) {
    const candidate = line === '' ? word : `${line} ${word}`;
    text(g, '', 0, 0, size, COLOR.dim, 'center', 500); // sets the font for measuring
    if (g.measureText(candidate).width > maxWidth && line !== '') {
      text(g, line, x, y + row * (size + 8), size, COLOR.dim, 'center', 500);
      line = word;
      row++;
    } else {
      line = candidate;
    }
  }
  if (line !== '') text(g, line, x, y + row * (size + 8), size, COLOR.dim, 'center', 500);
}

boot().catch((error: unknown) => {
  const node = document.getElementById('boot');
  if (node) node.textContent = 'The raid failed to load. Pull down to refresh.';
  console.error(error);
});
