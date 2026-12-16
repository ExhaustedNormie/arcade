/**
 * Preview, measure or bake the dailies.
 *
 *   npm run daily -- --from=2027-01-16 --days=14            table of upcoming dailies
 *   npm run daily -- --mechanic=tower --days=5 --verbose    with a dump of each level
 *   npm run daily -- --days=365 --stats                     generator statistics only
 *   npm run daily -- --from=2027-01-16 --days=31 --bake     write content/daily/<id>.json
 *
 * Baking freezes a published day: the game loads a baked level when it has
 * one and only falls back to the generator when it does not, so tuning the
 * generator later cannot change a day people have already played.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { addDays, dailyNumber, isDate, seedFor, LAUNCH_DATE } from '../src/kit/daily';
import { scorePercent } from '../src/kit/mechanic';
import { logics } from '../src/mechanics/logics';

const args = new Map<string, string>();
for (const arg of process.argv.slice(2)) {
  const match = /^--([a-z-]+)(?:=(.*))?$/.exec(arg);
  if (match) args.set(match[1] as string, match[2] ?? 'true');
}

const from = args.get('from') ?? LAUNCH_DATE;
const days = Number(args.get('days') ?? '14');
const only = args.get('mechanic');
const verbose = args.has('verbose');
const statsOnly = args.has('stats');
const bake = args.has('bake');

if (!isDate(from) || !Number.isInteger(days) || days < 1) {
  console.error('Usage: npm run daily -- --from=YYYY-MM-DD --days=N [--mechanic=id] [--verbose] [--stats] [--bake]');
  process.exit(1);
}

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

for (const logic of logics) {
  if (only && logic.id !== only) continue;
  const maxes: number[] = [];
  const baselines: number[] = [];
  const times: number[] = [];
  const baked: Record<string, unknown> = {};
  let baselineDeaths = 0;

  if (!statsOnly) {
    console.log(`\n${logic.title} (${logic.id}, gen ${logic.genVersion})`);
    console.log('date        #     max    unplanned  optimal route');
  }
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const seed = seedFor(logic.id, date);
    const t0 = performance.now();
    const level = logic.generate(seed);
    const solution = logic.solve(level);
    times.push(performance.now() - t0);
    const best = logic.best(level);
    const base = logic.baseline ? logic.baseline(level) : null;
    maxes.push(best);
    if (base) {
      if (base.status === 'won') baselines.push(scorePercent(base.score, best));
      else baselineDeaths++;
    }
    baked[date] = level;
    if (!statsOnly) {
      const unplanned = base ? (base.status === 'won' ? `${scorePercent(base.score, best)}%` : 'dies') : '-';
      const route = logic.routeText ? logic.routeText(level, solution.route) : JSON.stringify(solution.route);
      console.log(`${date}  ${String(dailyNumber(date)).padEnd(5)} ${String(best).padEnd(6)} ${unplanned.padEnd(10)} ${route}`);
      if (verbose && logic.describe) console.log(`${logic.describe(level)}\n`);
    }
  }

  console.log(`\n${logic.id}: ${days} days from ${from}`);
  console.log(`  best score       ${Math.min(...maxes)} to ${Math.max(...maxes)} (median ${median(maxes)})`);
  if (baselines.length > 0 || baselineDeaths > 0) {
    console.log(`  unplanned play   ${Math.min(...baselines)}% to ${Math.max(...baselines)}% (median ${median(baselines)}%), dies on ${baselineDeaths} days`);
  }
  console.log(`  generate + solve ${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(2)} ms average, ${Math.max(...times).toFixed(2)} ms worst`);

  if (bake) {
    const path = `content/daily/${logic.id}.json`;
    let existing: Record<string, unknown> = {};
    try {
      existing = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
    } catch {
      existing = {};
    }
    let added = 0;
    for (const date of Object.keys(baked)) {
      // A day that is already baked is never overwritten: that is the point of baking.
      if (existing[date] === undefined) {
        existing[date] = baked[date];
        added++;
      }
    }
    const ordered: Record<string, unknown> = {};
    for (const date of Object.keys(existing).sort()) ordered[date] = existing[date];
    writeFileSync(path, `${JSON.stringify(ordered)}\n`);
    console.log(`  baked ${added} new days into ${path} (${Object.keys(ordered).length} total)`);
  }
}
