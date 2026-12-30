import { Color } from 'three';
import { Mode, type SpriteBatch } from './sprites';

interface Decal { x: number; z: number; size: number; rot: number; frame: number; c: Color; a: number; life: number; age: number }

/** Ślady na ziemi w buforze cyklicznym: najstarszy ustępuje nowemu. */
export class Decals {
  private list: Decal[] = [];
  private next = 0;
  limit: number;
  constructor(max: number) {
    this.limit = max;
    for (let i = 0; i < max; i++) this.list.push({ x: 0, z: 0, size: 0, rot: 0, frame: 0, c: new Color(), a: 0, life: 0, age: 1 });
  }
  add(frame: number, c: Color, x: number, z: number, size: number, alpha: number, life: number, rot = Math.random() * 6.283): void {
    const d = this.list[this.next];
    this.next = (this.next + 1) % this.limit;
    d.frame = frame; d.c.copy(c); d.x = x; d.z = z; d.size = size; d.a = alpha; d.life = life; d.age = 0; d.rot = rot;
  }
  setLimit(l: number): void { this.limit = Math.min(l, this.list.length); this.next = 0; }
  update(dt: number, out: SpriteBatch): void {
    for (const d of this.list) {
      if (d.age >= d.life) continue;
      d.age += dt;
      const t = d.age / d.life;
      out.push(d.x, 0.015, d.z, d.size, d.rot, d.frame, d.c, d.a * Math.min(1, (1 - t) * 2.5), 0, Mode.Flat);
    }
  }
  clear(): void { for (const d of this.list) d.age = d.life; }
}
