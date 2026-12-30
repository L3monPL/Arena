import { pushOut, segmentHit } from '../movement';
import type { GameMap, Obstacle } from '../types';

/** Przeszkoda z promieniem opisanym do szybkiego odrzucania. */
export interface Solid { o: Obstacle; r: number }

export const createSolids = (list: readonly Obstacle[]): Solid[] => list.map((o) =>
  ({ o, r: o.shape.type === 'circle' ? o.shape.r : Math.hypot(o.shape.w, o.shape.d) / 2 }));

export interface RayHit { t: number; o: Obstacle }

/** Najbliższe trafienie odcinka w listę brył. */
export function firstHit(list: readonly Solid[], x1: number, z1: number, x2: number, z2: number, pad = 0): RayHit | null {
  const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz;
  let best: RayHit | null = null;
  for (const s of list) {
    const ox = s.o.x - x1, oz = s.o.z - z1, R = s.r + pad;
    const k = l2 > 0 ? Math.max(0, Math.min(1, (ox * dx + oz * dz) / l2)) : 0;
    const ex = ox - dx * k, ez = oz - dz * k;
    if (ex * ex + ez * ez > R * R) continue;
    const t = segmentHit(x1, z1, x2, z2, s.o, pad);
    if (t !== null && (!best || t < best.t)) best = { t, o: s.o };
  }
  return best;
}

/** Przesuwa punkt poza przeszkody i do wnętrza mapy. */
export function freePoint(map: GameMap, x: number, z: number, r: number): { x: number; z: number } {
  const lim = map.half - r;
  for (let pass = 0; pass < 2; pass++)
    for (const o of map.obstacles) {
      const p = pushOut(x, z, r, o);
      if (p) { x = p.x; z = p.z; }
    }
  return { x: Math.max(-lim, Math.min(lim, x)), z: Math.max(-lim, Math.min(lim, z)) };
}

export function bushAt(map: GameMap, x: number, z: number): number {
  return map.bushes.findIndex((b) => (x - b.x) ** 2 + (z - b.z) ** 2 <= b.r * b.r);
}
