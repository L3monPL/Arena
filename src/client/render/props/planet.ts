import type { Obstacle } from '../../../shared/types';
import { flatMark } from '../buildings/planet';
import type { Builder } from '../builder';
import { isPink, SPACE_PAL as P, SPACE_ROCK } from '../palette';
import { pick, range } from '../rng';
import { markRect } from '../signsPlanet';

/** Skupisko kryształów: jeden wysoki słup i niższe wychylone na zewnątrz, u podstawy skała. */
export function crystalCluster(b: Builder, r: number, h: number, pink: boolean): void {
  const main = pink ? 0xc92f9c : 0x1296c4, side = pink ? 0x8f45d8 : 0x1fc0ae, n = r > 1.5 ? 7 : 5;
  b.crag(0, 0, 0, r, Math.min(0.55, h * 0.2), { hex: pick(b.rng, SPACE_ROCK), tiers: 1, taper: 0.4, seg: 14, cuts: 7, dome: 0.3 });
  b.gem(0, 0.1, 0, r * 0.4, h - 0.1, main, { rz: range(b.rng, -0.08, 0.08), rx: range(b.rng, -0.06, 0.1) });
  const a0 = b.rng() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 6.283 + range(b.rng, -0.2, 0.2), q = r * range(b.rng, 0.5, 0.68), k = range(b.rng, 0.42, 0.76), lean = range(b.rng, 0.18, 0.42);
    b.gem(Math.cos(a) * q, 0, Math.sin(a) * q, r * range(b.rng, 0.17, 0.25), h * k, i % 3 ? main : side, { rz: -Math.cos(a) * lean, rx: Math.sin(a) * lean });
  }
}
export const crystal = (b: Builder, r: number, _d: number, h: number, o: Obstacle): void => crystalCluster(b, r, h, isPink(o.id));

/** Bazaltowy głaz z kilkoma małymi kryształami w szczelinach. */
export function alienRock(b: Builder, r: number, _d: number, h: number, o: Obstacle): void {
  const hex = pick(b.rng, SPACE_ROCK), a0 = b.rng() * 6.28;
  b.crag(0, 0, 0, r, h * 0.78, { hex, tiers: 2, taper: 0.3, seg: 20, cuts: 8, dome: 0.18 });
  b.crag(Math.cos(a0) * r * 0.28, 0, Math.sin(a0) * r * 0.28, r * 0.72, h, { hex, tiers: 2, taper: 0.55, seg: 16, cuts: 7, dome: 0.3 });
  for (let i = 0; i < 4; i++) {
    const a = 0.5 + i * 0.75, q = r * 0.8;
    b.gem(Math.cos(a) * q, 0.05, Math.sin(a) * q, 0.13, range(b.rng, 0.4, 0.75), isPink(o.id) ? 0xc23a9e : 0x1f9fc0, { rz: -Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5, seg: 5 });
  }
}

/** Drzewo-grzyb: pękata podstawa wypełnia kolizję, nad nią świecący kapelusz. */
export function alienPlant(b: Builder, r: number, _d: number, h: number, o: Obstacle): void {
  const pink = !isPink(o.id), cap = pink ? 0xa84fc4 : 0x2aa9ae, glow = pink ? P.pink : P.cyan, lean = range(b.rng, -0.12, 0.12);
  b.cyl(0, 0, 0, r, r * 0.62, 0.55, 12, P.stem, { kind: 'plain' });
  b.cyl(0, 0.53, 0, r * 0.62, r * 0.36, 0.7, 10, P.stem, { kind: 'plain' });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + b.rng() * 0.4;
    b.beam([Math.cos(a) * r * 0.95, 0.05, Math.sin(a) * r * 0.95], [Math.cos(a) * r * 0.45, 0.95, Math.sin(a) * r * 0.45], 0.2, 0x35607a, { kind: 'plain', bevel: 0.05 });
  }
  const mush = (x: number, y0: number, z: number, y1: number, q: number, tilt: number): void => b.at(x, y0, z, 0, () => {
    const l = y1 - y0;
    b.cyl(0, 0, 0, q * 0.24, q * 0.15, l, 8, P.stem, { kind: 'plain' });
    b.cyl(0, l - 0.2, 0, q * 0.3, q * 0.92, 0.2, 14, glow, { kind: 'glow', jitter: 0 });
    b.cyl(0, l, 0, q, q * 0.93, 0.14, 16, cap, { kind: 'plain', jitter: 0 });
    b.cyl(0, l + 0.14, 0, q * 0.93, q * 0.62, 0.26, 16, cap, { kind: 'plain', jitter: 0.05 });
    b.cyl(0, l + 0.4, 0, q * 0.62, q * 0.16, 0.18, 16, cap, { kind: 'plain', jitter: 0.08 });
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, k = q * (0.25 + (i / 7) * 0.55), y = l + 0.5 - (k / q) ** 2 * 0.36;
      b.cyl(Math.cos(a) * k, y, Math.sin(a) * k, q * 0.1, q * 0.07, 0.06, 5, glow, { kind: 'glow' });
    }
  }, 0, tilt);
  mush(0, 1.1, 0, h - 0.6, r * 1.5, lean);
  const a = b.rng() * 6.28;
  mush(Math.cos(a) * r * 0.5, 0.5, Math.sin(a) * r * 0.5, h * 0.52, r * 0.8, -Math.cos(a) * 0.35);
  mush(Math.cos(a + 2.3) * r * 0.55, 0.4, Math.sin(a + 2.3) * r * 0.55, h * 0.36, r * 0.62, -Math.cos(a + 2.3) * 0.4);
}

export function container(b: Builder, w: number, d: number, h: number, o: Obstacle): void {
  const levels = h > 3 ? 2 : 1, H = h / levels, tones = [0x5f7fb8, 0xc9794a, 0xc7a650, 0x4f9a9c, 0xb9c3d8];
  for (let k = 0; k < levels; k++) b.at(k ? 0.12 : 0, k * H, 0, k ? 0.05 : 0, () => {
    const hex = tones[(o.id + k * 2) % tones.length], X = w / 2 - (k ? 0.12 : 0), Z = d / 2 - (k ? 0.08 : 0);
    b.box(0, 0.04, 0, X * 2 - 0.16, H - 0.12, Z * 2 - 0.16, hex, { kind: 'metal', bevel: 0.05 });
    // Przetłoczenia ścian i dachu
    for (let i = 0; i < 7; i++) {
      const x = -X + 0.75 + (i * (X * 2 - 1.5)) / 6;
      b.box(x, 0.2, Z - 0.09, 0.26, H - 0.5, 0.1, hex, { kind: 'metal', only: 'front', bevel: 0.03 });
      b.box(x, H - 0.13, 0, 0.26, 0.1, Z * 2 - 0.6, hex, { kind: 'metal', only: 'top', bevel: 0.03 });
    }
    for (const x of [-X + 0.13, X - 0.13]) {
      for (const z of [-Z + 0.13, Z - 0.13]) b.box(x, 0, z, 0.26, H - 0.02, 0.26, P.frame, { kind: 'metal', bevel: 0.05 });
      for (const y of [0, H - 0.22]) b.box(x, y, 0, 0.2, 0.2, Z * 2 - 0.3, P.frame, { kind: 'metal' });
    }
    for (const z of [-Z + 0.11, Z - 0.11]) for (const y of [0, H - 0.22]) b.box(0, y, z, X * 2 - 0.3, 0.2, 0.2, P.frame, { kind: 'metal' });
    b.decal(-X * 0.38, H * 0.3, Z + 0.005, 1.25, 0.62, markRect((['cargoA', 'cargoB', 'cargoC'] as const)[(o.id + k) % 3]));
    for (const s of [-1, 1]) b.box(s * (X - 0.02), H * 0.5, 0, 0.06, 0.12, Z, s > 0 ? P.cyan : P.orange, { kind: 'glow', bevel: 0 });
  });
}

/** Niska zapora: kule i lasery przelatują nad nią, więc jest wyraźnie niższa od postaci. */
export function barrier(b: Builder, w: number, d: number, h: number): void {
  const n = Math.max(1, Math.round(w / 1.5)), s = w / n;
  for (let i = 0; i < n; i++) b.at(-w / 2 + (i + 0.5) * s, 0, 0, Math.PI / 2, () => {
    const Z = d / 2, a = -s / 2 + 0.04, c = s / 2 - 0.04;
    b.extrude([[-Z, 0], [Z, 0], [Z, 0.28], [Z * 0.55, 0.5], [Z * 0.5, h - 0.12], [-Z * 0.5, h - 0.12], [-Z * 0.55, 0.5], [-Z, 0.28]], a, c, P.hull, { kind: 'hull' });
    b.box(0, h - 0.13, 0, Z * 1.15, 0.13, s - 0.1, P.orange, { bevel: 0.03 });
  });
  b.box(0, 0.62, d * 0.27, w - 0.5, 0.09, 0.05, P.cyan, { kind: 'glow', bevel: 0 });
}

export function pipes(b: Builder, w: number, d: number, h: number): void {
  for (const [y, z, r, hex] of [[0.34, -d * 0.24, 0.24, P.hullGrey], [0.34, d * 0.24, 0.24, 0xb9774e], [h - 0.3, 0, 0.27, P.hull]] as const)
    b.cyl(0, y - w / 2, z, r, r, w - 0.1, 12, hex, { kind: 'metal', rz: Math.PI / 2, jitter: 0.03, shade: 0 });
  for (let i = 0; i <= 3; i++) {
    const x = -w / 2 + 0.16 + (i * (w - 0.32)) / 3;
    b.box(x, 0, 0, 0.3, h - 0.3, d, P.frame, { kind: 'metal', bevel: 0.05 });
    b.cyl(x, h - 0.3 - 0.17, 0, 0.35, 0.35, 0.34, 12, P.orange, { rz: Math.PI / 2, jitter: 0.03, shade: 0 });
  }
  for (let i = 0; i < 3; i++) b.box(-w / 3 + (i * w) / 3, h - 0.06, 0, w / 3 - 0.9, 0.05, 0.14, P.cyan, { kind: 'glow', bevel: 0 });
}

export function rover(b: Builder, w: number, d: number, h: number): void {
  const X = w / 2, Z = d / 2;
  for (const x of [-X + 0.56, 0, X - 0.56]) for (const s of [-1, 1]) {
    b.cyl(x, 0.55 - 0.22, s * (Z - 0.24), 0.55, 0.55, 0.44, 14, P.dark, { kind: 'metal', rx: Math.PI / 2, shade: 0 });
    b.cyl(x, 0.55 - 0.23, s * (Z - 0.23), 0.27, 0.27, 0.48, 8, P.orange, { rx: Math.PI / 2, shade: 0 });
  }
  b.box(0, 0.55, 0, w - 0.2, 0.42, d - 0.85, P.frame, { kind: 'metal', bevel: 0.08 });
  b.box(-0.5, 0.92, 0, w - 1.4, 0.42, d - 0.4, P.hull, { bevel: 0.1 });
  b.at(0, 0, 0, Math.PI / 2, () => b.extrude([[-Z + 0.32, 0.92], [Z - 0.32, 0.92], [Z - 0.42, 1.55], [Z - 0.72, h - 0.12], [-Z + 0.72, h - 0.12], [-Z + 0.42, 1.55]], 0.25, X - 0.35, P.hullWarm, { kind: 'hull' }));
  b.box(X - 0.36, 1.12, 0, 0.1, 0.62, d - 1.15, P.cyanDim, { kind: 'glow', bevel: 0.02 });
  for (const s of [-1, 1]) {
    b.box(1.02, 1.12, s * (Z - 0.37), 0.95, 0.4, 0.08, P.cyanDim, { kind: 'glow', bevel: 0.02 });
    b.box(X - 0.14, 0.72, s * 0.55, 0.12, 0.2, 0.32, P.amber, { kind: 'glow', bevel: 0.02 });
  }
  flatMark(b, 'solar', -0.95, 1.36, 0, 1.9, d - 0.75);
  b.box(1.05, h - 0.13, 0, 0.7, 0.08, 0.7, P.orange, { bevel: 0.02 });
  b.cyl(-X + 0.3, 1.3, -Z + 0.5, 0.04, 0.03, h - 1.3, 5, P.metal, { kind: 'metal' });
}

export function antenna(b: Builder, r: number, _d: number, h: number): void {
  b.cyl(0, 0, 0, r, r * 0.86, 0.55, 12, P.hull, {});
  b.cyl(0, 0.55, 0, r * 0.6, r * 0.42, 1.3, 10, P.hullGrey, { kind: 'metal' });
  b.cyl(0, 0.62, 0, r * 0.68, r * 0.68, 0.12, 12, P.cyan, { kind: 'glow' });
  const q = r * 0.34, top = h * 0.72;
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094, a2 = a + 2.094;
    b.beam([Math.cos(a) * q, 1.7, Math.sin(a) * q], [Math.cos(a) * q * 0.5, top, Math.sin(a) * q * 0.5], 0.13, P.hullGrey, { kind: 'metal' });
    for (let k = 0; k < 4; k++) {
      const y = 1.8 + (k * (top - 2)) / 4, s = 1 - k * 0.11;
      b.beam([Math.cos(a) * q * s, y, Math.sin(a) * q * s], [Math.cos(a2) * q * (s - 0.1), y + (top - 2) / 4, Math.sin(a2) * q * (s - 0.1)], 0.06, P.metal, { kind: 'metal', bevel: 0 });
    }
  }
  // Czasza zwrócona ku kamerze i w niebo
  b.at(0, top, 0.1, 0.5, () => {
    b.cyl(0, -0.25, 0, r * 0.25, r * 0.7, 0.3, 16, P.hullGrey, { kind: 'metal' });
    b.cyl(0, 0.05, 0, r * 0.7, r * 1.15, 0.32, 16, P.hull, { jitter: 0 });
    b.cyl(0, 0.371, 0, r * 1.02, r * 1.02, 0.02, 16, 0x8f9ac0, { kind: 'plain', jitter: 0 });
    b.cyl(0, 0.38, 0, r * 0.5, r * 0.5, 0.02, 14, 0xb8c2de, { kind: 'plain', jitter: 0 });
    b.cyl(0, 0.35, 0, 0.05, 0.05, 0.8, 5, P.metal, { kind: 'metal' });
    b.box(0, 1.1, 0, 0.22, 0.22, 0.22, P.pink, { kind: 'glow', bevel: 0.05 });
  }, 0.55);
}

export function generator(b: Builder, r: number, _d: number, h: number): void {
  b.cyl(0, 0, 0, r, r, 0.3, 12, P.frame, { kind: 'metal' });
  b.cyl(0, 0.3, 0, r * 0.62, r * 0.62, h - 0.6, 12, P.amber, { kind: 'glow', jitter: 0 });
  for (let i = 0; i < 6; i++) { const a = i * 1.047; b.box(Math.cos(a) * r * 0.74, 0.25, Math.sin(a) * r * 0.74, 0.24, h - 0.5, 0.3, P.hull, { ry: -a }); }
  b.cyl(0, h * 0.45, 0, r * 0.9, r * 0.9, 0.2, 12, P.hullGrey, { kind: 'metal' });
  b.cyl(0, h - 0.32, 0, r * 0.95, r * 0.7, 0.3, 12, P.hull, { jitter: 0 });
  b.cyl(0, h - 0.03, 0, r * 0.36, r * 0.36, 0.04, 10, P.orange, { kind: 'glow' });
}

/** Kapsuła ratunkowa wbita w grunt. */
export function pod(b: Builder, r: number, _d: number, h: number): void {
  b.crag(0, 0, 0, r, 0.4, { hex: SPACE_ROCK[0], tiers: 1, taper: 0.5, seg: 14, cuts: 8, dome: 0.3 });
  b.at(0, 0.1, 0, 0.5, () => {
    b.cyl(0, 0, 0, r * 0.9, r * 0.86, 0.5, 14, P.frame, { kind: 'metal' });
    b.cyl(0, 0.5, 0, r * 0.86, r * 0.72, (h - 0.5) * 0.45, 14, P.hull, { jitter: 0 });
    b.cyl(0, 0.5 + (h - 0.5) * 0.45, 0, r * 0.74, r * 0.72, 0.13, 14, P.orange, { jitter: 0 });
    b.cyl(0, 0.62 + (h - 0.5) * 0.45, 0, r * 0.7, r * 0.34, (h - 0.5) * 0.36, 14, P.hull, { jitter: 0 });
    b.cyl(0, 0.62 + (h - 0.5) * 0.81, 0, r * 0.34, r * 0.28, 0.12, 12, P.cyan, { kind: 'glow' });
    b.box(0, 0.7, r * 0.76, 0.7, 0.52, 0.14, P.frame, { kind: 'metal', rx: -0.18 });
    b.box(0, 0.78, r * 0.79, 0.5, 0.36, 0.14, P.cyanDim, { kind: 'glow', rx: -0.18, bevel: 0 });
  }, 0.06, 0.1);
}
