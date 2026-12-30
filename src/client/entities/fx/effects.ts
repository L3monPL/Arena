import { Color, type Scene, type Texture } from 'three';
import { WAVE } from '../../../shared/config';
import type { WeaponId } from '../../../shared/types';
import type { Quality } from '../../contracts';
import { rand, TAU } from '../math';
import { createAtlas, F } from './atlas';
import { Bolts } from './bolts';
import { Debris } from './debris';
import { Decals } from './decals';
import { FlashLights } from './lights';
import { Particles, type Preset } from './particles';
import { SpriteBatch } from './sprites';
import { Slashes } from './slash';
import { LASER, Tracers } from './tracers';
import { Waves } from './wave';

const C = (h: number): Color => new Color(h);
const SMOKE = C(0xd8cfc8), SMOKE2 = C(0x8d8088);
const WHITE = C(0xffffff), RED = C(0xe0342c), RED2 = C(0x9a1420), BURNT = C(0x1d1418);

const PDUST = C(0x8f82c8), PDUST2 = C(0x5a4a86), CYAN = C(0x35e0ff), ICE = C(0xd8fbff), VIOLET = C(0x7a3cff), HULL = C(0xdfe6f2), GLASS = C(0x9a86e8), HULLDARK = C(0x4a4668);

const P = {
  flashCore: { frame: F.star, life: 0.07, size: [1, 1.3], color: [ICE, CYAN], alpha: 1, add: 0.85, gain: 1.7 },
  flashGlow: { frame: F.glow, life: 0.09, size: [2.4, 1.4], color: [C(0xffb050), C(0xff6a20)], alpha: 0.55, add: 1 },
  gunSmoke: { frame: F.puff, life: 0.75, size: [0.22, 0.95], color: [SMOKE, SMOKE2], alpha: 0.42, add: 0, drag: 4.5, grav: -0.9, spin: 1 },
  spark: { frame: F.streak, life: 0.28, size: [0.075, 0.03], color: [ICE, CYAN], alpha: 1, add: 0.9, grav: 5, stretch: 0.035, gain: 2 },
  dust: { frame: F.puff, life: 0.6, size: [0.25, 1.0], color: [PDUST, PDUST2], alpha: 0.5, add: 0, drag: 3.5, grav: -0.35, spin: 0.8 },
  stepDust: { frame: F.puff, life: 0.55, size: [0.16, 0.68], color: [PDUST, PDUST2], alpha: 0.34, add: 0, drag: 3, grav: -0.3, spin: 0.6 },
  stormPuff: { frame: F.glow, life: 0.6, size: [0.5, 1.3], color: [C(0x9a6bff), VIOLET], alpha: 0.4, add: 0.8, drag: 0.8, grav: -0.2, spin: 1, fadeIn: 0.25 },
  stoneDust: { frame: F.puff, life: 0.45, size: [0.16, 0.7], color: [GLASS, PDUST2], alpha: 0.4, add: 0, drag: 4, grav: -0.3 },
  woodDust: { frame: F.puff, life: 0.4, size: [0.14, 0.6], color: [PDUST, PDUST2], alpha: 0.35, add: 0, drag: 4, grav: -0.3 },
  hitStar: { frame: F.star, life: 0.09, size: [0.75, 0.4], color: [ICE, CYAN], alpha: 0.9, add: 0.8, gain: 1.7 },
  gore: { frame: F.splat, life: 0.24, size: [0.3, 0.8], color: [RED, RED2], alpha: 0.85, add: 0, drag: 5 },
  drop: { frame: F.streak, life: 0.42, size: [0.12, 0.06], color: [RED, RED2], alpha: 1, add: 0, grav: 13, stretch: 0.045 },
  armorSpark: { frame: F.spark, life: 0.22, size: [0.3, 0.8], color: [ICE, C(0x3f7dff)], alpha: 0.9, add: 0.9, gain: 1.7, spin: 0.6 },
  smallRing: { frame: F.ring, life: 0.38, size: [0.5, 2.3], color: [WHITE, WHITE], alpha: 0.7, add: 0.6, flat: true },
  glint: { frame: F.spark, life: 0.5, size: [0.34, 0.06], color: [WHITE, WHITE], alpha: 1, add: 0.8, drag: 2, grav: -1.2, spin: 2, gain: 1.3 },
  heal: { frame: F.plus, life: 0.9, size: [0.24, 0.12], color: [C(0x9dff9a), C(0x3fd06a)], alpha: 0.95, add: 0.35, drag: 1, grav: -0.8, gain: 1.2 },
  amber: { frame: F.glow, life: 0.6, size: [0.3, 0.08], color: [C(0xffd060), C(0xff8a20)], alpha: 0.8, add: 1, drag: 1, grav: -1, gain: 1.3 },
  spawnBeam: { frame: F.beam, life: 0.7, size: [1.9, 0.5], color: [ICE, CYAN], alpha: 0.7, add: 1, stretch: 1 },
} satisfies Record<string, Preset>;
export type EffectName = keyof typeof P;

/** Trafienie w postać: rozprysk energii zamiast krwi. */
const FLARE: Preset = { frame: F.glow, life: 0.2, size: [0.7, 1.6], color: [ICE, CYAN], alpha: 0.7, add: 1, gain: 1.4 };

const MUZZLE: Record<WeaponId, { flash: number; smoke: number; sparks: number; light: number }> = {
  blaster: { flash: 0.72, smoke: 2, sparks: 3, light: 9 },
  scatter: { flash: 1.3, smoke: 6, sparks: 9, light: 18 },
  rifle: { flash: 0.85, smoke: 3, sparks: 4, light: 11 },
  lance: { flash: 1.25, smoke: 7, sparks: 7, light: 20 },
  rotary: { flash: 0.75, smoke: 1, sparks: 2, light: 9 },
  saber: { flash: 0, smoke: 0, sparks: 0, light: 0 },
};
const BUDGET: Record<Quality, { particles: number; debris: number; decals: number; k: number }> = {
  low: { particles: 350, debris: 60, decals: 40, k: 0.45 },
  medium: { particles: 900, debris: 150, decals: 90, k: 0.8 },
  high: { particles: 1600, debris: 260, decals: 160, k: 1 },
};

/** Wszystkie efekty: dwie partie sprite'ów, odłamki, ślady, światła. */
export class Effects {
  readonly particles = new Particles(1600);
  readonly debris = new Debris(260);
  readonly decals = new Decals(160);
  readonly tracers = new Tracers();
  readonly slashes = new Slashes();
  readonly bolts = new Bolts();
  readonly waves = new Waves();
  readonly lights: FlashLights;
  readonly ground: SpriteBatch;
  readonly air: SpriteBatch;
  private atlas: Texture;
  private k = 1;

  constructor(private scene: Scene, q: Quality) {
    this.atlas = createAtlas();
    this.ground = new SpriteBatch(640, this.atlas, 0.03, 1);
    this.air = new SpriteBatch(2600, this.atlas, 0.05, 10);
    this.lights = new FlashLights(scene, q);
    scene.add(this.ground.mesh, this.air.mesh, this.debris.mesh, this.slashes.mesh, ...this.waves.meshes);
    this.setQuality(q);
  }
  setQuality(q: Quality): void {
    this.lights.setQuality(q);
    const b = BUDGET[q];
    this.k = b.k;
    this.particles.setLimit(b.particles); this.debris.setLimit(b.debris); this.decals.setLimit(b.decals);
  }
  /** Liczba cząstek przycięta do jakości. */
  count(n: number): number { return Math.max(1, Math.round(n * this.k)); }
  emit(name: EffectName, x: number, y: number, z: number, vx = 0, vy = 0, vz = 0, scale = 1): void {
    this.particles.emit(P[name], x, y, z, vx, vy, vz, scale);
  }

  /** Wylot broni energetycznej: kula plazmy w kolorze wiązki i pierścień, bez dymu. */
  muzzle(w: WeaponId, x: number, y: number, z: number, a: number): void {
    const m = MUZZLE[w], c = LASER[w].c, dx = Math.cos(a), dz = Math.sin(a);
    if (m.flash === 0) return;
    const glow = tinted('flashGlow', c), core = tinted('flashCore', c), spark = tinted('spark', c);
    this.particles.emit(glow, x + dx * 0.15, y, z + dz * 0.15, 0, 0, 0, m.flash * 1.15);
    this.particles.emit(core, x + dx * 0.15, y, z + dz * 0.15, 0, 0, 0, m.flash * 0.8);
    for (let i = this.count(m.sparks); i > 0; i--) {
      const b = a + rand(-0.5, 0.5), s = rand(4, 11);
      this.particles.emit(spark, x, y, z, Math.cos(b) * s, rand(-1, 2), Math.sin(b) * s);
    }
    if (w === 'lance' || w === 'scatter') this.ringAt(x + dx * 0.4, z + dz * 0.4, c, 0.7);
    this.lights.flash(c, x + dx * 0.4, y + 0.5, z + dz * 0.4, m.light, 0.12, 7);
  }
  impact(surface: 'flesh' | 'wood' | 'stone' | 'dirt', x: number, y: number, z: number, dx: number, dz: number): void {
    if (surface === 'flesh') return; // Krew rysuje `hit`, bo zna pancerz
    if (surface === 'dirt') {
      for (let i = this.count(3); i > 0; i--) this.emit('dust', x, 0.12, z, rand(-1, 1) - dx, rand(0.8, 2.2), rand(-1, 1) - dz, 0.6);
      this.decals.add(F.scuff, BURNT, x, z, 0.32, 0.4, 7);
      return;
    }
    const wood = surface === 'wood';
    // „Drewno” to kadłub, a „kamień” to skała i kryształ: oba iskrzą, różnią się odłamkami
    this.emit('hitStar', x, y, z, 0, 0, 0, 0.9);
    this.emit('stoneDust', x, y, z, -dx * 1.2, 0.5, -dz * 1.2, 0.8);
    for (let i = this.count(6); i > 0; i--) this.emit('spark', x, y, z, -dx * rand(1, 7) + rand(-4, 4), rand(0, 5), -dz * rand(1, 7) + rand(-4, 4));
    for (let i = this.count(2); i > 0; i--) this.debris.emit(wood ? HULLDARK : GLASS, x, y, z, -dx * rand(1, 4) + rand(-1.6, 1.6), rand(1, 4), -dz * rand(1, 4) + rand(-1.6, 1.6), 0.06, 0.04, 0.09, 0.8);
  }
  hit(x: number, z: number, dx: number, dz: number, armor: boolean, dmg: number): void {
    const y = 1.1;
    this.emit('hitStar', x, y, z);
    if (armor) {
      this.emit('armorSpark', x, y, z);
      for (let i = this.count(4); i > 0; i--) this.emit('spark', x, y, z, rand(-5, 5) - dx * 3, rand(0, 5), rand(-5, 5) - dz * 3);
    }
    this.particles.emit(FLARE, x, y, z, 0, 0, 0);
    for (let i = this.count(4 + Math.min(6, dmg / 10)); i > 0; i--) this.emit('spark', x, y, z, dx * rand(1, 8) + rand(-3.5, 3.5), rand(0, 5), dz * rand(1, 8) + rand(-3.5, 3.5));
  }
  /** Miecz odbił wiązkę: rozbłysk w jej kolorze i iskry odrzucone tam, skąd przyleciała. */
  deflect(id: number, x: number, z: number): void {
    const t = this.tracers.kill(id), c = t ? LASER[t.w].c : CYAN, y = t?.y ?? 1.1, dx = t?.dx ?? 0, dz = t?.dz ?? 0;
    this.particles.emit(tinted('hitStar', c), x, y, z, 0, 0, 0, 1.9);
    this.particles.emit(tinted('flashGlow', c), x, y, z, 0, 0, 0, 1.2);
    this.particles.emit(FLARE, x, y, z, 0, 0, 0, 0.8);
    const spark = tinted('spark', c);
    for (let i = this.count(10); i > 0; i--) this.particles.emit(spark, x, y, z, -dx * rand(3, 12) + rand(-6, 6), rand(0, 6), -dz * rand(3, 12) + rand(-6, 6), 1.2);
    this.lights.flash(c, x, 1.6, z, 14, 0.15, 7);
  }
  wave(x: number, z: number, angle: number): void {
    this.waves.add(x, z, angle);
    for (let i = this.count(22); i > 0; i--) {
      const a = angle + rand(-WAVE.arc, WAVE.arc), v = rand(7, 15), c = Math.cos(a), s = Math.sin(a);
      this.emit('dust', x + c * 0.8, 0.2, z + s * 0.8, c * v, rand(0, 1.2), s * v, 1.1);
    }
    this.lights.flash(CYAN, x + Math.cos(angle), 1.4, z + Math.sin(angle), 26, 0.25, 10);
  }
  crateBreak(x: number, z: number): void {
    for (let i = this.count(12); i > 0; i--) { const a = rand(0, TAU), v = rand(1.5, 4.5); this.debris.emit(i % 3 ? HULL : HULLDARK, x + Math.cos(a) * 0.3, rand(0.3, 1), z + Math.sin(a) * 0.3, Math.cos(a) * v, rand(2.5, 6), Math.sin(a) * v, 0.17, 0.05, rand(0.45, 0.9), 2.4); }
    for (let i = this.count(8); i > 0; i--) { const a = rand(0, TAU), v = rand(1, 4); this.emit('woodDust', x, 0.6, z, Math.cos(a) * v, rand(0, 1.5), Math.sin(a) * v, 1.9); }
    this.ringAt(x, z, CYAN, 0.9);
  }
  /** Pierścień w wybranym kolorze: osobny wpis, bo presety mają stałe barwy. */
  ringAt(x: number, z: number, c: Color, scale: number): void {
    this.particles.emit(ringPreset(c), x, 0.06, z, 0, 0, 0, scale);
  }
  glints(x: number, y: number, z: number, c: Color, n: number): void {
    const p = glintPreset(c);
    for (let i = this.count(n); i > 0; i--) { const a = rand(0, TAU), v = rand(0.6, 2.4); this.particles.emit(p, x + Math.cos(a) * 0.2, y, z + Math.sin(a) * 0.2, Math.cos(a) * v, rand(0.8, 3), Math.sin(a) * v); }
  }
  dash(x: number, z: number, dx: number, dz: number): void {
    for (let i = this.count(9); i > 0; i--) this.emit('dust', x + rand(-0.3, 0.3), 0.15, z + rand(-0.3, 0.3), -dx * rand(0.5, 4) + rand(-1.4, 1.4), rand(0.2, 1.4), -dz * rand(0.5, 4) + rand(-1.4, 1.4), 1.15);
  }
  spawn(x: number, z: number): void {
    this.emit('spawnBeam', x, 0, z, 0, -4.5, 0);
    this.ringAt(x, z, CYAN, 1.1);
    for (let i = this.count(10); i > 0; i--) { const a = rand(0, TAU); this.emit('dust', x, 0.15, z, Math.cos(a) * 3.5, 0.3, Math.sin(a) * 3.5); }
    this.glints(x, 0.6, z, CYAN, 8);
  }

  begin(): void { this.ground.begin(); this.air.begin(); }
  update(dt: number): void {
    this.decals.update(dt, this.ground);
    this.tracers.update(dt, this.air);
    this.bolts.update(dt, this.air);
    this.particles.update(dt, this.air);
    this.debris.update(dt);
    this.slashes.update(dt);
    this.waves.update(dt);
    this.lights.update(dt);
  }
  end(): void { this.ground.end(); this.air.end(); }
  clear(): void {
    this.particles.clear(); this.debris.clear(); this.decals.clear(); this.tracers.clear(); this.slashes.clear(); this.bolts.clear(); this.waves.clear(); this.lights.clear();
    this.debris.update(0); this.begin(); this.end();
  }
  dispose(): void {
    this.scene.remove(this.ground.mesh, this.air.mesh, this.debris.mesh);
    this.ground.dispose(); this.air.dispose(); this.debris.dispose(); this.slashes.dispose(); this.waves.dispose(); this.lights.dispose(); this.atlas.dispose();
  }
}

const rings = new Map<Color, Preset>(), glintsBy = new Map<Color, Preset>();
function ringPreset(c: Color): Preset {
  let p = rings.get(c);
  if (!p) rings.set(c, (p = { ...P.smallRing, color: [c, c] }));
  return p;
}
function glintPreset(c: Color): Preset {
  let p = glintsBy.get(c);
  if (!p) glintsBy.set(c, (p = { ...P.glint, color: [WHITE, c] }));
  return p;
}
/** Efekt w kolorze broni: presety mają stałe barwy, więc każda para powstaje raz. */
const tints = new Map<Color, Partial<Record<EffectName, Preset>>>();
function tinted(name: EffectName, c: Color): Preset {
  let of = tints.get(c);
  if (!of) tints.set(c, (of = {}));
  return (of[name] ??= { ...P[name], color: [name === 'flashGlow' ? c : ICE, c] });
}
