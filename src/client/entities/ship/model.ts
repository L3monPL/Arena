import type { BufferGeometry } from 'three';
import { ball, capsule, GeoBuilder, lathe, rbox, rod, slab, torus, type V3 } from '../geo';
import { glow, HULL, HULL_DARK, MAGENTA, TEAL } from '../weapons/spaceKit';

/**
 * Prom w układzie: +Z = kierunek lotu, y = 0 to podłoga ładowni, a początek układu to miejsce gracza tuż za progiem rampy.
 * Dzięki temu skok zaczyna się na zewnątrz kadłuba i nie trzeba oszukiwać pozycji.
 */
export const HINGE_Z = 2.6;
/** Dysze silników i końce skrzydeł po prawej i lewej (±x). */
export const ENGINE: V3 = [3.15, 0.95, -2.9], TIP: V3 = [7.1, 0.95, 1.2];
/** Środek bryły i połowy jej wymiarów: dla cienia i przezroczystości. */
export const BODY = { z: 5, long: 8, wide: 6.6 } as const;

const hull = { c: HULL, rough: 0.42, metal: 0.35 }, dark = { c: HULL_DARK, rough: 0.45, metal: 0.6 };
const PANEL = 0xb4c0d8, GLASS = 0x0e3550;

function fuselage(b: GeoBuilder): void {
  // Profil zaczyna się w głębi ładowni i wychodzi przez jej krawędź, więc wnętrze jest puste
  const pts: [number, number][] = [[0, 3.2], [1.9, 3.2], [1.95, 0.05], [2.02, 0], [2.36, 0], [2.46, 0.12], [2.56, 1.2], [2.6, 3.4], [2.5, 6], [2.16, 7.9], [1.5, 9.2], [0.7, 9.95], [0, 10.15]];
  b.add(lathe(pts, 32).rotateX(Math.PI / 2), {
    p: [0, 1.15, HINGE_Z], rough: 0.42, metal: 0.35, shade: [0.6, 1.08],
    c: (v) => {
      const inside = v.z < HINGE_Z + 3.3 && Math.hypot(v.x / 2.1, (v.y - 1.15) / 1.24) < 1;
      if (inside) return HULL_DARK;
      if (v.y < 0.35) return 0x59648a;
      return Math.abs(v.z - 8.7) < 0.5 ? PANEL : HULL;
    },
    warp: (v) => {
      // Przekrój między elipsą a prostokątem, spłaszczony od spodu
      const r = Math.hypot(v.x, v.y) || 1, q = (k: number): number => Math.sign(k) * Math.abs(k / r) ** 0.72 * r;
      v.x = q(v.x); v.y = Math.max(q(v.y) * 0.58, -1.2);
    },
  });
  b.add(rbox(3.1, 0.1, 3, 0.03), { ...dark, p: [0, 0.02, HINGE_Z + 1.55] });
  for (const x of [-1, 0, 1]) b.add(rbox(0.12, 0.05, 2.7, 0.02), { ...glow(TEAL, 2.4), p: [x * 1.1, 0.09, HINGE_Z + 1.5] });
  b.add(rbox(2.2, 1.1, 0.08, 0.03), { ...glow(TEAL, 0.9), p: [0, 1.2, HINGE_Z + 3.12] });
  // Podświetlona rama włazu: z góry widać, skąd się wyskakuje
  b.add(rbox(3.4, 0.12, 0.16, 0.04), { ...glow(TEAL, 2.6), p: [0, 2.52, HINGE_Z + 0.05] });
  b.pair(() => rbox(0.14, 1.5, 0.16, 0.04), { ...glow(TEAL, 2.6), p: [2.32, 1.2, HINGE_Z - 0.02] }, 0, 0);
}
function top(b: GeoBuilder): void {
  b.add(rbox(1.5, 0.5, 6, 0.18, 3), { ...hull, c: PANEL, p: [0, 2.5, HINGE_Z + 3.4] });
  b.add(rbox(0.26, 0.1, 4.6, 0.04), { ...glow(TEAL, 2), p: [0, 2.76, HINGE_Z + 3.5] });
  for (const z of [0.9, 1.5, 2.1]) b.pair(() => rbox(0.7, 0.1, 0.24, 0.03), { ...dark, p: [1.4, 2.5, HINGE_Z + z], r: [0, 0, -0.2] }, 0, 0);
  // Kabina
  b.add(ball(1, 22, 14), { c: GLASS, rough: 0.12, metal: 1.2, p: [0, 1.95, 10.3], s: [1.15, 0.72, 1.75] });
  b.add(torus(1.06, 0.07, 28), { ...hull, p: [0, 1.98, 10.3], r: [Math.PI / 2 + 0.1, 0, 0], s: [1.12, 1.68, 1] });
  b.add(rbox(0.1, 0.12, 3.1, 0.03), { ...hull, p: [0, 2.62, 10.2], r: [0.08, 0, 0] });
  // Magentowe pasy na burtach i nosie
  for (const z of [6.1, 6.8]) b.pair(() => rbox(0.95, 0.08, 0.42, 0.03), { c: MAGENTA, rough: 0.5, p: [1.55, 2.43, z], r: [0, 0.35, -0.2] }, 0, 0);
  b.pair(() => ball(0.17, 10, 8), { ...glow(0xf4fbff, 3), p: [0.85, 0.75, 12.05] }, 0, 0);
}
function wings(b: GeoBuilder): void {
  const flat: V3 = [0, 0, -Math.PI / 2];
  b.pair(() => slab([[8.2, 1.6], [3.9, 6.7], [2.6, 7.1], [0.6, 6.9], [1.5, 3.6], [0.2, 1.6]], 0.34, 0.08), { ...hull, p: [0, 0.95, 0], r: flat, shade: [0.7, 1.05] }, 0, 0);
  b.pair(() => slab([[7.2, 2.5], [4.0, 6.3], [3.2, 6.3], [5.9, 2.5]], 0.42, 0.03), { c: MAGENTA, rough: 0.5, p: [0, 0.95, 0], r: flat, shade: [0.8, 1] }, 0, 0);
  b.pair(() => slab([[5.4, 2.5], [2.85, 6.2], [2.65, 6.2], [5.1, 2.5]], 0.43, 0.02), { ...glow(TEAL, 2.2), p: [0, 0.95, 0], r: flat }, 0, 0);
  b.pair(() => slab([[3.6, 3.9], [2.3, 5.9], [1.3, 5.9], [2.0, 3.9]], 0.4, 0.03), { ...dark, p: [0, 0.95, 0], r: flat }, 0, 0);
  b.pair(() => slab([[1.9, -0.5], [-0.3, -0.5], [-1.0, 1.4], [0.1, 1.4]], 0.2, 0.05), { ...hull, p: [7.05, 0.95, 1.7], r: [0, 0, -0.25] }, 0, 0);
  b.pair(() => rbox(0.24, 0.12, 1.1, 0.04), { ...glow(MAGENTA, 2.4), p: [7.42, 2.34, 1.25] }, 0, 0);
}
function engines(b: GeoBuilder): void {
  const [x, y, z] = ENGINE;
  const pod: [number, number][] = [[0, 0.8], [0.7, 0.8], [0.84, 0], [0.98, 0], [1.08, 0.35], [1.14, 2], [1.1, 3.9], [0.92, 5.3], [0.6, 5.5], [0.5, 5.1], [0, 5.0]];
  b.pair(() => lathe(pod, 24).rotateX(Math.PI / 2), {
    p: [x, y, z], rough: 0.4, metal: 0.4, shade: [0.66, 1.08],
    c: (v) => (v.z < z + 0.9 ? HULL_DARK : Math.abs(v.z - z - 3.3) < 0.35 ? MAGENTA : HULL),
  }, 0, 0);
  b.pair(() => rod(0.72, 0.72, 0.12, 20, 0.02), { ...glow(TEAL, 3), p: [x, y, z + 0.62] }, 0, 0);
  b.pair(() => torus(0.76, 0.07, 24), { ...glow(TEAL, 2), p: [x, y, z + 5.42] }, 0, 0);
  b.pair(() => slab([[2.4, 0], [0.2, 0], [-1.0, 1.9], [0.2, 1.9]], 0.2, 0.05), { ...hull, p: [x, y + 0.95, z + 0.9], r: [0, 0, -0.3] }, 0, 0);
  b.pair(() => slab([[1.02, 1.3], [-0.72, 1.3], [-1.05, 1.95], [0.25, 1.95]], 0.24, 0.03), { c: MAGENTA, rough: 0.5, p: [x, y + 0.95, z + 0.9], r: [0, 0, -0.3] }, 0, 0);
  // Płozy
  b.pair(() => capsule(0.14, 4.6, 8), { ...dark, p: [1.35, -0.2, 7], r: [Math.PI / 2, 0, 0] }, 0, 0);
}

export function shipGeometry(): BufferGeometry {
  const b = new GeoBuilder();
  fuselage(b); top(b); wings(b); engines(b);
  return b.build(false);
}
/** Rampa z zawiasem w początku układu, wyciągnięta w -Z. */
export function rampGeometry(): BufferGeometry {
  const b = new GeoBuilder();
  b.add(rbox(3.3, 0.14, 2.3, 0.05), { ...hull, p: [0, 0, -1.15] });
  b.add(rbox(2.7, 0.04, 2, 0.02), { ...dark, p: [0, 0.07, -1.12] });
  for (const z of [-0.4, -1, -1.6]) b.add(rbox(2.2, 0.03, 0.12, 0.01), { ...glow(TEAL, 2), p: [0, 0.1, z] });
  b.add(rbox(3, 0.05, 0.14, 0.02), { ...glow(MAGENTA, 2.4), p: [0, 0.08, -2.2] });
  return b.build(false);
}
