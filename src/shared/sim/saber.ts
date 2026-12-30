import { CRATE, PLAYER, SABER, WEAPONS } from '../config';
import { segmentCircle } from '../movement';
import { applyDamage } from './combat';
import { damageCrate } from './crates';
import { firstHit } from './geometry';
import { onGround, type Bullet, type Player, type World } from './world';

/** Bezwzględna różnica między kierunkiem (dx, dz) a kątem celowania. */
function offAim(p: Player, dx: number, dz: number): number {
  const c = Math.cos(p.aim), s = Math.sin(p.aim);
  return Math.abs(Math.atan2(dz * c - dx * s, dx * c + dz * s));
}

export function beginSwing(w: World, p: Player): void {
  p.swingT = SABER.time;
  p.swingHits = true;
  w.events.push({ t: 'swing', by: p.id, x: p.x, z: p.z, angle: p.aim });
}

/** Czy stożek przed graczem dosięga koła o promieniu r: wystarczy, że zahaczy o jego brzeg. */
export function reaches(w: World, p: Player, x: number, z: number, r: number, range: number, arc: number): boolean {
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  if (d - r > range) return false;
  if (d > r && offAim(p, dx, dz) > arc + Math.asin(r / d)) return false;
  return !firstHit(w.walls, p.x, p.z, x, z);
}

/** Trafienia po ruchu wszystkich graczy: przy równoczesnych zamachach giną obaj, a nie ten późniejszy na liście. */
export function stepSwings(w: World): void {
  const { damage, range, melee } = WEAPONS.saber, arc = melee?.arc ?? 0;
  for (const p of w.players.values()) {
    if (!p.swingHits) continue;
    p.swingHits = false;
    for (const e of w.players.values())
      if (e !== p && onGround(e) && reaches(w, p, e.x, e.z, PLAYER.radius, range, arc))
        applyDamage(w, e, damage, p.id, 'saber', e.x, e.z);
    for (const c of w.crates)
      if (c.alive && reaches(w, p, c.x, c.z, CRATE.radius, range, arc)) damageCrate(w, c, damage);
  }
}

/** Parametr t, w którym droga cudzego pocisku wchodzi w stożek przed graczem, albo null. Odcinek zamiast punktu, bo pocisk przeskakuje go w jednym ticku. */
export function mirrors(p: Player, b: Bullet, dx: number, dz: number, range: number, arc: number): number | null {
  if (!p.alive || p.id === b.by) return null;
  const ox = b.x - p.x, oz = b.z - p.z, t = segmentCircle(ox, oz, dx, dz, range);
  if (t === null) return null;
  const x = ox + dx * t, z = oz + dz * t;
  // Pocisk, który już minął gracza, nie nadlatuje z przodu.
  return x * dx + z * dz < 0 && offAim(p, x, z) <= arc ? t : null;
}
export const bladeHit = (p: Player, b: Bullet, dx: number, dz: number): number | null =>
  p.swingT > 0 && p.slots[p.activeSlot]?.weapon === 'saber' ? mirrors(p, b, dx, dz, SABER.deflectRange, SABER.deflectArc) : null;
