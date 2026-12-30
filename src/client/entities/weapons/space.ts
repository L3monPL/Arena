import { ball, capsule, lathe, rbox, rod, slab, torus, type GeoBuilder } from '../geo';
import { glow, HULL, HULL_DARK, ORANGE, TEAL } from './spaceKit';

/** Kolor świecenia broni odpowiada jej rzadkości na ziemi. */
const GREEN = 0x4dff7c, BLUE = 0x4aa6ff, VIOLET = 0xc76bff;
const hull = { c: HULL, rough: 0.4, metal: 0.4 }, dark = { c: HULL_DARK, rough: 0.4, metal: 0.8 }, grip = { c: 0x262a40, rough: 0.7 };

export function blaster(b: GeoBuilder): void {
  b.add(slab([[-0.11, -0.17], [-0.02, -0.18], [0.045, -0.01], [0.03, 0.06], [-0.05, 0.06]], 0.066, 0.016), grip);
  b.add(rbox(0.1, 0.12, 0.27, 0.03), { ...hull, p: [0, 0.095, 0.06] });
  b.add(rbox(0.04, 0.02, 0.2, 0.008), { ...glow(TEAL), p: [0, 0.158, 0.05] });
  b.add(rod(0.042, 0.036, 0.2, 12), { ...dark, p: [0, 0.095, 0.19] });
  for (const z of [0.235, 0.29, 0.345]) b.add(torus(0.044, 0.011, 12), { ...glow(TEAL, 1.8), p: [0, 0.095, z] });
  b.add(rod(0.05, 0.056, 0.045, 12), { ...hull, p: [0, 0.095, 0.38] });
  b.add(rod(0.032, 0.032, 0.006, 10), { ...glow(TEAL, 2.8), p: [0, 0.095, 0.425] });
  b.add(torus(0.036, 0.008, 12), { ...dark, p: [0, -0.005, 0.075], r: [0, Math.PI / 2, 0] });
}

export function scatter(b: GeoBuilder): void {
  b.add(slab([[-0.34, -0.12], [-0.32, 0.06], [-0.1, 0.075], [0.04, 0.08], [0.06, 0.0], [-0.06, -0.03], [-0.18, -0.04]], 0.08, 0.02), dark);
  b.add(rbox(0.09, 0.17, 0.05, 0.02), { ...grip, p: [0, -0.03, -0.34] });
  b.add(rbox(0.17, 0.13, 0.27, 0.035), { ...hull, p: [0, 0.06, 0.13] });
  // Komora plazmy na wierzchu
  b.add(capsule(0.052, 0.13, 12), { ...glow(GREEN, 1.7), p: [0, 0.135, 0.1], r: [Math.PI / 2, 0, 0] });
  for (const z of [0.02, 0.18]) b.add(torus(0.058, 0.014, 12), { ...dark, p: [0, 0.13, z] });
  // Rozchylony wylot szeroki na boki: z góry widać klin
  b.add(rbox(0.13, 0.1, 0.36, 0.02), { ...dark, p: [0, 0.07, 0.43], warp: (v) => { v.x *= 1.35 + (v.z / 0.18) * 0.55; } });
  b.add(rbox(0.3, 0.12, 0.05, 0.02), { ...hull, p: [0, 0.07, 0.635] });
  for (const x of [-0.095, 0, 0.095]) {
    b.add(rod(0.036, 0.036, 0.012, 10), { ...glow(GREEN, 2.6), p: [x, 0.07, 0.655] });
    b.add(rbox(0.022, 0.016, 0.27, 0.006), { ...glow(GREEN, 1.8), p: [x * 0.8, 0.123, 0.44], r: [0, x * 1.7, 0] });
  }
  b.add(torus(0.038, 0.008, 12), { ...dark, p: [0, -0.01, 0.08], r: [0, Math.PI / 2, 0] });
}

export function rifle(b: GeoBuilder): void {
  // Ażurowa kolba: dwie belki i stopka zamiast drewnianego kształtu
  b.add(rbox(0.05, 0.045, 0.32, 0.014), { ...dark, p: [0, 0.075, -0.2] });
  b.add(rbox(0.04, 0.035, 0.26, 0.012), { ...dark, p: [0, -0.05, -0.24], r: [-0.28, 0, 0] });
  b.add(rbox(0.09, 0.2, 0.05, 0.02), { ...hull, p: [0, -0.01, -0.37] });
  b.add(slab([[-0.09, -0.15], [-0.02, -0.16], [0.04, 0.0], [-0.05, 0.02]], 0.06, 0.014), grip);
  b.add(rbox(0.11, 0.14, 0.4, 0.03), { ...hull, p: [0, 0.07, 0.16] });
  b.add(rbox(0.045, 0.02, 0.36, 0.008), { ...glow(BLUE), p: [0, 0.144, 0.16] });
  // Ogniwo wystaje w lewo i odróżnia karabin od lancy
  b.add(rbox(0.07, 0.07, 0.13, 0.02), { ...dark, p: [0.07, 0.05, 0.13] });
  b.add(rbox(0.02, 0.05, 0.09, 0.008), { ...glow(BLUE, 1.8), p: [0.107, 0.05, 0.13] });
  b.add(rod(0.03, 0.026, 0.42, 10), { ...dark, p: [0, 0.095, 0.36] });
  b.pair(() => rbox(0.014, 0.05, 0.3, 0.005), { ...hull, p: [0.042, 0.095, 0.5] }, 0, 0);
  b.pair(() => rbox(0.016, 0.018, 0.26, 0.005), { ...glow(BLUE, 1.6), p: [0.044, 0.118, 0.5] }, 0, 0);
  b.add(rod(0.04, 0.034, 0.05, 12), { ...hull, p: [0, 0.095, 0.745] });
  b.add(rod(0.024, 0.024, 0.006, 10), { ...glow(BLUE, 2.8), p: [0, 0.095, 0.796] });
  b.add(torus(0.038, 0.008, 12), { ...dark, p: [0, -0.01, 0.06], r: [0, Math.PI / 2, 0] });
}

export function lance(b: GeoBuilder): void {
  b.add(slab([[-0.4, -0.15], [-0.38, 0.05], [-0.26, 0.095], [-0.12, 0.06], [0.02, 0.08], [0.05, 0.0], [-0.08, -0.04], [-0.2, -0.05]], 0.076, 0.02), dark);
  b.add(rbox(0.09, 0.2, 0.04, 0.012), { ...hull, p: [0, -0.05, -0.39] });
  b.add(rbox(0.1, 0.15, 0.34, 0.03), { ...hull, p: [0, 0.06, 0.17] });
  // Długi kondensator w miejscu lunety
  b.add(capsule(0.04, 0.3, 12), { ...glow(VIOLET, 1.6), p: [0, 0.175, 0.17], r: [Math.PI / 2, 0, 0] });
  for (const z of [0.01, 0.17, 0.33]) b.add(torus(0.045, 0.014, 12), { ...dark, p: [0, 0.172, z] });
  // Dwie szyny z łukiem jonowym między nimi
  b.pair(() => rbox(0.036, 0.075, 0.6, 0.014), { ...hull, p: [0.068, 0.092, 0.62] }, 0, 0);
  b.add(rbox(0.05, 0.04, 0.56, 0.014), { ...glow(VIOLET, 1.9), p: [0, 0.092, 0.6] });
  for (const z of [0.42, 0.6, 0.78]) b.add(rbox(0.19, 0.09, 0.035, 0.012), { ...dark, p: [0, 0.092, z] });
  b.pair(() => rbox(0.04, 0.09, 0.05, 0.014), { ...glow(VIOLET, 2.6), p: [0.068, 0.092, 0.925] }, 0, 0);
  b.add(torus(0.04, 0.009, 12), { ...dark, p: [0, -0.015, 0.05], r: [0, Math.PI / 2, 0], s: [1.2, 0.9, 1] });
}

export function rotary(b: GeoBuilder): void {
  b.add(rod(0.13, 0.13, 0.23, 18, 0.025), { ...hull, p: [0, 0.03, 0.0] });
  b.add(rod(0.07, 0.12, 0.09, 16, 0.02), { ...dark, p: [0, 0.03, -0.08] });
  for (const z of [0.05, 0.2]) b.add(torus(0.131, 0.016, 22), { ...glow(ORANGE, 1.8), p: [0, 0.03, z] });
  b.add(slab([[-0.2, -0.1], [-0.16, -0.12], [-0.05, 0.0], [-0.05, 0.07], [-0.12, 0.05]], 0.07, 0.02), grip);
  b.add(torus(0.085, 0.02, 14, Math.PI), { ...dark, p: [0, 0.14, 0.2], r: [0, Math.PI / 2, 0] });
  // Reaktor z boku zamiast bębna
  b.add(lathe([[0, -0.06], [0.1, -0.06], [0.12, -0.04], [0.12, 0.04], [0.1, 0.06], [0, 0.06]], 18), { ...hull, p: [-0.18, 0.04, 0.1], r: [0, 0, Math.PI / 2] });
  b.add(ball(0.075, 14, 8), { ...glow(ORANGE, 2), p: [-0.235, 0.04, 0.1], s: [0.5, 1, 1] });
  b.add(torus(0.105, 0.012, 18), { ...glow(ORANGE, 1.5), p: [-0.18, 0.04, 0.1], r: [0, Math.PI / 2, 0], s: [1.16, 1.16, 1] });
  b.add(rod(0.016, 0.016, 0.1, 8), { ...dark, p: [0.12, 0.03, 0.0], r: [0, Math.PI / 2, 0] });
  b.add(capsule(0.026, 0.05, 8), { ...grip, p: [0.22, 0.03, 0.0] });
}
/** Trzy grube emitery zamiast sześciu luf: obrót widać nawet z daleka. */
export function rotaryBarrels(b: GeoBuilder, y0 = 0): void {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2, x = Math.cos(a) * 0.066, y = y0 + Math.sin(a) * 0.066;
    b.add(rod(0.038, 0.032, 0.55, 10), { ...dark, p: [x, y, 0.22] });
    b.add(rod(0.026, 0.026, 0.008, 10), { ...glow(ORANGE, 2.8), p: [x, y, 0.77] });
    b.add(rbox(0.024, 0.024, 0.4, 0.008), { ...glow(ORANGE, 1.7), p: [Math.cos(a) * 0.094, y0 + Math.sin(a) * 0.094, 0.5], r: [0, 0, a] });
  }
  b.add(rod(0.022, 0.022, 0.55, 8), { ...hull, p: [0, y0, 0.22] });
  for (const z of [0.4, 0.68]) b.add(rod(0.112, 0.112, 0.04, 18, 0.01), { ...hull, p: [0, y0, z] });
}

export function hilt(b: GeoBuilder): void {
  b.add(lathe([[0, -0.13], [0.03, -0.13], [0.037, -0.115], [0.037, -0.09], [0.03, -0.08], [0.03, 0.09], [0.04, 0.105], [0.044, 0.14], [0.036, 0.16], [0.028, 0.17], [0, 0.17]], 14).rotateX(Math.PI / 2), hull);
  for (const z of [-0.055, -0.02, 0.015, 0.05]) b.add(torus(0.031, 0.009, 12), { ...grip, p: [0, 0, z] });
  b.add(rbox(0.02, 0.022, 0.05, 0.006), { ...glow(ORANGE, 2), p: [0, 0.036, 0.115] });
  b.pair(() => rbox(0.05, 0.018, 0.035, 0.008), { ...dark, p: [0.05, 0, 0.145] }, 0, 0);
}
/** Rękojeść z krótkim ostrzem na ziemi: sama byłaby z góry niewidoczna. */
export function saberOnGround(b: GeoBuilder): void {
  hilt(b);
  b.add(capsule(0.03, 0.78, 10), { ...glow(TEAL, 1.6), p: [0, 0, 0.57], r: [Math.PI / 2, 0, 0] });
  b.add(capsule(0.022, 0.8, 8), { ...glow(0xe8fdff, 3), p: [0, 0.014, 0.57], r: [Math.PI / 2, 0, 0] });
}
