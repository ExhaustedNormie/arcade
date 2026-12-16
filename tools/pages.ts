/**
 * Runs after `vite build`. Turns the single built page into one static page
 * per deep link, because GitHub Pages has no server-side routing:
 *
 *   dist/tower.html, dist/gates.html     one per mechanic   -> /tower, /gates
 *   dist/1.html, dist/2.html, ...        one per Short      -> /1, /2
 *   dist/404.html                        unknown paths open the home level
 *
 * GitHub Pages serves /tower from tower.html without a redirect, so a deep
 * link costs no extra round trip. Each page is the same shell with its own
 * title, link-preview tags and a preload for the one mechanic chunk it needs.
 * The script reads the path at runtime, so the pages cannot go out of sync.
 */
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { BRAND, SITE } from '../src/kit/daily';
import type { SiteContent } from '../src/kit/route';
import { logicFor, logics } from '../src/mechanics/logics';

interface ManifestEntry {
  file: string;
  isEntry?: boolean;
  isDynamicEntry?: boolean;
}

const dist = 'dist';
const html = readFileSync(`${dist}/index.html`, 'utf8');
const manifest = JSON.parse(readFileSync(`${dist}/.vite/manifest.json`, 'utf8')) as Record<string, ManifestEntry>;
const content = JSON.parse(readFileSync('content/shorts.json', 'utf8')) as SiteContent;

function chunkFor(mechanicId: string): string {
  const entry = manifest[`src/mechanics/${mechanicId}/index.ts`];
  if (!entry) throw new Error(`The build has no chunk for mechanic "${mechanicId}". Is it in registry.ts?`);
  return entry.file;
}

const escapeHtml = (value: string): string => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function page(mechanicId: string, title: string, description: string, path: string): string {
  const preload = `<link rel="modulepreload" href="/${chunkFor(mechanicId)}" />`;
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${t}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${d}" />`)
    .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${t}" />`)
    .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${d}" />\n    <meta property="og:url" content="https://${SITE}/${path}" />`)
    .replace('</head>', `  ${preload}\n  </head>`);
}

const pitch = 'The game the mobile ads promised. Playable now. No ads, no bait-and-switch.';
let written = 0;

for (const logic of logics) {
  writeFileSync(`${dist}/${logic.id}.html`, page(logic.id, `${logic.title} · ${BRAND}`, `Today's ${logic.title}. ${pitch}`, logic.id));
  written++;
}

for (const short of content.shorts) {
  const logic = logicFor(short.mechanic);
  if (!logic) throw new Error(`Short #${short.n} names an unknown mechanic "${short.mechanic}".`);
  if (!Number.isInteger(short.n) || short.n < 1) throw new Error(`Short numbers must be whole numbers from 1, got ${short.n}.`);
  if (short.date === undefined && short.seed === undefined) throw new Error(`Short #${short.n} must pin its level with "date" or "seed".`);
  const title = `${short.title ?? logic.title} · ${BRAND}`;
  writeFileSync(`${dist}/${short.n}.html`, page(logic.id, title, `Play the exact level from Short #${short.n}. ${pitch}`, String(short.n)));
  written++;
}

// The home page and the fallback both open the home mechanic.
const home = logicFor(content.home) ?? logics[0];
if (!home) throw new Error('No mechanics registered.');
writeFileSync(`${dist}/index.html`, page(home.id, `${BRAND} Arcade`, pitch, ''));
copyFileSync(`${dist}/index.html`, `${dist}/404.html`);

if (existsSync(`${dist}/.vite`)) rmSync(`${dist}/.vite`, { recursive: true });
console.log(`pages: wrote ${written} deep-link pages, index.html and 404.html`);
