import { Color } from 'three';
import { rand } from '../math';
import { F } from './atlas';
import { Mode, type SpriteBatch } from './sprites';

const MAX = 10, POINTS = 9;
const CORE = new Color(0xe9fcff), GLOW = new Color(0x7a5cff);

interface Bolt { n: number; p: Float32Array; age: number; life: number }

/** Wyładowania burzy jonowej: łamane iskry pełznące nad ziemią, rysowane w partii sprite'ów (bez osobnego wywołania). */
export class Bolts {
  private list: Bolt[] = [];
  private next = 0;
  constructor() { for (let i = 0; i < MAX; i++) this.list.push({ n: 0, p: new Float32Array(POINTS * 3), age: 1, life: 1 }); }

  add(x: number, z: number, angle: number, length: number): void {
    const n = POINTS - 1, dx = Math.cos(angle), dz = Math.sin(angle);
    this.path(POINTS, (i) => {
      const k = (i / n - 0.5) * length, side = i === 0 || i === n ? 0 : rand(-0.09, 0.09) * length;
      return [x + dx * k - dz * side, 0.25 + Math.sin((i / n) * Math.PI) * rand(0.2, 1.1), z + dz * k + dx * side];
    });
    // Krótka odnoga ze środka
    const b = this.list[(this.next + MAX - 1) % MAX], at = 3 * (2 + Math.floor(rand(0, 4))), ox = b.p[at], oy = b.p[at + 1], oz = b.p[at + 2];
    const a = angle + (Math.random() < 0.5 ? -1 : 1) * rand(0.6, 1.1), cx = Math.cos(a), cz = Math.sin(a);
    this.path(5, (i) => [ox + cx * i * length * 0.09 + (i ? rand(-0.25, 0.25) : 0), oy * (1 - i / 5) + 0.05, oz + cz * i * length * 0.09 + (i ? rand(-0.25, 0.25) : 0)]);
  }
  private path(n: number, at: (i: number) => [number, number, number]): void {
    const b = this.list[this.next];
    this.next = (this.next + 1) % MAX;
    b.n = n; b.age = 0; b.life = rand(0.2, 0.38);
    for (let i = 0; i < n; i++) b.p.set(at(i), i * 3);
  }
  update(dt: number, out: SpriteBatch): void {
    for (const b of this.list) {
      if (b.age >= b.life) continue;
      b.age += dt;
      const t = Math.min(1, b.age / b.life), a = (1 - t) ** 1.5, p = b.p;
      for (let i = 0; i < b.n - 1; i++) {
        const k = i * 3, x = p[k], y = p[k + 1], z = p[k + 2], dx = p[k + 3] - x, dy = p[k + 4] - y, dz = p[k + 5] - z;
        out.push(x, y, z, 0.55, 0, F.glow, GLOW, a * 0.8, 0.9, Mode.Axis, dx, dy, dz, 1.6);
        out.push(x, y, z, 0.13, 0, F.laser, CORE, a, 0.6, Mode.Axis, dx, dy, dz, 1.8);
      }
    }
  }
  clear(): void { for (const b of this.list) b.age = b.life; }
}
