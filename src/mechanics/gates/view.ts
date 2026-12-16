/**
 * Gate Run view: a fake-3D road on plain Canvas 2D.
 *
 * The "3D" is one line of math: a point at depth d ahead of the squad is
 * drawn at scale s = F / (F + d), nearer the horizon and smaller as d grows.
 * Gates and aliens are flat shapes drawn far to near at that scale. No WebGL,
 * no 3D library, no meshes.
 *
 * Time lives here, not in the rules. The road scrolls, the player steers, and
 * when the squad crosses a row this view tells the logic which lane it was in.
 * Steering is limited to the lanes the rules allow (one lane per row), so
 * what the player sees is always what the logic resolves.
 */
import type { Thing } from '../../kit/numbers';
import { thingLabel } from '../../kit/numbers';
import { COLOR, badge, marine, roundRect, text, thingColor } from '../../shell/paint';
import type { MechanicView, ViewContext } from '../../shell/view';
import { reachableLanes, type GatesLevel, type GatesState } from './rules';

/** Depth units between rows, and to the first row. */
const ROW_GAP = 4;
const FIRST_ROW = 6;
/** Depth units per second. One row every 1.8 seconds. */
const SPEED = 2.2;
/** Lanes per second the squad can slide sideways. */
const SLIDE = 3.2;
/** Perspective strength: smaller means a steeper road. */
const FOCAL = 3.2;
const LANE_W = 214;
const HORIZON = 300;

export function createGatesView(ctx: ViewContext<GatesLevel, GatesState, number>): MechanicView<GatesState, number> {
  const level = ctx.level;
  const middle = (level.lanes - 1) / 2;
  const rowDepth = (row: number): number => FIRST_ROW + row * ROW_GAP;
  const bossDepth = rowDepth(level.rows.length);

  let running = false;
  /** How far the squad has run, in depth units. */
  let travelled = 0;
  /** Squad position across the road in lane units (0 = left lane). */
  let x = ctx.state().lane;
  let target = x;

  const near = (): number => ctx.height - 230;
  const scaleAt = (depth: number): number => FOCAL / (FOCAL + Math.max(depth, -FOCAL * 0.5));
  const screenY = (depth: number): number => HORIZON + (near() - HORIZON) * scaleAt(depth);
  const screenX = (lane: number, depth: number): number => ctx.width / 2 + (lane - middle) * LANE_W * scaleAt(depth);

  /** Lanes the squad may be in when it reaches the next row. */
  const allowed = (): [number, number] => {
    const lanes = reachableLanes(level, ctx.state().lane);
    return [lanes[0] as number, lanes[lanes.length - 1] as number];
  };

  const drawThing = (g: CanvasRenderingContext2D, thing: Thing, lane: number, depth: number, dimmed: boolean): void => {
    if (thing.kind === 'empty') return;
    const s = scaleAt(depth);
    const cx = screenX(lane, depth);
    const base = screenY(depth);
    g.globalAlpha = (dimmed ? 0.3 : 1) * Math.min(1, Math.max(0, (bossDepth + 6 - depth) / 6));
    if (thing.kind === 'enemy') {
      // An alien pack: a blob with its number over it.
      g.fillStyle = '#5b2a2a';
      g.beginPath();
      g.ellipse(cx, base - 46 * s, 74 * s, 50 * s, 0, 0, Math.PI * 2);
      g.fill();
      badge(g, String(thing.value), cx, base - 118 * s, COLOR.alien, 46 * s);
    } else {
      // A gate: a panel across the lane with its operator on it.
      const w = LANE_W * s * 0.92;
      const h = 150 * s;
      roundRect(g, cx - w / 2, base - h, w, h, 14 * s);
      g.fillStyle = thingColor(thing);
      g.globalAlpha *= 0.9;
      g.fill();
      g.globalAlpha /= 0.9;
      text(g, thingLabel(thing), cx, base - h / 2, 70 * s, '#ffffff', 'center', 800);
    }
    g.globalAlpha = 1;
  };

  return {
    drag(px, _py, phase) {
      const state = ctx.state();
      if (state.status !== 'playing') return;
      if (phase === 'down') running = true; // the first touch starts the run
      target = (px - ctx.width / 2) / LANE_W + middle;
    },

    update(dt) {
      const state = ctx.state();
      if (!running || state.status !== 'playing') return;

      const [lo, hi] = allowed();
      const goal = Math.min(hi, Math.max(lo, target));
      const step = SLIDE * dt;
      x += Math.min(step, Math.max(-step, goal - x));
      x = Math.min(hi, Math.max(lo, x));

      travelled += SPEED * dt;
      const nextDepth = state.row < level.rows.length ? rowDepth(state.row) : bossDepth;
      if (travelled >= nextDepth) {
        const lane = Math.min(hi, Math.max(lo, Math.round(x)));
        ctx.dispatch(lane); // the rules run here and nowhere else
      }
    },

    applied(before, after) {
      const sx = ctx.width / 2 + (x - middle) * LANE_W;
      const sy = near() - 150;
      const delta = after.power - before.power;
      if (after.status === 'lost') {
        ctx.fx.float(sx, sy, 'KIA', COLOR.fatal, 64);
        ctx.fx.shake(20, 0.5);
        ctx.fx.burst(sx, near() - 40, COLOR.fatal, 18);
        return;
      }
      if (delta !== 0) ctx.fx.float(sx, sy, `${delta > 0 ? '+' : '−'}${Math.abs(delta)}`, delta > 0 ? COLOR.good : COLOR.trap, 52);
      if (delta > 0) ctx.fx.hitStop(0.04);
      if (after.status === 'won') {
        ctx.fx.shake(16, 0.5);
        ctx.fx.burst(sx, near() - 60, COLOR.boss, 26);
      }
    },

    draw(g) {
      const state = ctx.state();
      const half = level.lanes / 2;

      // Road: a trapezoid from the squad's feet to the horizon.
      const farS = scaleAt(60);
      g.fillStyle = '#141a22';
      g.beginPath();
      g.moveTo(ctx.width / 2 - half * LANE_W * 1.25, ctx.height);
      g.lineTo(ctx.width / 2 + half * LANE_W * 1.25, ctx.height);
      g.lineTo(ctx.width / 2 + half * LANE_W * farS, screenY(60));
      g.lineTo(ctx.width / 2 - half * LANE_W * farS, screenY(60));
      g.closePath();
      g.fill();

      // Lane lines and cross stripes that scroll toward the camera.
      g.strokeStyle = COLOR.line;
      for (let l = 0; l <= level.lanes; l++) {
        g.lineWidth = l === 0 || l === level.lanes ? 5 : 2;
        g.beginPath();
        g.moveTo(ctx.width / 2 + (l - half) * LANE_W * scaleAt(-1), screenY(-1));
        g.lineTo(ctx.width / 2 + (l - half) * LANE_W * farS, screenY(60));
        g.stroke();
      }
      g.lineWidth = 2;
      for (let k = 0; k < 16; k++) {
        const depth = k * 2 - (travelled % 2);
        if (depth < -1) continue;
        const s = scaleAt(depth);
        g.globalAlpha = Math.min(0.5, s);
        g.beginPath();
        g.moveTo(ctx.width / 2 - half * LANE_W * s, screenY(depth));
        g.lineTo(ctx.width / 2 + half * LANE_W * s, screenY(depth));
        g.stroke();
      }
      g.globalAlpha = 1;

      // Boss first (farthest), then rows far to near.
      const bossAhead = bossDepth - travelled;
      if (state.status !== 'won' && bossAhead > -1) {
        const s = scaleAt(bossAhead);
        const w = level.lanes * LANE_W * s * 0.96;
        const h = 240 * s;
        g.globalAlpha = Math.min(1, Math.max(0, (bossDepth + 6 - bossAhead) / 6));
        roundRect(g, ctx.width / 2 - w / 2, screenY(bossAhead) - h, w, h, 20 * s);
        g.fillStyle = '#3a1414';
        g.fill();
        text(g, 'BOSS', ctx.width / 2, screenY(bossAhead) - h * 0.72, 44 * s, COLOR.dim);
        badge(g, String(level.boss), ctx.width / 2, screenY(bossAhead) - h * 0.36, COLOR.boss, 78 * s);
        g.globalAlpha = 1;
      }
      const [lo, hi] = state.status === 'playing' ? allowed() : [0, level.lanes - 1];
      for (let row = level.rows.length - 1; row >= state.row; row--) {
        const depth = rowDepth(row) - travelled;
        if (depth < -0.8 || depth > 40) continue;
        const cells = level.rows[row] as Thing[];
        for (let lane = 0; lane < level.lanes; lane++) {
          // Lanes the squad cannot reach in time for the next row are dimmed.
          const outOfReach = row === state.row && running && (lane < lo || lane > hi);
          drawThing(g, cells[lane] as Thing, lane, depth, outOfReach);
        }
      }

      // The squad: followers behind the Marine, his Power over his head.
      if (state.status !== 'lost') {
        const sx = ctx.width / 2 + (x - middle) * LANE_W;
        const followers = Math.min(10, Math.floor(Math.log2(Math.max(2, state.power))));
        g.fillStyle = '#2f6fb3';
        for (let i = 0; i < followers; i++) {
          const fx = sx + ((i % 5) - 2) * 26;
          const fy = near() + 34 + Math.floor(i / 5) * 30;
          g.beginPath();
          g.arc(fx, fy, 13, 0, Math.PI * 2);
          g.fill();
        }
        marine(g, sx, near(), 70);
        badge(g, String(state.power), sx, near() - 118, COLOR.marine, 40);
      }

      // HUD
      text(g, 'POWER', 40, 128, 24, COLOR.dim, 'left');
      text(g, String(state.power), 40, 178, 72, COLOR.text, 'left', 800);
      const left = level.rows.length + 1 - state.row;
      text(g, state.status === 'playing' ? `${left} to go` : '', ctx.width - 40, 150, 28, COLOR.dim, 'right');
      if (!running && state.status === 'playing') {
        text(g, 'TOUCH TO RUN', ctx.width / 2, ctx.height - 96, 40, COLOR.text, 'center', 800);
      }
    },
  };
}
