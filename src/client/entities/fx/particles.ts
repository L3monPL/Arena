import { Color } from 'three';
import { lerp } from '../math';
import { Mode, type SpriteBatch } from './sprites';

export interface Preset {
  frame: number;
  life: number;
  size: [number, number];
  color: [Color, Color];
  alpha: number;
  add: number;
  drag?: number;
  grav?: number;
  spin?: number;
  /** Czas (s), za który smuga ciągnie się za cząstką; > 0 włącza tryb osi. */
  stretch?: number;
  flat?: boolean;
  gain?: number;
  /** Ułamek życia na narastanie. */
  fadeIn?: number;
}
const N = 9;
const tmp = new Color();

/** Pula cząsteczek w tablicach; martwa zamienia się z ostatnią. */
export class Particles {
  private d: Float32Array;
  private presets: Preset[];
  private n = 0;
  limit: number;
  constructor(private max: number) {
    this.d = new Float32Array(max * N);
    this.presets = new Array<Preset>(max);
    this.limit = max;
  }
  setLimit(l: number): void { this.limit = Math.min(l, this.max); this.n = Math.min(this.n, this.limit); }
  emit(p: Preset, x: number, y: number, z: number, vx: number, vy: number, vz: number, scale = 1): void {
    if (this.n >= this.limit) return;
    const d = this.d, k = this.n++;
    let i = k * N;
    this.presets[k] = p;
    d[i++] = x; d[i++] = y; d[i++] = z; d[i++] = vx; d[i++] = vy; d[i++] = vz;
    d[i++] = 0; d[i++] = scale * (0.8 + Math.random() * 0.4); d[i] = Math.random() * 6.283;
  }
  update(dt: number, out: SpriteBatch): void {
    const d = this.d;
    for (let k = 0; k < this.n; k++) {
      let i = k * N;
      const p = this.presets[k];
      const t = (d[i + 6] += dt / (p.life * (0.75 + (d[i + 8] % 1) * 0.5)));
      if (t >= 1) {
        const last = --this.n;
        if (last !== k) { d.copyWithin(i, last * N, last * N + N); this.presets[k] = this.presets[last]; k--; }
        continue;
      }
      const f = Math.exp(-(p.drag ?? 0) * dt);
      d[i + 3] *= f; d[i + 4] = d[i + 4] * f - (p.grav ?? 0) * dt; d[i + 5] *= f;
      d[i] += d[i + 3] * dt; d[i + 1] += d[i + 4] * dt; d[i + 2] += d[i + 5] * dt;
      if (d[i + 1] < 0.03 && (p.grav ?? 0) > 0) { d[i + 1] = 0.03; d[i + 4] *= -0.35; d[i + 3] *= 0.6; d[i + 5] *= 0.6; }
      const ease = 1 - (1 - t) * (1 - t);
      const size = lerp(p.size[0], p.size[1], ease) * d[i + 7];
      const fi = p.fadeIn ?? 0.04;
      const a = p.alpha * (t < fi ? t / fi : 1 - ((t - fi) / (1 - fi)) ** 1.6);
      tmp.copy(p.color[0]).lerp(p.color[1], t);
      if (p.stretch) out.push(d[i], d[i + 1], d[i + 2], size, 0, p.frame, tmp, a, p.add, Mode.Axis, -d[i + 3] * p.stretch, -d[i + 4] * p.stretch, -d[i + 5] * p.stretch, p.gain);
      else out.push(d[i], d[i + 1], d[i + 2], size, d[i + 8] + (p.spin ?? 0) * t, p.frame, tmp, a, p.add, p.flat ? Mode.Flat : Mode.Billboard, 0, 0, 0, p.gain);
    }
  }
  clear(): void { this.n = 0; }
  get count(): number { return this.n; }
}
