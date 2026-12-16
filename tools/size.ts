/**
 * The load budget, as a build step that fails.
 *
 * What a first-time visitor to a mechanic page downloads is: the page, the
 * shell script and that one mechanic's chunk. This prints the gzipped size of
 * each and exits non-zero when any budget is exceeded, so a heavy dependency
 * or a fat asset is caught in CI and not on a phone.
 *
 * Budgets are for CODE. Art and sound get their own budget in W3-1
 * (ART_BUDGET below) and must load after the first frame is on screen.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { logics } from '../src/mechanics/logics';

const KB = 1024;
/** Page + shell + one mechanic chunk, gzipped. */
const FIRST_LOAD_BUDGET = 60 * KB;
/** Any single mechanic chunk, gzipped. A mechanic that needs more must lazy-load the extra. */
const MECHANIC_BUDGET = 30 * KB;
/** Images and audio a mechanic may fetch, total. Checked once assets exist. */
const ART_BUDGET = 300 * KB;

const dist = 'dist';
const gz = (path: string): number => gzipSync(readFileSync(path), { level: 9 }).length;
const kb = (bytes: number): string => `${(bytes / KB).toFixed(1)} kB`;

const assets = readdirSync(`${dist}/assets`);
const shell = assets.filter((name) => /^index-.*\.js$/.test(name)).map((name) => `${dist}/assets/${name}`);
if (shell.length !== 1) {
  console.error(`size: expected exactly one shell script, found ${shell.length}`);
  process.exit(1);
}
const pageSize = gz(`${dist}/index.html`);
const shellSize = gz(shell[0] as string);
let failed = false;

console.log('size (gzip -9):');
console.log(`  page          ${kb(pageSize)}`);
console.log(`  shell script  ${kb(shellSize)}`);

for (const logic of logics) {
  const html = readFileSync(`${dist}/${logic.id}.html`, 'utf8');
  const match = /rel="modulepreload" href="\/(assets\/[^"]+)"/.exec(html);
  if (!match) {
    console.error(`size: ${logic.id}.html does not preload its mechanic chunk`);
    failed = true;
    continue;
  }
  const chunk = gz(`${dist}/${match[1] as string}`);
  const first = pageSize + shellSize + chunk;
  const over = first > FIRST_LOAD_BUDGET || chunk > MECHANIC_BUDGET;
  if (over) failed = true;
  console.log(`  /${logic.id.padEnd(12)} chunk ${kb(chunk).padStart(8)}   first load ${kb(first).padStart(8)} of ${kb(FIRST_LOAD_BUDGET)}${over ? '   OVER BUDGET' : ''}`);
}

const media = assets.filter((name) => /\.(png|webp|jpg|jpeg|avif|svg|mp3|ogg|m4a|wav|woff2?)$/i.test(name));
const mediaSize = media.reduce((sum, name) => sum + readFileSync(`${dist}/assets/${name}`).length, 0);
console.log(`  art and sound ${kb(mediaSize)} of ${kb(ART_BUDGET)} (${media.length} files)`);
if (mediaSize > ART_BUDGET) failed = true;

if (failed) {
  console.error('size: over budget. Split it, lazy-load it or cut it.');
  process.exit(1);
}
