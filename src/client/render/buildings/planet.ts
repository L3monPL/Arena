import type { Obstacle } from '../../../shared/types';
import type { Builder } from '../builder';
import { SPACE_PAL as P } from '../palette';
import { range } from '../rng';
import { type MarkId, markRect } from '../signsPlanet';

type Profile = [number, number][];

/** Bryła o przekroju YZ wyciągnięta wzdłuż X. */
function alongX(b: Builder, pts: Profile, x0: number, x1: number, hex: number, kind: 'hull' | 'metal' | 'glow' | 'plain' = 'hull'): void {
  b.at(0, 0, 0, Math.PI / 2, () => b.extrude(pts, x0, x1, hex, { kind }));
}
/** Oznaczenie leżące na dachu, czytelne od strony kamery. */
export function flatMark(b: Builder, id: MarkId, x: number, y: number, z: number, w: number, h: number, o: { ry?: number; glow?: number } = {}): void {
  b.decal(x, y - h / 2, z, w, h, markRect(id), { rx: -Math.PI / 2, ry: o.ry ?? 0, glow: o.glow ?? 0.05 });
}
/** Okno na ścianie zwróconej ku +Z. */
function pane(b: Builder, x: number, y: number, z: number, w: number, h: number, hex: number = P.cyanDim): void {
  b.box(x, y - 0.09, z, w + 0.18, h + 0.18, 0.1, P.frame, { kind: 'metal', bevel: 0.03 });
  b.box(x, y, z + 0.035, w, h, 0.06, hex, { kind: 'glow', bevel: 0, jitter: 0.12 });
}
function hatch(b: Builder, x: number, z: number, w = 1.3, h = 1.95): void {
  b.box(x, 0.1, z, w + 0.36, h + 0.22, 0.12, P.orange, { bevel: 0.05 });
  b.box(x, 0.12, z + 0.04, w, h, 0.1, P.frame, { kind: 'metal' });
  b.box(x, 0.14, z + 0.075, 0.05, h - 0.06, 0.06, P.dark, { kind: 'plain', bevel: 0 });
  for (const s of [-1, 1]) b.box(x + s * w * 0.24, h * 0.62, z + 0.075, w * 0.26, 0.32, 0.06, P.cyan, { kind: 'glow', bevel: 0 });
  b.box(x, h + 0.36, z + 0.02, w * 0.8, 0.09, 0.12, P.cyan, { kind: 'glow', bevel: 0 });
}
/** Tablica na dachu odchylona ku kamerze, inaczej z góry widać tylko jej krawędź. */
function board(b: Builder, id: MarkId, y: number, z: number, w: number): void {
  b.at(0, y, z, 0, () => {
    b.box(0, 0.02, 0, w + 0.3, 0.86, 0.18, P.frame, { kind: 'metal' });
    b.decal(0, 0.08, 0.1, w, 0.74, markRect(id), { glow: 0.55 });
  }, -0.55);
}
function solar(b: Builder, x: number, y: number, z: number, w: number, d: number): void {
  b.box(x, y, z, w + 0.12, 0.09, d + 0.12, P.hullGrey, { kind: 'metal', bevel: 0.02 });
  flatMark(b, 'solar', x, y + 0.1, z, w, d);
}
function vent(b: Builder, x: number, y: number, z: number, r: number): void {
  b.cyl(x, y, z, r, r * 0.92, 0.3, 10, P.hullGrey, { kind: 'metal' });
  b.cyl(x, y + 0.3, z, r * 0.7, r * 0.7, 0.03, 10, P.dark, { kind: 'plain' });
}

/** Moduł mieszkalny: ścięty przekrój, pierścienie nośne, śluza i panele na dachu. */
export function habitat(b: Builder, w: number, d: number, h: number, o: Obstacle): void {
  const X = w / 2, Z = d / 2 - 0.12, top = h - 0.3;
  const shape = (g: number): Profile => [[-Z - g, 0.2], [Z + g, 0.2], [Z + g, 1.95], [Z - 0.5 + g * 0.7, top - 0.45 + g * 0.5], [Z - 1.15, top + g], [-Z + 1.15, top + g], [-Z + 0.5 - g * 0.7, top - 0.45 + g * 0.5], [-Z - g, 1.95]];
  b.box(0, 0, 0, w, 0.28, d, P.frame, { kind: 'metal' });
  alongX(b, shape(0), -X + 0.12, X - 0.12, P.hull);
  for (const [x, hex, t] of [[-X + 0.6, P.frame, 0.26], [X - 0.6, P.frame, 0.26], [-X * 0.36, P.orange, 0.2], [X * 0.36, P.hullGrey, 0.26]] as const)
    alongX(b, shape(0.1), x - t / 2, x + t / 2, hex, hex === P.orange ? 'hull' : 'metal');
  // Śluza i okna po obu stronach: moduł bywa obrócony dowolnym bokiem do kamery
  for (const ry of [0, Math.PI]) b.at(0, 0, 0, ry, () => {
    if (!b.visible(0, 1)) return;
    hatch(b, -X * 0.68, Z);
    for (const x of [0, X * 0.7]) pane(b, x, 0.95, Z, x ? 1.3 : 1.7, 0.62);
    b.box(X * 0.35, 0.42, Z + 0.03, X * 1.02, 0.1, 0.06, P.orange, { bevel: 0 });
  });
  for (const s of [-1, 1]) b.at(s * (X - 0.1), 0, 0, (s * Math.PI) / 2, () => {
    if (!b.visible(0, 1)) return;
    b.cyl(0, 1.5 - 0.05, 0.04, 0.72, 0.72, 0.1, 16, P.frame, { kind: 'metal', rx: Math.PI / 2 });
    b.cyl(0, 1.5 - 0.05, 0.08, 0.54, 0.54, 0.1, 16, P.cyanDim, { kind: 'glow', rx: Math.PI / 2 });
    b.box(0, 0.35, 0.05, d * 0.62, 0.22, 0.08, P.orange, { bevel: 0.02 });
  });
  solar(b, -X * 0.6, top, -0.1, 1.5, d - 2.7); solar(b, X * 0.6, top, -0.1, 1.5, d - 2.7);
  b.box(0, top, 0, X * 0.5, 0.08, d - 3, P.cyanDim, { kind: 'glow', bevel: 0.02 });
  b.box(0, top + 0.02, 0, X * 0.5 + 0.18, 0.1, 0.1, P.frame, { kind: 'metal', bevel: 0 });
  // Moduły bazy mają w mapie numery 2-4, dalszy jest tylko jeden
  flatMark(b, (['m1', 'm2', 'm3', 'm4'] as const)[Math.min(o.id - 2, 3)], X * 0.06, top + 0.12, Z - 1.42, 1.1, 0.5);
  vent(b, X * 0.36, top, -Z + 1.5, 0.3);
}

/** Laboratorium: niski korpus z pasem okien i oszklona kopuła z uprawą. */
export function lab(b: Builder, w: number, d: number, h: number): void {
  const X = w / 2, Z = d / 2, low = 2.75;
  b.box(0, 0, 0, w, 0.3, d, P.frame, { kind: 'metal' });
  b.box(0, 0.2, 0, w - 0.24, low - 0.2, d - 0.24, P.hull, { bevel: 0.32, shade: 0.12 });
  b.box(0, 2.0, 0, w - 0.1, 0.16, d - 0.1, P.orange, { bevel: 0.03 });
  for (const x of [-X + 0.3, X - 0.3]) for (const z of [-Z + 0.3, Z - 0.3]) b.box(x, 0.1, z, 0.6, low - 0.25, 0.6, P.hullGrey, { kind: 'metal', bevel: 0.1 });
  hatch(b, 0, Z - 0.12, 1.6);
  for (const x of [-3.2, -1.9, 1.9, 3.2]) pane(b, x, 0.85, Z - 0.12, 1.05, 0.8, x < 0 ? P.cyanDim : 0x3fb88f);
  for (const s of [-1, 1]) b.at(s * (X - 0.12), 0, 0, (s * Math.PI) / 2, () => { for (const x of [-2, 0, 2]) pane(b, x, 0.85, 0, 1.3, 0.8); });
  board(b, 'lab', low, Z - 0.75, 2.7);
  // Kopuła: szkło w trzech pierścieniach, żebra i zieleń w środku
  const R = 2.75, cz = -0.35, rise = h - low - 0.1, levels = [[1, 0], [0.86, 0.45], [0.56, 0.8], [0.12, 1]] as const;
  b.cyl(0, low - 0.02, cz, R + 0.32, R + 0.2, 0.26, 20, P.hullGrey, { kind: 'metal' });
  for (let i = 0; i < 3; i++) {
    const [r0, t0] = levels[i], [r1, t1] = levels[i + 1];
    b.cyl(0, low + 0.2 + rise * t0 * 0.9, cz, R * r0, R * r1, rise * (t1 - t0) * 0.9, 20, [0x1c7f86, 0x25989a, 0x3fb9ae][i], { kind: 'glow', jitter: 0 });
    b.cyl(0, low + 0.17 + rise * t0 * 0.9, cz, R * r0 + 0.05, R * r0 + 0.03, 0.09, 20, P.hull, { jitter: 0 });
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), y = (t: number): number => low + 0.22 + rise * t * 0.9;
      b.beam([c * R * r0, y(t0), cz + s * R * r0], [c * R * r1, y(t1), cz + s * R * r1], 0.09, P.hull, { bevel: 0 });
    }
  }
  for (const [x, z] of [[-X + 1, -Z + 1.1], [X - 1, -Z + 1.1]] as const) vent(b, x, low, z, 0.45);
  solar(b, X - 1.1, low, 1.4, 1.5, 2.3); solar(b, -X + 1.1, low, 1.4, 1.5, 2.3);
}

/** Hangar: łukowa hala z żebrami i uchyloną bramą, zza której bije światło. */
export function hangar(b: Builder, w: number, d: number, h: number): void {
  const X = w / 2, Z = d / 2, n = 10, wall = 2.3;
  const arch = (g: number): Profile => {
    const pts: Profile = [[-X + 0.25 - g, 0], [X - 0.25 + g, 0]];
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; pts.push([Math.cos(a) * (X - 0.25 + g), wall + Math.sin(a) ** 0.85 * (h - wall - 0.25 + g)]); }
    return pts;
  };
  b.box(0, 0, 0, w, 0.32, d, P.frame, { kind: 'metal' });
  b.extrude(arch(0), -Z + 0.12, Z - 0.75, P.hull, { kind: 'hull' });
  for (let i = 0; i < 5; i++) {
    const z = -Z + 0.35 + (i * (d - 1.15)) / 4;
    b.extrude(arch(0.16), z - 0.17, z + 0.17, i === 4 ? P.orange : P.hullGrey, { kind: i === 4 ? 'hull' : 'metal' });
  }
  // Świetlik na szczycie i kratownice wentylacji
  b.box(0, h - 0.28, -0.4, 1.5, 0.24, d - 2.4, P.frame, { kind: 'metal' });
  for (let i = 0; i < 4; i++) b.box(0, h - 0.08, -Z + 1.55 + i * 2.02, 1.15, 0.08, 1.5, P.cyanDim, { kind: 'glow', bevel: 0.02 });
  // Brama
  const F = Z - 0.72;
  b.box(0, 0.1, F, 10.6, 4.5, 0.2, P.frame, { kind: 'metal', bevel: 0.08 });
  b.box(0, 0.15, F + 0.07, 1.5, 4, 0.12, P.cyan, { kind: 'glow', bevel: 0 });
  for (const s of [-1, 1]) {
    b.box(s * 2.95, 0.15, F + 0.16, 4.3, 4, 0.2, P.hullWarm, { bevel: 0.05 });
    for (const y of [1.45, 2.75]) b.box(s * 2.95, y, F + 0.26, 4.1, 0.13, 0.08, P.hullGrey, { kind: 'metal', bevel: 0.02 });
    b.decal(s * 2.95, 0.28, F + 0.275, 4.1, 0.38, markRect('hazard'));
    pane(b, s * 2.95, 3.1, F + 0.22, 2.4, 0.42, P.amber);
    b.box(s * 5.9, 0, Z - 0.5, 0.9, 2.2, 0.9, P.hullGrey, { kind: 'metal', bevel: 0.12 });
    b.box(s * 5.9, 2.2, Z - 0.5, 0.34, 0.26, 0.34, P.orange, { kind: 'glow', bevel: 0.05 });
  }
  b.box(0, 4.72, F + 0.2, 4.5, 1.1, 0.22, P.frame, { kind: 'metal' });
  b.decal(0, 4.8, F + 0.33, 4.2, 0.94, markRect('hangar'), { glow: 0.5 });
}

/** Reaktor: opancerzona podstawa, cztery pylony i świecący rdzeń w środku. */
export function reactor(b: Builder, w: number, d: number, h: number): void {
  const X = w / 2, Z = d / 2, base = 1.95;
  b.box(0, 0, 0, w, 0.35, d, P.frame, { kind: 'metal' });
  b.box(0, 0.25, 0, w - 0.3, base - 0.25, d - 0.3, P.hull, { bevel: 0.3, shade: 0.15 });
  for (const ry of [0, Math.PI / 2, -Math.PI / 2]) b.at(0, 0, 0, ry, () => {
    b.box(0, 0.55, Z - 0.16, w - 2.4, 0.2, 0.1, P.cyan, { kind: 'glow', bevel: 0 });
    b.decal(0, 1.12, Z - 0.13, w - 2.2, 0.3, markRect('hazard'));
    for (const x of [-1.6, 1.6]) b.box(x, 0.3, Z - 0.12, 0.5, 1.4, 0.2, P.hullGrey, { kind: 'metal' });
  });
  b.cyl(0, base - 0.05, 0, 2.7, 2.45, 0.42, 20, P.frame, { kind: 'metal' });
  b.cyl(0, base + 0.36, 0, 2.05, 2.05, 0.06, 20, P.cyanDim, { kind: 'glow' });
  b.cyl(0, base + 0.4, 0, 1.15, 1.15, h - base - 1.15, 14, P.cyan, { kind: 'glow', jitter: 0 });
  for (let i = 0; i < 3; i++) b.cyl(0, base + 0.6 + i * 0.72, 0, 1.38, 1.38, 0.24, 16, P.hullGrey, { kind: 'metal', jitter: 0.03 });
  b.cyl(0, h - 0.7, 0, 1.4, 1.5, 0.3, 16, P.hull, { jitter: 0 });
  b.cyl(0, h - 0.4, 0, 1.5, 1.2, 0.2, 16, P.hull, { jitter: 0 });
  b.cyl(0, h - 0.2, 0, 1.05, 0.7, 0.2, 14, P.cyan, { kind: 'glow', jitter: 0 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    b.box(x * (X - 0.75), base - 0.1, z * (Z - 0.75), 1, 1.3, 1, P.hullGrey, { kind: 'metal', bevel: 0.14 });
    b.box(x * (X - 0.75), base + 1.2, z * (Z - 0.75), 0.42, 0.14, 0.42, P.orange, { kind: 'glow', bevel: 0.03 });
    b.beam([x * (X - 0.9), base + 1, z * (Z - 0.9)], [x * 1.15, h - 0.55, z * 1.15], 0.3, P.frame, { kind: 'metal' });
  }
  board(b, 'reactor', base, Z - 0.5, 2.8);
}

/** Rozłamany statek: dłuższa bryła to kadłub z dziobem, krótsza to oderwany napęd. */
export function shipWreck(b: Builder, w: number, d: number, h: number): void {
  const X = w / 2, Z = d / 2, r = b.rng, main = w > 10;
  const cut = (k: number, y: number): Profile => {
    const z = Z * k, t = h * y;
    return [[-z, 0], [z, 0], [z, t * 0.42], [z * 0.62, t * 0.86], [z * 0.28, t], [-z * 0.28, t], [-z * 0.62, t * 0.86], [-z, t * 0.42]];
  };
  const ribs = (x: number, dir: number): void => {
    // Poszarpany przełom: wręgi, przypalone poszycie i żar w środku
    alongX(b, cut(0.9, 0.86), Math.min(x, x + dir * 0.5), Math.max(x, x + dir * 0.5), P.scorch, 'metal');
    alongX(b, cut(0.6, 0.55), Math.min(x, x + dir * 0.56), Math.max(x, x + dir * 0.56), P.orange, 'glow');
    for (let i = 0; i < 6; i++) b.beam([x, h * range(r, 0.3, 0.8), range(r, -0.75, 0.75) * Z], [x + dir * range(r, 0.6, 1.1), h * range(r, 0.2, 0.8), range(r, -0.75, 0.75) * Z], 0.14, P.metal, { kind: 'metal', bevel: 0 });
  };
  if (main) {
    alongX(b, cut(1, 0.92), -X + 1.1, X - 4.4, P.hull);
    alongX(b, cut(0.97, 0.86), X - 4.4, X - 2.2, P.hullWarm);
    // Dziób: coraz węższe pierścienie, przy ziemi wał wyrytego gruntu wypełnia bryłę kolizji
    alongX(b, cut(0.8, 0.7), X - 2.2, X - 0.9, P.hull); alongX(b, cut(0.52, 0.5), X - 0.9, X - 0.1, P.hullGrey, 'metal');
    for (const s of [-1, 1]) b.crag(X - 0.9, 0, s * (Z - 0.85), 0.85, 0.9, { hex: 0x4b4478, tiers: 1, taper: 0.5, seg: 10, cuts: 5, dome: 0.3 });
    ribs(-X + 1.1, -1);
    for (const x of [-X + 2.4, -1.2, 1.9]) alongX(b, cut(1.005, 0.95), x - 0.14, x + 0.14, x === -1.2 ? P.orange : P.hullGrey, x === -1.2 ? 'hull' : 'metal');
    // Kabina
    alongX(b, [[-0.95, h * 0.78], [0.95, h * 0.78], [0.6, h * 0.98], [-0.6, h * 0.98]], X - 4.3, X - 2.7, P.dark, 'plain');
    alongX(b, [[-0.8, h * 0.8], [0.8, h * 0.8], [0.45, h], [-0.45, h]], X - 4.1, X - 2.9, P.cyanDim, 'glow');
    for (let i = 0; i < 3; i++) b.box(-3.9 + i * 0.95, h * 0.2, Z - 0.02, 0.62, 0.42, 0.08, i === 1 ? P.dark : P.amber, { kind: i === 1 ? 'plain' : 'glow', bevel: 0.02 });
    b.decal(0.36, h * 0.15, Z + 0.012, 2.4, 0.68, markRect('ship'));
    // Dziura po trafieniu i sterczące płyty
    b.box(0.35, h * 0.9, 0.25, 1.5, 0.12, 1, P.dark, { kind: 'plain', ry: 0.4 });
    b.box(0.35, h * 0.915, 0.25, 0.8, 0.12, 0.5, P.orange, { kind: 'glow', ry: 0.7, bevel: 0 });
    for (let i = 0; i < 4; i++) b.box(0.35 + Math.cos(i * 1.7) * 0.8, h * 0.9, 0.25 + Math.sin(i * 1.7) * 0.6, 0.7, 0.06, 0.4, P.hullGrey, { kind: 'metal', ry: i * 1.7, rz: 0.5, bevel: 0.01 });
    b.box(-4.2, h * 0.62, -Z + 0.5, 2.6, 0.18, 0.9, P.hullGrey, { kind: 'metal', rx: 0.5 });
    return;
  }
  alongX(b, cut(1, 0.95), -X + 1.5, X - 1.3, P.hull);
  alongX(b, cut(1.01, 0.98), -0.6, -0.25, P.orange);
  ribs(X - 1.3, 1);
  b.crag(X - 0.75, 0, Z - 0.8, 0.75, 0.8, { hex: 0x453f70, tiers: 1, taper: 0.5, seg: 10, cuts: 5, dome: 0.3 });
  for (const s of [-1, 1]) {
    b.cyl(-X + 0.85, h * 0.36 - 0.8, s * (Z - 0.95), 0.92, 0.78, 1.6, 14, P.hullGrey, { kind: 'metal', rz: Math.PI / 2 });
    b.cyl(-X + 0.12, h * 0.36 - 0.05, s * (Z - 0.95), 0.62, 0.62, 0.12, 14, 0x9a4a3c, { kind: 'glow', rz: Math.PI / 2 });
  }
  b.box(0.2, h * 0.9, 0, 2.2, 0.75, 0.2, P.hullGrey, { kind: 'metal', rz: 0.12 });
}
