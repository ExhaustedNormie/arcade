/**
 * Tower Raid view: placeholder shapes, tap to preview, tap again to go.
 *
 * Everything here is presentation. The frontier, the preview numbers, the
 * walk path and the result of a move all come from rules.ts; this file only
 * decides where things are drawn and when the move is dispatched (on arrival).
 * The layout is driven by each room's cell, so the art pass (W3-2) replaces
 * the drawing code and nothing else.
 */
import { COLOR, badge, marine, roundRect, text, thingColor } from '../../shell/paint';
import type { MechanicView, ViewContext } from '../../shell/view';
import { legalMoves, pathTo, preview, roomLabel, thingOf, type Room, type TowerLevel, type TowerState } from './rules';

const CELL_W = 208;
const CELL_H = 168;
const ROOM_W = 176;
const ROOM_H = 118;
const HOP_SECONDS = 0.11;
const HUD_BOTTOM = 250;
const FOOTER = 60;

export function createTowerView(ctx: ViewContext<TowerLevel, TowerState, number>): MechanicView<TowerState, number> {
  const level = ctx.level;
  let columns = 1;
  let tiers = 1;
  for (const room of level.rooms) {
    if (room.cell[0] + 1 > columns) columns = room.cell[0] + 1;
    if (room.cell[1] + 1 > tiers) tiers = room.cell[1] + 1;
  }

  /** Center of a room in design coordinates. The tower is centered between the HUD and the footer. */
  const center = (index: number): [number, number] => {
    const room = level.rooms[index] as Room;
    const left = (ctx.width - columns * CELL_W) / 2;
    const floor = (HUD_BOTTOM + ctx.height - FOOTER) / 2 + ((tiers - 1) * CELL_H) / 2;
    return [left + room.cell[0] * CELL_W + CELL_W / 2, floor - room.cell[1] * CELL_H];
  };

  /** Room whose preview is showing, or -1. */
  let selected = -1;
  /** Rooms still to walk through; the last one is the room to enter. */
  let walk: number[] = [];
  /** Room the marker is leaving on the current hop. */
  let walkFrom = level.start;
  let hop = 0;
  let [markerX, markerY] = center(level.start);

  const roomAt = (x: number, y: number): number => {
    for (let i = 0; i < level.rooms.length; i++) {
      const [cx, cy] = center(i);
      if (Math.abs(x - cx) <= CELL_W / 2 - 4 && Math.abs(y - cy) <= CELL_H / 2 - 4) return i;
    }
    return -1;
  };

  return {
    tap(x, y) {
      const state = ctx.state();
      if (state.status !== 'playing' || walk.length > 0) return;
      const room = roomAt(x, y);
      if (room === -1 || !legalMoves(level, state).includes(room)) {
        selected = -1;
        return;
      }
      if (selected !== room) {
        selected = room; // first tap shows what would happen
        return;
      }
      selected = -1; // second tap commits
      walk = pathTo(level, state, room);
      walkFrom = state.at;
      hop = 0;
    },

    update(dt) {
      const state = ctx.state();
      if (walk.length === 0) {
        // A Marine who died at a door stays there; otherwise he stands in his room.
        if (state.status !== 'lost') [markerX, markerY] = center(state.at);
        return;
      }
      hop += dt / HOP_SECONDS;
      const [fromX, fromY] = center(walkFrom);
      const [toX, toY] = center(walk[0] as number);
      // Stop short of the room being entered, so the fight happens at its door.
      const reach = walk.length === 1 ? 0.66 : 1;
      const t = Math.min(1, hop) * reach;
      markerX = fromX + (toX - fromX) * t;
      markerY = fromY + (toY - fromY) * t;
      if (hop < 1) return;
      hop = 0;
      const arrived = walk.shift() as number;
      if (walk.length > 0) walkFrom = arrived; // passing through a cleared room
      else ctx.dispatch(arrived); // the rules run here and nowhere else
    },

    applied(before, after, room) {
      const [x, y] = center(room);
      const target = level.rooms[room] as Room;
      if (after.status === 'lost' && after.entered === before.entered) {
        ctx.fx.float(x, y - 40, 'KIA', COLOR.fatal, 60);
        ctx.fx.shake(18, 0.45);
        ctx.fx.burst(x, y, COLOR.fatal, 16);
        return;
      }
      const delta = after.power - before.power;
      if (delta !== 0) ctx.fx.float(x, y - 40, `${delta > 0 ? '+' : '−'}${Math.abs(delta)}`, delta > 0 ? COLOR.good : COLOR.trap);
      else if (target.kind === 'KEY') ctx.fx.float(x, y - 40, 'KEY', COLOR.key);
      else if (target.kind === 'ARMOR') ctx.fx.float(x, y - 40, 'ARMOR', COLOR.armor);
      else if (target.kind === 'DOOR') ctx.fx.float(x, y - 40, 'OPEN', COLOR.door);
      if (target.kind === 'ENEMY') {
        ctx.fx.hitStop(0.06);
        ctx.fx.burst(x, y, COLOR.alien, 8);
      }
      if (target.kind === 'BOSS') {
        ctx.fx.hitStop(0.12);
        ctx.fx.shake(14, 0.5);
        ctx.fx.burst(x, y, COLOR.boss, 24);
      }
      if (after.status === 'lost') ctx.fx.float(ctx.width / 2, ctx.height / 2, 'STRANDED', COLOR.fatal, 56);
    },

    draw(g, time) {
      const state = ctx.state();
      const open = legalMoves(level, state);

      // Links first, so rooms sit on top of them. A one-way drop is dashed.
      g.lineWidth = 10;
      g.lineCap = 'round';
      g.strokeStyle = COLOR.line;
      for (const edge of level.edges) {
        const [ax, ay] = center(edge[0]);
        const [bx, by] = center(edge[1]);
        g.setLineDash(edge.length === 3 ? [6, 16] : []);
        g.beginPath();
        g.moveTo(ax, ay);
        g.lineTo(bx, by);
        g.stroke();
      }
      g.setLineDash([]);

      for (let i = 0; i < level.rooms.length; i++) {
        const room = level.rooms[i] as Room;
        const [cx, cy] = center(i);
        const entered = (state.entered & (1 << i)) !== 0;
        const isOpen = open.includes(i);

        roundRect(g, cx - ROOM_W / 2, cy - ROOM_H / 2, ROOM_W, ROOM_H, 18);
        g.fillStyle = entered ? COLOR.bg : isOpen ? COLOR.panelLit : COLOR.panel;
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = COLOR.line;
        if (isOpen) {
          // Green outline: safe to enter now. Red outline: entering kills.
          g.strokeStyle = preview(level, state, i).dies ? COLOR.fatal : COLOR.safe;
          g.lineWidth = i === selected ? 8 : 4 + Math.sin(time * 5) * 1.2;
        }
        g.stroke();
        if (entered) continue;

        const label = roomLabel(room);
        if (room.kind === 'BOSS') {
          text(g, 'BOSS', cx, cy - 32, 24, COLOR.dim);
          badge(g, String(room.value), cx, cy + 14, COLOR.boss, 40);
        } else if (room.kind === 'ENEMY') {
          badge(g, label, cx, cy, COLOR.alien, 38);
        } else if (room.kind === 'KEY' || room.kind === 'DOOR') {
          text(g, label, cx, cy, 34, room.kind === 'KEY' ? COLOR.key : COLOR.door);
        } else if (room.kind === 'ARMOR') {
          text(g, 'ARMOR', cx, cy, 30, COLOR.armor);
        } else if (label !== '') {
          text(g, label, cx, cy, 48, thingColor(thingOf(room)), 'center', 800);
        }
      }

      // What the selected room would do, shown before the Marine moves.
      if (selected !== -1 && open.includes(selected)) {
        const [cx, cy] = center(selected);
        const result = preview(level, state, selected);
        const line = result.dies ? 'DIES' : result.power === state.power ? 'tap again' : `${state.power} → ${result.power}`;
        roundRect(g, cx - 105, cy - ROOM_H / 2 - 58, 210, 46, 12);
        g.fillStyle = result.dies ? COLOR.fatal : COLOR.text;
        g.fill();
        text(g, line, cx, cy - ROOM_H / 2 - 34, 28, COLOR.bg, 'center', 800);
      }

      marine(g, markerX, markerY + 36, 54);
      badge(g, String(state.power), markerX, markerY - 44, COLOR.marine, 30);

      // HUD
      text(g, 'POWER', 40, 128, 24, COLOR.dim, 'left');
      text(g, String(state.power), 40, 178, 72, COLOR.text, 'left', 800);
      let hudX = ctx.width - 40;
      if (state.armor > 0) {
        text(g, `ARMOR ×${state.armor}`, hudX, 150, 28, COLOR.armor, 'right');
        hudX -= 190;
      }
      const holdsKey = level.rooms.some((room, i) => room.kind === 'KEY' && (state.entered & (1 << i)) !== 0);
      if (holdsKey) text(g, 'KEY', hudX, 150, 28, COLOR.key, 'right');
    },
  };
}
