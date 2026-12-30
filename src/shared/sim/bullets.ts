import { PLAYER, WEAPONS } from '../config';
import { segmentCircle, segmentHit } from '../movement';
import type { GameEvent, WeaponId } from '../types';
import { applyDamage, popBubble } from './combat';
import { damageCrate } from './crates';
import { firstHit } from './geometry';
import { bladeHit } from './saber';
import { reflect, waveHit } from './wave';
import { onGround, type Bullet, type Crate, type Player, type World } from './world';

/** Tworzy pociski jednego strzału. Tor liczymy od środka postaci, by nie przeskoczyć ściany ani wroga przy lufie. */
export function spawnShot(w: World, p: Player, weapon: WeaponId): void {
  const def = WEAPONS[weapon];
  const bullets: { id: number; angle: number }[] = [];
  for (let i = 0; i < def.pellets; i++) {
    // Wiązki równomiernie w wachlarzu z odrobiną losowości; pojedyncza wiązka losowo w całym rozrzucie.
    const k = def.pellets > 1 ? ((i + w.rng.next()) / def.pellets) * 2 - 1 : w.rng.range(-1, 1);
    const angle = p.aim + k * def.spread, id = w.nextId++;
    bullets.push({ id, angle });
    w.bullets.push({ id, by: p.id, weapon, x: p.x, z: p.z, dx: Math.cos(angle), dz: Math.sin(angle),
      lead: def.muzzle, left: def.range + def.muzzle });
  }
  const mx = Math.cos(p.aim) * def.muzzle, mz = Math.sin(p.aim) * def.muzzle;
  let t = firstHit(w.walls, p.x, p.z, p.x + mx, p.z + mz)?.t ?? 1;
  for (const body of w.crateBodies) t = Math.min(t, segmentHit(p.x, p.z, p.x + mx, p.z + mz, body) ?? 1);
  w.events.push({ t: 'shot', by: p.id, weapon, x: p.x + mx * t, z: p.z + mz * t, bullets });
}

type Surface = Extract<GameEvent, { t: 'impact' }>['surface'];

/** true = pocisk leci dalej. */
function stepBullet(w: World, b: Bullet, dt: number): boolean {
  const def = WEAPONS[b.weapon];
  const len = Math.min(def.speed * dt + b.lead, b.left);
  b.lead = 0;
  const dx = b.dx * len, dz = b.dz * len, x2 = b.x + dx, z2 = b.z + dz, half = w.map.half;
  let t = 1, surface: Surface | null = null, player: Player | null = null, crate: Crate | null = null, blade: Player | null = null, waver: Player | null = null;

  // Granica mapy
  for (const [from, d] of [[b.x, dx], [b.z, dz]] as const) {
    if (Math.abs(from + d) <= half) continue;
    const k = ((d > 0 ? half : -half) - from) / d;
    if (k < t) { t = Math.max(0, k); surface = 'dirt'; }
  }
  const wall = firstHit(w.walls, b.x, b.z, x2, z2);
  if (wall && wall.t < t) { t = wall.t; surface = wall.o.surface; }
  for (const c of w.crates) {
    const k = c.alive ? segmentHit(b.x, b.z, x2, z2, c.body) : null;
    if (k !== null && k < t) { t = k; surface = 'wood'; crate = c; }
  }
  for (const p of w.players.values()) {
    const k = bladeHit(p, b, dx, dz);
    if (k !== null && k < t) { t = k; surface = null; crate = null; blade = p; waver = null; }
    const f = waveHit(w, p, b, dx, dz);
    if (f !== null && f < t) { t = f; surface = null; crate = blade = null; waver = p; }
  }
  for (const p of w.players.values()) {
    if (!onGround(p) || p.id === b.by) continue;
    const k = segmentCircle(b.x - p.x, b.z - p.z, dx, dz, PLAYER.radius);
    if (k !== null && k < t) { t = k; surface = 'flesh'; crate = blade = waver = null; player = p; }
  }
  b.x += dx * t;
  b.z += dz * t;
  b.left -= len;
  if (waver) { reflect(w, b, waver); return true; }
  if (blade) {
    w.events.push({ t: 'deflect', by: blade.id, bullet: b.id, x: b.x, z: b.z });
    return false;
  }
  if (!surface && b.left > 1e-6) return true;
  if (player && popBubble(w, player, b.x, b.z, b.id)) return false;
  w.events.push({ t: 'impact', bullet: b.id, x: b.x, z: b.z, surface: surface ?? 'dirt' });
  if (player) applyDamage(w, player, def.damage, b.by, b.weapon, b.x, b.z);
  else if (crate) damageCrate(w, crate, def.damage);
  return false;
}

export function stepBullets(w: World, dt: number): void {
  w.bullets = w.bullets.filter((b) => stepBullet(w, b, dt));
}
