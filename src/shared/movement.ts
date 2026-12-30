import { CRATE, PLAYER } from './config';
import { obstaclesNear } from './nearby';
import type { GameMap, InputCmd, MoveState, Obstacle } from './types';

/** Bryła skrzyni, ta sama w symulacji i w predykcji klienta. */
export const crateBody = (id: number, x: number, z: number): Obstacle => ({
  id, kind: 'crateStack', x, z, rot: 0, shape: { type: 'circle', r: CRATE.radius }, height: 1.2, blocksBullets: true, surface: 'wood',
});

/** Wypycha okrąg z przeszkody. Zwraca nową pozycję albo null, gdy nie ma kolizji. */
export function pushOut(x: number, z: number, r: number, o: Obstacle): { x: number; z: number } | null {
  const dx = x - o.x, dz = z - o.z;
  if (o.shape.type === 'circle') {
    const min = o.shape.r + r, d2 = dx * dx + dz * dz;
    if (d2 >= min * min) return null;
    const d = Math.sqrt(d2);
    if (d < 1e-6) return { x: o.x + min, z: o.z };
    return { x: o.x + (dx / d) * min, z: o.z + (dz / d) * min };
  }
  const hw = o.shape.w / 2, hd = o.shape.d / 2, far = hw + hd + r;
  // Większość brył mapy jest daleko; odrzucamy je przed liczeniem obrotu
  if (dx > far || dx < -far || dz > far || dz < -far) return null;
  const c = Math.cos(o.rot), s = Math.sin(o.rot);
  let lx = dx * c + dz * s, lz = -dx * s + dz * c;
  const qx = Math.max(-hw, Math.min(hw, lx)), qz = Math.max(-hd, Math.min(hd, lz));
  const ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
  if (d2 >= r * r) return null;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    lx = qx + (ex / d) * r; lz = qz + (ez / d) * r;
  } else if (hw - Math.abs(lx) < hd - Math.abs(lz)) lx = (lx < 0 ? -1 : 1) * (hw + r);
  else lz = (lz < 0 ? -1 : 1) * (hd + r);
  return { x: o.x + lx * c - lz * s, z: o.z + lx * s + lz * c };
}

/** Parametr t (0..1) wejścia odcinka w przeszkodę powiększoną o pad albo null. */
export function segmentHit(x1: number, z1: number, x2: number, z2: number, o: Obstacle, pad = 0): number | null {
  const dx = x2 - x1, dz = z2 - z1, px = x1 - o.x, pz = z1 - o.z;
  if (o.shape.type === 'circle') return segmentCircle(px, pz, dx, dz, o.shape.r + pad);
  const c = Math.cos(o.rot), s = Math.sin(o.rot);
  const p = [px * c + pz * s, -px * s + pz * c], d = [dx * c + dz * s, -dx * s + dz * c];
  const h = [o.shape.w / 2 + pad, o.shape.d / 2 + pad];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 2; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (Math.abs(p[i]) > h[i]) return null; continue; }
    const a = (-h[i] - p[i]) / d[i], b = (h[i] - p[i]) / d[i];
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    if (t0 > t1) return null;
  }
  return t0;
}

/** Odcinek p + t*d kontra okrąg o promieniu r w (0,0). */
export function segmentCircle(px: number, pz: number, dx: number, dz: number, r: number): number | null {
  const c = px * px + pz * pz - r * r;
  if (c <= 0) return 0;
  const a = dx * dx + dz * dz, b = px * dx + pz * dz, disc = b * b - a * c;
  if (a < 1e-12 || disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  return t >= 0 && t <= 1 ? t : null;
}

export interface MoveResult { dashed: boolean }

/**
 * Jeden krok ruchu, deterministyczny. Mutuje m. Wspólny dla symulacji i predykcji klienta.
 * speedMul: broń * leczenie * stim. extra: przeszkody dynamiczne (skrzynie).
 */
export function stepMovement(m: MoveState, input: InputCmd, speedMul: number, dt: number, map: GameMap,
  extra: readonly Obstacle[] = []): MoveResult {
  let ix = Number.isFinite(input.mx) ? input.mx : 0, iz = Number.isFinite(input.mz) ? input.mz : 0;
  const len = Math.hypot(ix, iz);
  if (len > 1) { ix /= len; iz /= len; }
  m.dashCd = Math.max(0, m.dashCd - dt);
  let dashed = false;
  if (input.dash && m.dashCd <= 0 && m.dashT <= 0) {
    const l = Math.hypot(ix, iz);
    m.dashDx = l > 0.1 ? ix / l : Math.cos(input.aim);
    m.dashDz = l > 0.1 ? iz / l : Math.sin(input.aim);
    m.dashT = PLAYER.dashTime; m.dashCd = PLAYER.dashCooldown; dashed = true;
  }
  if (m.dashT > 0) {
    m.vx = m.dashDx * PLAYER.dashSpeed; m.vz = m.dashDz * PLAYER.dashSpeed;
    m.dashT = Math.max(0, m.dashT - dt);
  } else {
    const sp = PLAYER.speed * speedMul, tx = ix * sp - m.vx, tz = iz * sp - m.vz;
    const dv = Math.hypot(tx, tz), max = PLAYER.accel * dt, k = dv > max ? max / dv : 1;
    m.vx += tx * k; m.vz += tz * k;
  }
  m.x += m.vx * dt; m.z += m.vz * dt;
  const near = [obstaclesNear(map, m.x, m.z), extra];
  for (let pass = 0; pass < 2; pass++)
    for (const list of near)
      for (const o of list) {
        const p = pushOut(m.x, m.z, PLAYER.radius, o);
        if (p) { m.x = p.x; m.z = p.z; }
      }
  const lim = map.half - PLAYER.radius;
  m.x = Math.max(-lim, Math.min(lim, m.x)); m.z = Math.max(-lim, Math.min(lim, m.z));
  return { dashed };
}
