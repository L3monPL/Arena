import type { Vector3 } from 'three';
import { ball, capsule, lathe, rbox, torus, type GeoBuilder, type V3 } from '../../geo';
import { smooth } from '../../math';
import { glow, HULL } from '../../weapons/spaceKit';
import { cape, coat } from '../outfits';
import { B, DIM, type RigSpec } from '../rig';
import { BODIES } from '../skins';
import { addHelmet } from './helmets';
import { addPack } from './packs';
import { SPACE_SKINS, type SpaceDef } from './skins';

const hard = { rough: 0.38, metal: 0.35 };

/** Kosmiczny zestaw dla skina. */
export function addAstronaut(b: GeoBuilder, skin: number, rig: RigSpec): void {
  const s = SPACE_SKINS[skin], d = BODIES[skin];
  torso(b, s, d.girth, d.female === true, d.cut === 'bulky');
  legs(b, s, d.girth);
  arms(b, s, d.girth, d.female === true);
  if (s.stripes) cape(b, d, rig, s.stripes);
  else if (s.coat) coat(b, d, s.coat.color, s.coat.trim, rig);
  if (s.scarf !== undefined) tails(b, s.scarf, rig);
  addHelmet(b, s, rig);
  addPack(b, s, d.girth);
  props(b);
}

function torso(b: GeoBuilder, s: SpaceDef, g: number, female: boolean, bulky: boolean): void {
  const prof: [number, number][] = female
    ? [[0, 0.72], [0.15, 0.735], [0.2, 0.83], [0.155, 0.98], [0.195, 1.14], [0.205, 1.24], [0.17, 1.34], [0.1, 1.42]]
    : [[0, 0.72], [0.15, 0.735], [0.2, 0.83], [0.205, 0.96], [0.24, 1.12], [0.262, 1.24], [0.22, 1.35], [0.11, 1.42]];
  b.add(lathe(prof, 20, 14), {
    c: (v) => (v.y > 1.06 && v.z > 0 ? s.plate : Math.abs(v.y - 1.0) < 0.035 ? s.dark : s.suit), s: [g, 1, 0.76 * g], rough: 0.6,
    w: (v) => { const k = smooth(0.84, 0.98, v.y); return [B.hips, 1 - k, B.spine, k]; },
    warp: (v) => { if (bulky && v.z > 0) v.z += 0.07 * Math.exp(-(((v.y - 1.02) / 0.14) ** 2)); },
  });
  const front = 0.2 * g;
  b.add(rbox(0.17, 0.13, 0.05, 0.02), { c: s.dark, ...hard, p: [0, 1.2, front], bone: B.spine });
  b.add(rbox(0.11, 0.035, 0.02, 0.008), { ...glow(s.glow), p: [0, 1.225, front + 0.024], bone: B.spine });
  b.add(rbox(0.05, 0.03, 0.02, 0.008), { ...glow(0xff5a4a, 1.6), p: [0.03, 1.175, front + 0.024], bone: B.spine });
  // Pas z ogniwami i kołnierz, na którym siada hełm
  b.add(torus(0.205, 0.038, 20), { c: s.dark, p: [0, 0.885, 0], r: [Math.PI / 2, 0, 0], s: [g * 1.02, 0.82 * g, 1], bone: B.hips, ...hard });
  b.add(rbox(0.1, 0.06, 0.03, 0.012), { ...glow(s.glow, 1.8), p: [0, 0.885, 0.195 * g], bone: B.hips });
  b.pair(() => rbox(0.08, 0.13, 0.1, 0.025), { c: s.plate, p: [0.225 * g, 0.83, 0.03], r: [0, 0, 0.12], ...hard }, B.hips, B.hips);
  b.add(torus(0.16, 0.042, 20), { c: s.plate, p: [0, 1.415, 0.005], r: [Math.PI / 2 + 0.08, 0, 0], bone: B.spine, ...hard });
}

function legs(b: GeoBuilder, s: SpaceDef, g: number): void {
  const kneeY = DIM.hipY - DIM.thigh, k = 0.96 + (g - 1) * 0.5;
  for (const side of [1, -1]) {
    const th = side > 0 ? B.thighL : B.thighR, sh = side > 0 ? B.shinL : B.shinR, ft = side > 0 ? B.footL : B.footR;
    const x = DIM.hipX * side;
    b.add(lathe([[0.07, 0.28], [0.082, 0.36], [0.09, kneeY], [0.106, 0.6], [0.124, 0.74], [0.1, 0.84], [0, 0.88]], 12, 11), {
      c: (v) => (v.y > 0.56 && v.y < 0.61 ? s.dark : s.suit), p: [x, 0, 0], s: [k, 1, k * 1.04],
      w: (v) => { const t = smooth(kneeY - 0.08, kneeY + 0.08, v.y); return [sh, 1 - t, th, t]; },
    });
    b.add(ball(0.075, 10, 7), { c: s.plate, p: [x, kneeY + 0.01, 0.06], s: [0.95, 1.1, 0.65], bone: sh, ...hard });
    b.add(lathe([[0.08, 0.07], [0.09, 0.13], [0.1, 0.25], [0.122, 0.34], [0.118, 0.375], [0.095, 0.38]], 14, 8), { c: s.boots, p: [x, 0, 0], bone: sh, rough: 0.45, shade: [0.75, 1.15] });
    b.add(torus(0.113, 0.013, 14), { ...glow(s.glow, 1.5), p: [x, 0.3, 0], r: [Math.PI / 2, 0, 0], bone: sh });
    b.add(capsule(0.088, 0.14, 12), {
      c: s.boots, p: [x, 0.085, 0.055], r: [Math.PI / 2, 0, 0], bone: ft, rough: 0.45, shade: [0.65, 1.2],
      // Lokalnie +Y to czubek buta, a -Z to góra
      warp: (v) => { v.x *= v.y > 0 ? 1.12 : 0.98; if (v.z < 0 && v.y > 0) v.z *= 1 - v.y * 1.8; if (v.z > 0) v.z *= 0.9; },
    });
    b.add(rbox(0.19, 0.04, 0.33, 0.018), { c: s.plate, p: [x, 0.022, 0.055], bone: ft });
  }
}

function arms(b: GeoBuilder, s: SpaceDef, g: number, female: boolean): void {
  const elbow = DIM.shoulderY - DIM.upper, wrist = elbow - DIM.fore, k = female ? 0.88 : 0.98 + (g - 1) * 0.35;
  const sleeve = s.coat?.color ?? s.suit;
  for (const side of [1, -1]) {
    const up = side > 0 ? B.uarmL : B.uarmR, fo = side > 0 ? B.farmL : B.farmR, ha = side > 0 ? B.handL : B.handR;
    const x = DIM.shoulderX * side;
    b.add(lathe([[0.068, wrist + 0.05], [0.086, wrist + 0.09], [0.084, elbow - 0.1], [0.086, elbow], [0.098, elbow + 0.13], [0.116, 1.27], [0.1, 1.36], [0, 1.41]], 12, 13), {
      c: sleeve, p: [x, 0, 0], s: [k, 1, k],
      w: (v) => { const t = smooth(elbow - 0.07, elbow + 0.07, v.y); return [fo, 1 - t, up, t]; },
    });
    // Naramiennik: z góry to najlepiej widoczny kawałek pancerza
    b.add(ball(0.148, 14, 9), { c: s.plate, p: [x + side * 0.015, 1.33, 0], s: [k, 0.72, 1.05], bone: up, ...hard });
    b.add(rbox(0.045, 0.03, 0.16, 0.012), { ...glow(s.glow), p: [x + side * 0.05, 1.428, 0], r: [0, 0, -side * 0.32], bone: up });
    b.add(lathe([[0.084, 0], [0.108, 0.015], [0.106, 0.15], [0.088, 0.165]], 14), { c: s.plate, p: [x, wrist + 0.05, 0], s: [k, 1, k], bone: fo, ...hard });
    b.add(torus(0.106 * k, 0.012, 14), { ...glow(s.glow, 1.8), p: [x, wrist + 0.11, 0], r: [Math.PI / 2, 0, 0], bone: fo });
    b.add(ball(0.084, 12, 10), { c: s.gloves, p: [x, wrist - 0.02, 0.005], s: [0.85, 1.05, 1.05], bone: ha, rough: 0.5 });
    b.add(capsule(0.037, 0.075, 8), { c: s.gloves, p: [x - side * 0.015, wrist - 0.075, 0.04], r: [Math.PI / 2 - 0.5, 0, 0], s: [1.5, 1, 1], bone: ha, rough: 0.5 });
    b.add(capsule(0.027, 0.05, 6), { c: s.gloves, p: [x - side * 0.06, wrist - 0.01, 0.055], r: [1.0, 0, side * 0.4], bone: ha, rough: 0.5 });
  }
}

/** Dwie wstęgi na kościach chusty ze świecącym zakończeniem. */
function tails(b: GeoBuilder, c: number, rig: RigSpec): void {
  const [tx, ty, tz] = rig.tail;
  const w = (v: Vector3): number[] => { const k = smooth(ty - 0.08, ty - 0.24, v.y); return [B.tail1, 1 - k, B.tail2, k]; };
  for (const dx of [-0.06, 0.06]) {
    const r: V3 = [0, 0, dx * 3];
    b.add(rbox(0.085, 0.4, 0.018, 0.008, 3), { c, p: [tx + dx, ty - 0.17, tz - 0.05], r, w });
    b.add(rbox(0.09, 0.035, 0.024, 0.006), { ...glow(c, 1.6), p: [tx + dx * 1.5, ty - 0.35, tz - 0.05], r, w });
  }
}

/** Wstrzykiwacz na kości rekwizytu, chowany skalą. */
function props(b: GeoBuilder): void {
  const x = DIM.shoulderX, y = 0.6, z = 0.06;
  b.add(lathe([[0, -0.1], [0.05, -0.1], [0.056, -0.08], [0.056, 0.06], [0.03, 0.09], [0.012, 0.1], [0.008, 0.19], [0, 0.19]], 12), { c: HULL, p: [x, y, z], bone: B.bottle, ...hard });
  b.add(lathe([[0.06, -0.05], [0.06, 0.04]], 12), { ...glow(0x3dff8a), p: [x, y, z], bone: B.bottle });
}
