import { describe, expect, it } from 'vitest';
import { CRATE, PLAYER } from '../src/shared/config';
import { PLACES, PLANET } from '../src/shared/mapPlanet';
import { pushOut } from '../src/shared/movement';
import type { Obstacle } from '../src/shared/types';

const free = (x: number, z: number, r: number): boolean => PLANET.obstacles.every((o) => !pushOut(x, z, r, o));

/** Punkty na obrysie bryły co ok. 20 cm. */
function outline(o: Obstacle): { x: number; z: number }[] {
  const c = Math.cos(o.rot), s = Math.sin(o.rot), out: { x: number; z: number }[] = [];
  const put = (lx: number, lz: number): void => { out.push({ x: o.x + lx * c - lz * s, z: o.z + lx * s + lz * c }); };
  if (o.shape.type === 'circle') for (let i = 0; i < 64; i++) put(Math.cos(i / 10.2) * o.shape.r, Math.sin(i / 10.2) * o.shape.r);
  else for (let i = 0; i <= 70; i++) {
    const t = i / 70 - 0.5, { w, d } = o.shape;
    put(t * w, d / 2); put(t * w, -d / 2); put(w / 2, t * d); put(-w / 2, t * d);
  }
  return out;
}

describe('mapa planety', () => {
  // Intencja: koło burzy może się zamknąć wszędzie, gdzie da się stać, więc nie może tam być odciętych miejsc.
  it('ma punkty wolne, a każde miejsce, w którym da się stać, jest osiągalne', () => {
    const points = [...PLANET.playerSpawns, ...PLANET.lootSpawns, ...PLANET.crateSpawns];
    expect(points.filter((p) => !free(p.x, p.z, PLAYER.radius + 0.1))).toEqual([]);
    // Siatka co 0,5 m; każda bryła zamyka tylko punkty w swoim otoczeniu, bo sprawdzanie wszystkich par trwa kilka sekund
    const lim = (PLANET.half - PLAYER.radius) * 2, n = lim * 2 + 1, at = (x: number, z: number): number => (x + lim) * n + z + lim;
    const shut = new Uint8Array(n * n), seen = new Uint8Array(n * n);
    for (const o of PLANET.obstacles) {
      const r = (o.shape.type === 'circle' ? o.shape.r : Math.hypot(o.shape.w, o.shape.d) / 2) + PLAYER.radius;
      const lo = (v: number): number => Math.max(-lim, Math.floor((v - r) * 2)), hi = (v: number): number => Math.min(lim, Math.ceil((v + r) * 2));
      for (let x = lo(o.x); x <= hi(o.x); x++) for (let z = lo(o.z); z <= hi(o.z); z++)
        if (pushOut(x / 2, z / 2, PLAYER.radius, o)) shut[at(x, z)] = 1;
    }
    const start = PLANET.playerSpawns[0], queue: [number, number][] = [[Math.round(start.x * 2), Math.round(start.z * 2)]];
    seen[at(...queue[0])] = 1;
    for (let q = queue.pop(); q; q = queue.pop())
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = q[0] + dx, z = q[1] + dz;
        if (Math.max(Math.abs(x), Math.abs(z)) > lim || seen[at(x, z)] || shut[at(x, z)]) continue;
        seen[at(x, z)] = 1; queue.push([x, z]);
      }
    const cut: string[] = [];
    for (let x = -lim; x <= lim; x++) for (let z = -lim; z <= lim; z++) if (!shut[at(x, z)] && !seen[at(x, z)]) cut.push(`${x / 2},${z / 2}`);
    expect(cut).toEqual([]);
  });

  // Intencja: w szczelinie węższej niż 2,5 m walka wręcz jest loterią, a boty się klinują.
  it('ma przejścia szersze niż 2,5 m albo zamknięte', () => {
    const tight = PLANET.obstacles.flatMap((o) => {
      const edge = outline(o), bad = PLANET.obstacles.filter((k) => k !== o && edge.some((p) => pushOut(p.x, p.z, 2.45, k)) && !edge.some((p) => pushOut(p.x, p.z, 0.05, k)));
      const wall = edge.some((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) > PLANET.half - 2.5);
      return [...bad.map((k) => `${o.kind} ${o.x},${o.z} przy ${k.kind} ${k.x},${k.z}`), ...(wall ? [`${o.kind} ${o.x},${o.z} przy krawędzi`] : [])];
    });
    expect(tight).toEqual([]);
  });

  // Intencja: gracz klinował się w szczelinie między skrzynią a ścianą i wpadał w bryłę.
  it('ma przejście obok każdej skrzyni albo skrzynię dosuniętą do ściany', () => {
    const touches = (x: number, z: number, gap: number): boolean => !free(x, z, CRATE.radius + gap);
    expect(PLANET.crateSpawns.filter((c) => touches(c.x, c.z, 1.1) && !touches(c.x, c.z, 0.05))).toEqual([]);
  });

  it('ma dość miejsc startu, łupu i skrzyń dla pełnego pokoju, wszystko w granicach', () => {
    expect(PLANET.playerSpawns.length).toBeGreaterThanOrEqual(14);
    expect(PLANET.lootSpawns.length).toBeGreaterThanOrEqual(60);
    expect(PLANET.lootSpawns.filter((l) => l.tier === 'rare').length).toBeGreaterThanOrEqual(12);
    expect(PLANET.crateSpawns.length).toBeGreaterThanOrEqual(30);
    for (const p of [...PLANET.playerSpawns, ...PLANET.lootSpawns, ...PLANET.crateSpawns, ...PLACES])
      expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThanOrEqual(PLANET.half - PLAYER.radius);
    expect(new Set(PLACES.map((p) => p.name)).size).toBeGreaterThanOrEqual(10);
  });
});
