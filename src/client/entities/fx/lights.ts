import { Color, PointLight, type Scene } from 'three';
import type { Quality } from '../../contracts';

/** Każde światło liczy się w każdym pikselu, także zgaszone. */
const COUNT: Record<Quality, number> = { low: 0, medium: 0, high: 3 };

/** Liczba świateł zmienia się tylko z jakością: każda zmiana przekompilowuje wszystkie shadery. */
export class FlashLights {
  private lights: PointLight[] = [];
  private t: number[] = [];
  private life: number[] = [];
  private power: number[] = [];
  constructor(private scene: Scene, q: Quality) { this.setQuality(q); }
  setQuality(q: Quality): void {
    if (this.lights.length === COUNT[q]) return;
    this.dispose();
    this.lights = []; this.t = []; this.life = []; this.power = [];
    for (let i = 0; i < COUNT[q]; i++) {
      const l = new PointLight(0xffb060, 0, 9, 1.6);
      l.position.set(0, -50, 0);
      this.scene.add(l);
      this.lights.push(l); this.t.push(1); this.life.push(1); this.power.push(0);
    }
  }
  flash(c: Color, x: number, y: number, z: number, power: number, life: number, dist = 9): void {
    if (this.lights.length === 0) return;
    let k = 0, best = Infinity;
    for (let i = 0; i < this.lights.length; i++) {
      const now = this.lights[i].intensity;
      if (now < best) { best = now; k = i; }
    }
    // Słabszy błysk nie zabiera światła silniejszemu
    if (best > power) return;
    const l = this.lights[k];
    l.color.copy(c); l.position.set(x, y, z); l.distance = dist; l.intensity = power;
    this.t[k] = 0; this.life[k] = life; this.power[k] = power;
  }
  update(dt: number): void {
    for (let i = 0; i < this.lights.length; i++) {
      if (this.t[i] >= 1) { this.lights[i].intensity = 0; continue; }
      this.t[i] = Math.min(1, this.t[i] + dt / this.life[i]);
      this.lights[i].intensity = this.power[i] * (1 - this.t[i]) ** 2;
    }
  }
  clear(): void { this.t.fill(1); this.update(0); }
  dispose(): void { for (const l of this.lights) { this.scene.remove(l); l.dispose(); } }
}
