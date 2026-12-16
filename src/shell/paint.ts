/**
 * Shared drawing helpers and the placeholder palette.
 *
 * Weeks 1 and 2 ship flat shapes on purpose. When the art pack arrives
 * (ticket W3-2) the sprite versions of these helpers go here, so a number
 * badge or an alien looks the same in every mechanic.
 */
import { isTrap, type Thing } from '../kit/numbers';

export const COLOR = {
  bg: '#0b0f14',
  panel: '#161c24',
  panelLit: '#1f2732',
  line: '#2c3643',
  text: '#e6edf3',
  dim: '#8795a3',
  marine: '#4aa3ff',
  alien: '#f0554d',
  boss: '#c9302c',
  good: '#35b558',
  trap: '#f08a3a',
  key: '#e6b93f',
  door: '#a77bf3',
  armor: '#7cc4ff',
  safe: '#35b558',
  fatal: '#f0554d',
} as const;

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/** Rounded rectangle path. Hand-rolled because older in-app browsers lack ctx.roundRect. */
export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + radius, y);
  g.arcTo(x + w, y, x + w, y + h, radius);
  g.arcTo(x + w, y + h, x, y + h, radius);
  g.arcTo(x, y + h, x, y, radius);
  g.arcTo(x, y, x + w, y, radius);
  g.closePath();
}

export function text(
  g: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'center',
  weight = 700,
): void {
  g.font = `${weight} ${Math.round(size)}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(value, x, y);
}

/** The number pill from the ads: blue over the hero, red over what he fights. */
export function badge(g: CanvasRenderingContext2D, value: string, x: number, y: number, color: string, size = 34): void {
  g.font = `800 ${Math.round(size)}px ${FONT}`;
  const w = Math.max(size * 1.7, g.measureText(value).width + size * 0.9);
  const h = size * 1.35;
  roundRect(g, x - w / 2, y - h / 2, w, h, h * 0.3);
  g.fillStyle = color;
  g.fill();
  text(g, value, x, y + 1, size, '#ffffff', 'center', 800);
}

/** Placeholder Marine: a helmet and shoulders. Replaced by a sprite in W3-2. */
export function marine(g: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  g.fillStyle = COLOR.marine;
  g.beginPath();
  g.arc(x, y - size * 0.55, size * 0.42, 0, Math.PI * 2);
  g.fill();
  roundRect(g, x - size * 0.5, y - size * 0.2, size, size * 0.75, size * 0.22);
  g.fill();
  g.fillStyle = '#0b0f14';
  roundRect(g, x - size * 0.26, y - size * 0.66, size * 0.52, size * 0.16, size * 0.06);
  g.fill();
}

/** Color of a thing's label: green helps, orange hurts, red fights. */
export function thingColor(thing: Thing): string {
  switch (thing.kind) {
    case 'enemy':
      return COLOR.alien;
    case 'boss':
      return COLOR.boss;
    case 'armor':
      return COLOR.armor;
    case 'op':
      return isTrap(thing.op) ? COLOR.trap : COLOR.good;
    default:
      return COLOR.dim;
  }
}
