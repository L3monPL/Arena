import { Color } from 'three';
import { WEAPONS } from '../../../shared/config';
import type { WeaponId } from '../../../shared/types';
import { F } from './atlas';
import { Mode, type SpriteBatch } from './sprites';
import { drawTrail, TRAIL_LIFE } from './trails';

interface Look { w: number; len: number; c: Color; core: Color }
const WHITE = new Color(0xffffff);
/** Kolor wiązki rozpoznaje broń z daleka; błyski luf i trafienia biorą go stąd. */
export const LASER: Record<WeaponId, Look> = {
  blaster: { w: 0.13, len: 1.5, c: new Color(0x18c8ff), core: WHITE },
  scatter: { w: 0.15, len: 0.6, c: new Color(0xff2fb4), core: new Color(0xffe0f4) },
  rifle: { w: 0.12, len: 3.4, c: new Color(0x4dff5e), core: WHITE },
  lance: { w: 0.24, len: 13, c: new Color(0x8f5cff), core: WHITE },
  rotary: { w: 0.11, len: 1.2, c: new Color(0xff7a1c), core: new Color(0xfff0d8) },
  saber: { w: 0, len: 0, c: new Color(0x35e0ff), core: WHITE },
};
interface Tracer { id: number; on: boolean; w: WeaponId; x: number; y: number; z: number; dx: number; dz: number; head: number; end: number; done: boolean; drop: number; trail: number; /** Wiązka jeszcze leci albo dogrywa ogon. */ beam: boolean; /** Sekundy od końca lotu. */ since: number }

/** Pociski liczone lokalnie z `shot`; `impact` tylko skraca tor. */
export class Tracers {
  private list: Tracer[] = [];
  private next = 0;
  private time = 0;
  constructor(max = 256) {
    for (let i = 0; i < max; i++) this.list.push({ id: -1, on: false, w: 'blaster', x: 0, y: 0, z: 0, dx: 0, dz: 0, head: 0, end: 0, done: false, drop: 0, trail: 0, beam: false, since: 0 });
  }
  fire(id: number, w: WeaponId, x: number, y: number, z: number, angle: number, trail = 0): void {
    const t = this.list[this.next];
    this.next = (this.next + 1) % this.list.length;
    t.id = id; t.on = true; t.w = w; t.x = x; t.y = y; t.z = z; t.dx = Math.cos(angle); t.dz = Math.sin(angle);
    t.head = 0; t.end = WEAPONS[w].range; t.done = false; t.drop = 0; t.trail = trail; t.beam = true; t.since = 0;
  }
  /** Zwraca pocisk (kierunek dla odprysków) albo null, gdy go nie znamy. */
  impact(id: number, x: number, z: number): Readonly<Tracer> | null {
    for (const t of this.list) {
      if (!t.on || t.id !== id) continue;
      t.end = Math.max(0.05, (x - t.x) * t.dx + (z - t.z) * t.dz);
      // Trafienie z bliska przychodzi w tej samej klatce co strzał: smuga i tak ma mignąć
      t.head = t.end; t.done = true; t.drop = 0;
      return t;
    }
    return null;
  }
  seen(id: number): Readonly<Tracer> | undefined { return this.list.find((t) => t.on && t.id === id); }
  /** Miecz odbił strzał: wiązka znika od razu, a wybrana smuga tylko dogasa. */
  kill(id: number): Readonly<Tracer> | null {
    for (const t of this.list) if (t.on && t.id === id) { t.beam = false; t.done = true; return t; }
    return null;
  }
  update(dt: number, out: SpriteBatch): void {
    this.time += dt;
    for (const t of this.list) {
      if (!t.on) continue;
      const def = WEAPONS[t.w], l = LASER[t.w];
      if (t.done) t.since += dt;
      if (t.beam) this.fly(t, l, def.speed, dt, out);
      if (t.trail) drawTrail(t.trail, t, l.w, def.speed, l.c, this.time, out);
      if (!t.beam && (!t.trail || t.since >= TRAIL_LIFE)) t.on = false;
    }
  }
  private fly(t: Tracer, l: Look, speed: number, dt: number, out: SpriteBatch): void {
    const tail0 = Math.max(0, t.head - l.len);
    if (t.done) t.drop += speed * dt; else { t.head = Math.min(t.end, t.head + speed * dt); t.drop = 0; }
    const tail = t.done ? tail0 + t.drop : Math.max(0, t.head - l.len);
    if (tail >= t.head && (t.done || t.head >= t.end)) { t.beam = false; t.done = true; return; }
    if (!t.done && t.head >= t.end) { t.done = true; t.drop = 0; }
    const n = t.head - tail;
    if (n > 0.01) this.draw(t, l, tail, n, t.done ? 1 : Math.min(1, (t.end - t.head) / 2 + 0.5), out);
  }
  /** Wiązka: równa na całej długości, z białym rdzeniem i szeroką poświatą, bez ogona jak u pocisku. */
  private draw(t: Tracer, l: Look, tail: number, n: number, fade: number, out: SpriteBatch): void {
    const x = t.x + t.dx * tail, z = t.z + t.dz * tail, ax = t.dx * n, az = t.dz * n, pad = 0.35;
    out.push(x - t.dx * pad, t.y, z - t.dz * pad, l.w * 6.5, 0, F.glow, l.c, 0.7 * fade, 0.85, Mode.Axis, t.dx * (n + pad * 2), 0, t.dz * (n + pad * 2), 1.4);
    out.push(x, t.y, z, l.w * 1.8, 0, F.laser, l.c, fade, 0.25, Mode.Axis, ax, 0, az, 1.25);
    out.push(x, t.y, z, l.w * 0.55, 0, F.laser, l.core, fade, 0.3, Mode.Axis, ax, 0, az, 1.8);
  }
  clear(): void { for (const t of this.list) t.on = false; }
}
