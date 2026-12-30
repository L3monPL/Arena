import { Color, Vector3 } from 'three';
import { DROP } from '../../../shared/config';
import { pushOut } from '../../../shared/movement';
import type { GameMap } from '../../../shared/types';
import { clamp, rand, smooth, TAU } from '../math';
import { F } from './atlas';
import type { Effects } from './effects';
import type { Preset } from './particles';
import { Mode } from './sprites';

const CYAN = new Color(0x35e0ff), CORE = new Color(0xe9fcff), DEEP = new Color(0x2a5cff), BLACK = new Color(0x05030c);
const PDUST = new Color(0x8f82c8), PDUST2 = new Color(0x5a4a86);

const TRAIL: Preset = { frame: F.glow, life: 0.7, size: [0.34, 0.1], color: [CYAN, DEEP], alpha: 0.55, add: 1, drag: 1.5, gain: 1.3 };
const EXHAUST: Preset = { frame: F.puff, life: 0.8, size: [0.2, 0.95], color: [CORE, PDUST2], alpha: 0.3, add: 0.25, drag: 3, spin: 0.8 };
const FLASH: Preset = { frame: F.glow, life: 0.22, size: [2.5, 5.5], color: [CORE, CYAN], alpha: 0.75, add: 1, gain: 1.4 };
const GUST: Preset = { frame: F.puff, life: 0.55, size: [0.4, 1.7], color: [CORE, PDUST], alpha: 0.4, add: 0.2, drag: 3.5, spin: 0.8 };
const GUST_RING: Preset = { frame: F.ring, life: 0.4, size: [0.8, 5], color: [CORE, CYAN], alpha: 0.8, add: 0.8, flat: true };
const LAND_DUST: Preset = { frame: F.puff, life: 0.9, size: [0.45, 1.8], color: [PDUST, PDUST2], alpha: 0.6, add: 0, drag: 3.4, grav: -0.25, spin: 0.6 };
const LAND_RING: Preset = { frame: F.ring, life: 0.42, size: [0.8, 6], color: [CORE, CYAN], alpha: 0.85, add: 0.7, flat: true };

const at = new Vector3(), dir = new Vector3();
type Nozzle = (side: number, at: Vector3, dir: Vector3) => void;

/** Błysk i podmuch pod rampą promu. */
export function leapFx(fx: Effects, x: number, y: number, z: number): void {
  const p = fx.particles;
  p.emit(FLASH, x, y + 1, z, 0, 0, 0);
  p.emit(GUST_RING, x, y + 0.6, z, 0, -2, 0);
  for (let i = fx.count(9); i > 0; i--) { const a = rand(0, TAU), v = rand(2, 7); p.emit(GUST, x, y + rand(0.4, 1.4), z, Math.cos(a) * v, rand(-2, 0.5), Math.sin(a) * v); }
}
/** Obłok pyłu rozchodzący się po ziemi i pierścień fali. */
export function landFx(fx: Effects, x: number, z: number): void {
  const p = fx.particles, n = fx.count(16);
  p.emit(LAND_RING, x, 0.07, z, 0, 0, 0);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rand(-0.15, 0.15), v = rand(4.5, 8); p.emit(LAND_DUST, x + Math.cos(a) * 0.4, 0.2, z + Math.sin(a) * 0.4, Math.cos(a) * v, rand(0, 0.7), Math.sin(a) * v); }
  fx.glints(x, 0.2, z, CYAN, 6);
  fx.decals.add(F.scuff, BLACK, x, z, 1.5, 0.35, 9);
  fx.lights.flash(CYAN, x, 1.2, z, 16, 0.3, 8);
}

/** Płomienie z dwóch dysz; k = siła ciągu, a = widoczność postaci. */
export function jetFx(fx: Effects, nozzle: Nozzle, k: number, a: number, time: number, trail: boolean): void {
  const flick = 1 + 0.12 * Math.sin(time * 61) + 0.08 * Math.sin(time * 37), len = (0.3 + 1.5 * k) * flick, glow = 0.35 + 0.65 * k;
  for (const s of [1, -1]) {
    nozzle(s, at, dir);
    fx.air.push(at.x, at.y, at.z, 0.26 + 0.2 * k, 0, F.beam, CYAN, glow * a, 0.9, Mode.Axis, dir.x * len, dir.y * len, dir.z * len, 1.8);
    fx.air.push(at.x, at.y, at.z, 0.12 + 0.1 * k, 0, F.beam, CORE, glow * a, 0.9, Mode.Axis, dir.x * len * 0.6, dir.y * len * 0.6, dir.z * len * 0.6, 2.2);
    fx.air.push(at.x, at.y, at.z, 0.45 + 0.75 * k * flick, 0, F.glow, CYAN, 0.55 * glow * a, 1, Mode.Billboard, 0, 0, 0, 1.4);
    if (!trail) continue;
    fx.particles.emit(TRAIL, at.x, at.y, at.z, dir.x * 2, dir.y * 2, dir.z * 2, 0.6 + 0.8 * k);
    // Tuż nad ziemią kłęby wchodziłyby pod grunt
    if (k > 0.4 && at.y > 2.2) fx.particles.emit(EXHAUST, at.x + dir.x * len * 0.7, at.y + dir.y * len * 0.7, at.z + dir.z * len * 0.7, dir.x * 5 + rand(-0.6, 0.6), dir.y * 5, dir.z * 5 + rand(-0.6, 0.6));
  }
}

/** Cienie i znacznik miejsca lądowania; leżą na dachu, jeśli gracz jest nad budynkiem. */
export class LandingMarks {
  constructor(private map: GameMap) {}

  private floor(x: number, z: number, y: number): number {
    let top = 0;
    for (const o of this.map.obstacles) if (o.height > top && o.height <= y && pushOut(x, z, 0.1, o)) top = o.height;
    return top;
  }
  shadow(fx: Effects, x: number, y: number, z: number, a: number): void {
    const k = clamp(y / DROP.shipY, 0, 1);
    fx.ground.push(x, this.floor(x, z, y) + 0.04, z, 1.5 + 1.6 * k, 0, F.scorch, BLACK, a * smooth(0, 1.2, y) * (0.75 - 0.35 * k), 0, Mode.Flat);
  }
  /** Pierścień na ziemi i cienka linia w dół; z wysoka większe, żeby było je widać. */
  target(fx: Effects, x: number, y: number, z: number, c: Color, a: number, time: number): void {
    const g = this.floor(x, z, y) + 0.08, h = y - g, k = clamp(h / DROP.shipY, 0, 1), on = a * smooth(0.2, 2.5, h);
    const size = 2 + 4 * k, wave = (time * 0.9) % 1;
    fx.ground.push(x, g, z, size, time * 0.8, F.selfRing, c, 0.95 * on, 0.3, Mode.Flat, 0, 0, 0, 1.3);
    fx.ground.push(x, g, z, size * (1.9 - 0.9 * wave), 0, F.ring, c, 0.6 * wave * on, 0.6, Mode.Flat);
    fx.ground.push(x, g, z, size * 0.3, 0, F.glow, c, 0.9 * on, 0.8, Mode.Flat, 0, 0, 0, 1.4);
    const w = 0.09 + 0.12 * k;
    fx.air.push(x, g, z, w, 0, F.streak, c, 0.5 * on, 0.7, Mode.Axis, 0, h, 0, 1.2);
    fx.air.push(x, g, z, w * 2.5, 0, F.beam, c, 0.6 * on, 0.8, Mode.Axis, 0, Math.min(h, 7), 0, 1.3);
  }
}
