/**
 * Juice shared by every mechanic: floating numbers, screen shake, hit-stop
 * and particle bursts. Presentation only, so Math.random is fine here.
 *
 * Budget rule: an effect may never delay or change a rule. Hit-stop slows the
 * view's clock; the logic has already resolved the action before it plays.
 */
import { text } from './paint';

interface Floater {
  x: number;
  y: number;
  value: string;
  color: string;
  size: number;
  age: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  age: number;
  life: number;
}

export class Fx {
  private floaters: Floater[] = [];
  private sparks: Spark[] = [];
  private shakeLeft = 0;
  private shakeTotal = 0;
  private shakeAmp = 0;
  private stopLeft = 0;

  /** A number that pops and drifts up: "+23", "−39", "KIA". */
  float(x: number, y: number, value: string, color: string, size = 44): void {
    this.floaters.push({ x, y, value, color, size, age: 0 });
  }

  shake(amplitude: number, seconds: number): void {
    this.shakeAmp = amplitude;
    this.shakeLeft = seconds;
    this.shakeTotal = seconds;
  }

  /** Freezes the view for a few frames so a hit lands. */
  hitStop(seconds: number): void {
    this.stopLeft = Math.max(this.stopLeft, seconds);
  }

  burst(x: number, y: number, color: string, count = 10): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * 260;
      this.sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 120, color, age: 0, life: 0.35 + Math.random() * 0.3 });
    }
  }

  /** Advances the effects and returns the time the view should advance by (0 during hit-stop). */
  update(dt: number): number {
    for (const f of this.floaters) f.age += dt;
    this.floaters = this.floaters.filter((f) => f.age < 0.9);
    for (const s of this.sparks) {
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 900 * dt;
    }
    this.sparks = this.sparks.filter((s) => s.age < s.life);
    if (this.shakeLeft > 0) this.shakeLeft -= dt;
    if (this.stopLeft > 0) {
      this.stopLeft -= dt;
      return 0;
    }
    return dt;
  }

  /** Current shake offset in design pixels. */
  offset(): [number, number] {
    if (this.shakeLeft <= 0 || this.shakeTotal <= 0) return [0, 0];
    const strength = this.shakeAmp * (this.shakeLeft / this.shakeTotal);
    return [(Math.random() * 2 - 1) * strength, (Math.random() * 2 - 1) * strength];
  }

  draw(g: CanvasRenderingContext2D): void {
    for (const s of this.sparks) {
      g.globalAlpha = 1 - s.age / s.life;
      g.fillStyle = s.color;
      g.fillRect(s.x - 4, s.y - 4, 8, 8);
    }
    for (const f of this.floaters) {
      const t = f.age / 0.9;
      const pop = t < 0.15 ? 0.6 + (t / 0.15) * 0.6 : 1.2 - Math.min(1, (t - 0.15) / 0.2) * 0.2;
      g.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      text(g, f.value, f.x, f.y - t * 90, f.size * pop, f.color, 'center', 800);
    }
    g.globalAlpha = 1;
  }
}
