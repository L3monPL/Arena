import type { BufferGeometry } from 'three';
import { capsule, GeoBuilder, lathe, rbox, rod, slab } from '../geo';
import { glow, HULL, HULL_DARK, ORANGE, TEAL } from '../weapons/spaceKit';

const hull = { c: HULL, rough: 0.4, metal: 0.4 }, dark = { c: HULL_DARK, rough: 0.45, metal: 0.6 };
const HEX = Array.from({ length: 6 }, (_, i): [number, number] => { const a = (i / 6) * Math.PI * 2; return [Math.cos(a) * 0.3, Math.sin(a) * 0.3]; });
const small = (k: number): [number, number][] => HEX.map(([x, y]) => [x * k, y * k]);

function medkit(b: GeoBuilder): void {
  b.add(rbox(0.6, 0.3, 0.46, 0.11, 4), { ...hull, p: [0, 0.17, 0] });
  b.add(rbox(0.62, 0.06, 0.48, 0.028), { c: 0x1f8a5a, p: [0, 0.16, 0] });
  // Krzyż na wieku, bo kamera patrzy z góry
  b.add(rbox(0.34, 0.03, 0.115, 0.012), { ...glow(0x3dff8a), p: [0, 0.322, 0] });
  b.add(rbox(0.115, 0.03, 0.34, 0.012), { ...glow(0x3dff8a), p: [0, 0.322, 0] });
  b.add(rbox(0.18, 0.05, 0.485, 0.015), { ...glow(0x3dff8a, 1.6), p: [0, 0.16, 0] });
}
function ammo(b: GeoBuilder): void {
  b.add(rbox(0.6, 0.13, 0.36, 0.035), { ...dark, p: [0, 0.075, 0] });
  for (const x of [-0.18, 0, 0.18]) {
    b.add(rod(0.075, 0.075, 0.3, 12, 0.012).rotateX(-Math.PI / 2), { ...glow(0xffd24a, 1.7), p: [x, 0.1, 0] });
    for (const y of [0.13, 0.36]) b.add(lathe([[0, 0], [0.09, 0], [0.09, 0.055], [0.06, 0.075], [0, 0.075]], 12), { ...hull, p: [x, y, 0] });
  }
}
function armor(b: GeoBuilder): void {
  // Sześciokątna tarcza pochylona do kamery, czytelna z obu stron
  const p: [number, number, number] = [0, 0.32, 0], r: [number, number, number] = [0, Math.PI / 2, 0.5];
  b.add(slab(small(1.12), 0.05, 0.014), { ...hull, p, r });
  b.add(slab(small(0.9), 0.075, 0.01), { ...glow(0x2f8dff, 1.3), p, r });
  b.add(slab(small(0.52), 0.1, 0.012), { ...hull, p, r });
  b.add(slab(small(0.3), 0.125, 0.01), { ...glow(0x8fd6ff, 2.6), p, r });
}
function stim(b: GeoBuilder): void {
  b.add(lathe([[0, 0], [0.15, 0], [0.16, 0.03], [0.16, 0.1], [0.12, 0.13], [0, 0.13]], 16), hull);
  b.add(lathe([[0.115, 0.12], [0.12, 0.16], [0.12, 0.38], [0.115, 0.42]], 16), { ...glow(ORANGE, 1.9) });
  for (const a of [0, 1, 2]) b.add(rbox(0.03, 0.32, 0.03, 0.008), { ...dark, p: [Math.sin(a * 2.094) * 0.128, 0.27, Math.cos(a * 2.094) * 0.128], r: [0, a * 2.094, 0] });
  b.add(lathe([[0, 0], [0.12, 0], [0.16, 0.03], [0.16, 0.09], [0.07, 0.13], [0.05, 0.2], [0, 0.2]], 16), { ...hull, p: [0, 0.41, 0] });
  b.add(rod(0.012, 0.006, 0.12, 6).rotateX(-Math.PI / 2), { ...dark, p: [0, 0.6, 0] });
}
function crate(b: GeoBuilder): void {
  const S = 0.98, H = S / 2;
  b.add(rbox(S - 0.06, S - 0.06, S - 0.06, 0.06, 2), { c: 0xb9c4da, p: [0, H, 0], rough: 0.5, metal: 0.3 });
  // Ciemne naroża i świecące krawędzie: bryła odcina się od fioletowego gruntu z każdej strony
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    b.add(rbox(0.19, S + 0.03, 0.19, 0.045), { ...dark, p: [x * (H - 0.07), H, z * (H - 0.07)] });
    b.add(rbox(0.05, 0.03, 0.05, 0.01), { ...glow(TEAL, 2.4), p: [x * (H - 0.07), S + 0.02, z * (H - 0.07)] });
  }
  for (const k of [-1, 1]) {
    b.add(rbox(0.56, 0.05, 0.04, 0.012), { ...glow(TEAL, 1.9), p: [0, H + 0.24, k * (H - 0.022)] });
    b.add(rbox(0.04, 0.05, 0.56, 0.012), { ...glow(TEAL, 1.9), p: [k * (H - 0.022), H + 0.24, 0] });
    b.add(rbox(0.5, 0.36, 0.05, 0.03), { ...hull, p: [0, H - 0.08, k * (H - 0.03)] });
    b.add(rbox(0.05, 0.36, 0.5, 0.03), { ...hull, p: [k * (H - 0.03), H - 0.08, 0] });
  }
  // Pomarańczowy właz: „tu jest łup”
  b.add(slab(small(1.12), 0.05, 0.012), { ...dark, p: [0, S - 0.02, 0], r: [0, 0, Math.PI / 2] });
  b.add(slab(small(0.88), 0.05, 0.01), { ...glow(ORANGE, 1.7), p: [0, S - 0.006, 0], r: [0, 0, Math.PI / 2] });
  b.add(slab(small(0.6), 0.05, 0.01), { ...hull, p: [0, S + 0.008, 0], r: [0, 0, Math.PI / 2] });
  b.add(capsule(0.028, 0.16, 8), { ...dark, p: [0, S + 0.045, 0], r: [0, 0, Math.PI / 2] });
}

const PROPS = { medkit, ammo, armor, stim, crate };
export type PropModel = keyof typeof PROPS;
export function propGeometry(k: PropModel): BufferGeometry {
  const b = new GeoBuilder();
  PROPS[k](b);
  return b.build(false);
}
