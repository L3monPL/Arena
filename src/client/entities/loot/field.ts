import { Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { CrateView, ItemKind, LootView, PlayerView, WeaponId } from '../../../shared/types';
import { F } from '../fx/atlas';
import type { Effects } from '../fx/effects';
import { Mode } from '../fx/sprites';
import { clamp, Spring } from '../math';
import type { PropBatch } from './batch';

/** Na fioletowym gruncie fiolet i ciemny błękit giną, dlatego rzadkości są tu jaśniejsze i chłodniejsze. */
const KIND: Record<ItemKind, Color> = {
  medkit: new Color(0x3dff8a), ammo: new Color(0xffe066), armor: new Color(0x4fb4ff), stim: new Color(0xff8a3c), weapon: new Color(0xf0f6ff),
};
/** Kolor rzadkości i wysokość słupa światła. */
const TIER: Record<WeaponId, { c: Color; beam: number }> = {
  blaster: { c: new Color(0xe6f2ff), beam: 0 }, scatter: { c: new Color(0x4dff7c), beam: 1.8 }, rifle: { c: new Color(0x4aa6ff), beam: 2.6 },
  lance: { c: new Color(0xd27bff), beam: 3.8 }, rotary: { c: new Color(0xffa03c), beam: 4.6 },
  saber: { c: new Color(0x35e0ff), beam: 4.6 },
};
/** Dalej kamera na ziemi już nie sięga; z wysoka widać więcej. */
const REACH = 36, REACH_UP = 1.5;
const m = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3();

export const lootColor = (k: ItemKind, w?: WeaponId): Color => (k === 'weapon' && w ? TIER[w].c : KIND[k]);

interface LootSlot { slot: number; x: number; z: number; age: number; out: number; seen: number; kind: ItemKind; weapon?: WeaponId }
interface CrateSlot { slot: number; hp: number; seen: number; shake: Spring; dir: number; age: number }

export class LootField {
  private loot = new Map<number, LootSlot>();
  private crates = new Map<number, CrateSlot>();
  private stamp = 0;
  private time = 0;
  private eye = { x: 0, z: 0, r: Infinity };
  constructor(private batch: PropBatch, private fx: Effects) {}

  update(loot: LootView[], crates: CrateView[], focus: PlayerView | undefined, dt: number): void {
    this.eye.r = focus ? REACH + focus.y * REACH_UP : Infinity;
    if (focus) { this.eye.x = focus.x; this.eye.z = focus.z; }
    this.stamp++; this.time += dt;
    this.updateLoot(loot, dt);
    this.updateCrates(crates, dt);
  }

  private far(x: number, z: number): boolean { return Math.hypot(x - this.eye.x, z - this.eye.z) > this.eye.r; }

  private updateLoot(list: LootView[], dt: number): void {
    for (const l of list) {
      let r = this.loot.get(l.id);
      if (!r) {
        r = { slot: this.batch.take(l.kind === 'weapon' ? l.weapon ?? 'blaster' : l.kind), x: l.x, z: l.z, age: 0, out: 0, seen: 0, kind: l.kind, weapon: l.weapon };
        this.loot.set(l.id, r);
      }
      r.seen = this.stamp; r.x = l.x; r.z = l.z; r.out = 0;
    }
    for (const [id, r] of this.loot) {
      r.age += dt;
      if (r.seen !== this.stamp) {
        r.out += dt / 0.16;
        if (r.out >= 1) { this.batch.give(r.slot); this.loot.delete(id); continue; }
      }
      const far = this.far(r.x, r.z);
      this.batch.show(r.slot, !far);
      if (far) continue;
      const gun = r.kind === 'weapon', c = lootColor(r.kind, r.weapon), ph = id * 1.7;
      const pop = clamp(r.age / 0.35, 0, 1), k = (1 + 2.2 * (pop - 1) ** 3 + 1.2 * (pop - 1) ** 2) * (1 - r.out);
      const y = 0.28 + Math.sin(this.time * 2.4 + ph) * 0.07 + Math.sin(pop * Math.PI) * 0.6 + r.out * 0.7 + (gun ? 0.3 : 0);
      // Broń przechylona na bok, żeby kamera z góry widziała jej profil
      e.set(gun ? 0.12 : 0.1, this.time * 1.1 + ph, gun ? -0.95 : 0, 'YXZ');
      const size = (gun ? 1.35 : 1.25) * Math.max(0.001, k);
      this.batch.set(r.slot, m.compose(p.set(r.x, y, r.z), q.setFromEuler(e), s.set(size, size, size)));
      const a = (1 - r.out) * (r.weapon === 'blaster' ? 0.6 : 1), pulse = 0.85 + 0.15 * Math.sin(this.time * 3.2 + ph);
      this.fx.ground.push(r.x, 0.02, r.z, 2.1 * pulse, 0, F.glow, c, 0.62 * a, 0.2, Mode.Flat);
      this.fx.ground.push(r.x, 0.03, r.z, 1.25, this.time * 0.6, F.range, c, 0.7 * a, 0.1, Mode.Flat);
      const beam = gun && r.weapon ? TIER[r.weapon].beam : 0;
      if (beam > 0) {
        this.fx.air.push(r.x, 0.05, r.z, 0.85, 0, F.beam, c, 0.6 * a * pulse, 0.35, Mode.Axis, 0, beam, 0, 1.15);
        this.fx.air.push(r.x, 0.05, r.z, 0.25, 0, F.beam, c, 0.6 * a, 0.6, Mode.Axis, 0, beam * 0.8, 0, 1.5);
      }
    }
  }

  private updateCrates(list: CrateView[], dt: number): void {
    for (const c of list) {
      let r = this.crates.get(c.id);
      if (!r) {
        r = { slot: this.batch.take('crate'), hp: c.hp, seen: 0, shake: new Spring(420, 14), dir: 0, age: 0 };
        this.crates.set(c.id, r);
      }
      if (c.hp < r.hp) { r.shake.v += 3.2; r.dir = Math.random() * 6.28; }
      r.hp = c.hp; r.seen = this.stamp; r.age += dt;
      const far = this.far(c.x, c.z);
      this.batch.show(r.slot, !far);
      if (far) continue;
      const k = r.shake.step(0, dt), pop = clamp(r.age / 0.3, 0.001, 1);
      e.set(Math.cos(r.dir) * k, ((c.id * 37) % 11) * 0.05 - 0.25, Math.sin(r.dir) * k, 'YXZ');
      this.batch.set(r.slot, m.compose(p.set(c.x, Math.abs(k) * 0.25, c.z), q.setFromEuler(e), s.set(pop * (1 + k * 0.3), pop * (1 - k * 0.4), pop * (1 + k * 0.3))));
    }
    for (const [id, r] of this.crates) if (r.seen !== this.stamp) { this.batch.give(r.slot); this.crates.delete(id); }
  }

  clear(): void {
    for (const r of this.loot.values()) this.batch.give(r.slot);
    for (const r of this.crates.values()) this.batch.give(r.slot);
    this.loot.clear(); this.crates.clear();
  }
}
