/**
 * The canvas: sizing, the design coordinate space and touch input.
 *
 * Every view draws in a design space 720 units wide. The height is 1280 on a
 * 9:16 screen and grows up to 1600 on taller phones, so a tall phone gets
 * more playfield, not black bars. Wider screens (desktop) are letterboxed.
 *
 * Touch first: one finger does everything. A touch that barely moves is a
 * tap; every touch is also reported as a drag so a runner can steer.
 */
import { COLOR } from './paint';

export const DESIGN_W = 720;
const MIN_H = 1280;
const MAX_H = 1600;
const MAX_DPR = 2;
const TAP_SLOP = 24;
const TAP_MS = 600;

export interface StageInput {
  tap(x: number, y: number): void;
  drag(x: number, y: number, phase: 'down' | 'move' | 'up'): void;
}

export class Stage {
  readonly g: CanvasRenderingContext2D;
  readonly W = DESIGN_W;
  H = MIN_H;
  private scale = 1;
  private offX = 0;
  private offY = 0;
  private dpr = 1;

  constructor(
    readonly canvas: HTMLCanvasElement,
    input: StageInput,
  ) {
    const g = canvas.getContext('2d', { alpha: false });
    if (!g) throw new Error('Canvas 2D is not available.');
    this.g = g;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => this.resize());

    let downX = 0;
    let downY = 0;
    let downAt = 0;
    let active = -1;
    canvas.addEventListener('pointerdown', (event) => {
      if (active !== -1) return; // one finger does everything
      active = event.pointerId;
      canvas.setPointerCapture(event.pointerId);
      const [x, y] = this.toDesign(event.clientX, event.clientY);
      downX = x;
      downY = y;
      downAt = event.timeStamp;
      input.drag(x, y, 'down');
      event.preventDefault();
    });
    canvas.addEventListener('pointermove', (event) => {
      if (event.pointerId !== active) return;
      const [x, y] = this.toDesign(event.clientX, event.clientY);
      input.drag(x, y, 'move');
    });
    const end = (event: PointerEvent): void => {
      if (event.pointerId !== active) return;
      active = -1;
      const [x, y] = this.toDesign(event.clientX, event.clientY);
      input.drag(x, y, 'up');
      const moved = Math.hypot(x - downX, y - downY);
      if (event.type === 'pointerup' && moved < TAP_SLOP && event.timeStamp - downAt < TAP_MS) input.tap(x, y);
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  resize(): void {
    const cssW = Math.max(1, window.innerWidth);
    const cssH = Math.max(1, window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);
    this.H = Math.min(MAX_H, Math.max(MIN_H, Math.round((DESIGN_W * cssH) / cssW)));
    this.scale = Math.min(cssW / DESIGN_W, cssH / this.H);
    this.offX = (cssW - DESIGN_W * this.scale) / 2;
    this.offY = (cssH - this.H * this.scale) / 2;
  }

  toDesign(clientX: number, clientY: number): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    return [(clientX - rect.left - this.offX) / this.scale, (clientY - rect.top - this.offY) / this.scale];
  }

  /** Clears the frame and sets the transform so drawing happens in design units. */
  begin(shakeX: number, shakeY: number): void {
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = COLOR.bg;
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const s = this.dpr * this.scale;
    g.setTransform(s, 0, 0, s, this.dpr * (this.offX + shakeX * this.scale), this.dpr * (this.offY + shakeY * this.scale));
  }
}
