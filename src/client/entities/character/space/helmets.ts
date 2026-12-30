import { SphereGeometry, type BufferGeometry } from 'three';
import { ball, capsule, lathe, rbox, rod, torus, type GeoBuilder, type V3 } from '../../geo';
import { smooth } from '../../math';
import { glow } from '../../weapons/spaceKit';
import { B, DIM, type RigSpec } from '../rig';
import type { SpaceDef } from './skins';

const Y = DIM.headY + 0.02, R = 0.265;
const hard = { rough: 0.3, metal: 0.4 };

/** Wycinek kuli z przodu: szerokość a po obu stronach osi, od kąta t0 do t1 liczonego od góry. */
const patch = (r: number, a: number, t0: number, t1: number): BufferGeometry =>
  new SphereGeometry(r, 14, 6, Math.PI / 2 - a, a * 2, t0, t1 - t0);

function visor(b: GeoBuilder, s: SpaceDef, a = 0.95, t0 = 1.12, t1 = 1.92): void {
  b.add(patch(R + 0.012, a + 0.1, t0 - 0.1, t1 + 0.1), { c: s.dark, p: [0, Y, 0.008], bone: B.head, ...hard });
  // Jaśniejszy wizjer zdradza z daleka, w którą stronę patrzy postać
  b.add(patch(R + 0.022, a, t0, t1), { ...glow(s.visor, 1.1), shade: [0.45, 1.25], p: [0, Y, 0.01], bone: B.head });
}

/** Pas przez środek hełmu; osobna bryła, bo kolor wierzchołków dałby poszarpaną krawędź. */
const stripe = (b: GeoBuilder, c: number, w: number, zs: number): GeoBuilder =>
  b.add(torus(R - 0.012, 0.025, 20, Math.PI * 0.78), { c, p: [0, Y, 0], r: [0, -Math.PI / 2, 0.62], s: [zs, 1.02, w / 0.025], bone: B.head, ...hard });

export function addHelmet(b: GeoBuilder, s: SpaceDef, rig: RigSpec): void {
  KINDS[s.helmet](b, s);
  if (s.hair !== undefined) hair(b, s.hair, s.glow, rig, s.helmet === 'pods');
}

/** Warkocz albo kucyk wychodzący z tyłu hełmu. */
function hair(b: GeoBuilder, c: number, band: number, rig: RigSpec, braid: boolean): void {
  const [tx, ty, tz] = rig.tail, z = tz - 0.075;
  b.add(torus(0.065, 0.02, 12), { ...glow(band, 1.4), p: [tx, ty, z + 0.02], bone: B.tail1 });
  if (braid) for (let i = 0; i < 6; i++) b.add(ball(0.078 - i * 0.006, 10, 7), { c, p: [tx, ty - 0.03 - i * 0.075, z - 0.02], s: [1.05, 0.8, 0.9], bone: i < 3 ? B.tail1 : B.tail2, rough: 0.5 });
  else b.add(lathe([[0, -0.48], [0.04, -0.4], [0.095, -0.22], [0.1, -0.1], [0.055, 0], [0, 0.02]], 12, 14), {
    c, p: [tx, ty, z - 0.02], s: [1, 1, 0.8], rough: 0.5,
    w: (v) => { const k = smooth(ty - 0.12, ty - 0.28, v.y); return [B.tail1, 1 - k, B.tail2, k]; },
  });
}

const KINDS: Record<SpaceDef['helmet'], (b: GeoBuilder, s: SpaceDef) => void> = {
  crest(b, s) {
    b.add(ball(R, 22, 14), { c: s.shell, p: [0, Y, 0], s: [1, 1.03, 1.05], bone: B.head, ...hard });
    visor(b, s);
    // Grzebień wzdłuż osi patrzenia: z góry działa jak strzałka
    b.add(torus(R + 0.02, 0.05, 20, Math.PI * 0.72), { c: s.mark, p: [0, Y, -0.015], r: [0, -Math.PI / 2, 0.72], s: [1.04, 1.06, 1], bone: B.head, rough: 0.6 });
    b.pair(() => rod(0.085, 0.07, 0.06, 12), { c: 0xe8b44a, p: [0.24, Y - 0.01, -0.01], r: [0, Math.PI / 2, 0], metal: 1, rough: 0.3 }, B.head, B.head);
  },
  pods(b, s) {
    b.add(ball(R, 22, 14), { c: s.shell, p: [0, Y, 0], s: [1, 1.02, 1.05], bone: B.head, ...hard });
    stripe(b, s.mark, 0.065, 1.05);
    visor(b, s, 1.05, 1.05, 1.85);
    b.pair(() => ball(0.115, 14, 10), { c: s.mark, p: [0.26, Y, -0.02], s: [0.7, 1.1, 1.1], ...hard }, B.head, B.head);
    b.pair(() => capsule(0.013, 0.28, 6), { c: s.dark, p: [0.3, Y + 0.21, -0.09], r: [-0.4, 0, -0.2] }, B.hat, B.hat);
    b.pair(() => ball(0.042, 10, 8), { ...glow(s.glow, 2.8), p: [0.33, Y + 0.35, -0.145] }, B.hat, B.hat);
  },
  spire(b, s) {
    // Wydłużona potylica odchylona do tyłu i w górę
    const up = 0.5, sy = 1.14, sz = 1.42, at: V3 = [0, Y + 0.045, -0.04];
    b.add(ball(R, 20, 16), { c: s.shell, p: at, r: [up, 0, 0], s: [0.94, sy, sz], bone: B.head, ...hard, shade: [0.7, 1.2], warp: (v) => { if (v.z > 0) v.z *= 0.62; } });
    visor(b, s, 0.8, 1.2, 1.75);
    // Trzy świetlne żebra na grzbiecie: z góry smuga wskazuje tył głowy
    for (let i = 0; i < 4; i++) {
      const a = -0.15 + i * 0.36, y = sy * R * Math.cos(a), z = -sz * R * Math.sin(a);
      b.add(rbox(0.17 - i * 0.025, 0.035, 0.04, 0.012), { ...glow(s.mark, 1.8), p: [0, at[1] + y * Math.cos(up) - z * Math.sin(up), at[2] + y * Math.sin(up) + z * Math.cos(up)], r: [up - a, 0, 0], bone: B.head });
    }
    b.pair(() => rbox(0.05, 0.24, 0.16, 0.02), { c: s.dark, p: [0.235, Y - 0.04, -0.03], r: [0, 0, -0.12], ...hard }, B.head, B.head);
    b.pair(() => rbox(0.02, 0.2, 0.03, 0.008), { ...glow(s.mark), p: [0.265, Y - 0.03, -0.03], r: [0, 0, -0.12] }, B.head, B.head);
  },
  wings(b, s) {
    b.add(ball(R, 22, 14), { c: s.shell, p: [0, Y, 0], s: [1, 1.03, 1.06], bone: B.head, ...hard });
    stripe(b, s.mark, 0.11, 1.06);
    visor(b, s, 1.05, 1.1, 1.85);
    // Skrzydła odchylone do tyłu: z góry kształt litery V wskazuje przód
    b.pair(() => rbox(0.3, 0.05, 0.17, 0.022, 3), { c: s.mark, p: [0.36, Y + 0.06, -0.12], r: [0, 0.6, 0.28], ...hard }, B.head, B.head);
    b.pair(() => rbox(0.27, 0.022, 0.035, 0.01), { ...glow(s.glow, 2.2), p: [0.375, Y + 0.095, -0.075], r: [0, 0.6, 0.28] }, B.head, B.head);
    b.add(lathe([[0, 0], [0.075, 0], [0.055, 0.045], [0, 0.06]], 14), { ...glow(s.visor, 1.8), p: [0, Y + 0.275, 0], bone: B.head });
  },
  fins(b, s) {
    b.add(ball(R, 20, 14), { c: s.shell, p: [0, Y, 0], s: [0.97, 1, 1.1], bone: B.head, ...hard });
    stripe(b, s.mark, 0.08, 1.1);
    visor(b, s, 0.9, 1.15, 1.8);
    b.pair(() => capsule(0.07, 0.36, 10), {
      c: s.shell, p: [0.25, Y + 0.16, -0.14], r: [-0.95, 0, -0.42], s: [0.5, 1, 1.25], ...hard, shade: [0.8, 1.3],
      warp: (v) => { const k = smooth(-0.1, 0.25, v.y); v.x *= 1 - k * 0.6; v.z *= 1 - k * 0.7; },
    }, B.head, B.head);
    b.pair(() => capsule(0.017, 0.26, 6), { ...glow(s.glow, 2.4), p: [0.285, Y + 0.195, -0.12], r: [-0.95, 0, -0.42] }, B.head, B.head);
  },
  miner(b, s) {
    b.add(rbox(0.58, 0.5, 0.54, 0.17, 4), { c: s.shell, p: [0, Y + 0.02, -0.01], bone: B.head, rough: 0.5, metal: 0.2 });
    b.add(rbox(0.44, 0.22, 0.06, 0.05, 3), { c: s.dark, p: [0, Y - 0.01, 0.255], bone: B.head, ...hard });
    b.add(rbox(0.37, 0.15, 0.05, 0.04, 3), { ...glow(s.visor, 1.0), shade: [0.5, 1.2], p: [0, Y - 0.01, 0.272], bone: B.head });
    b.add(rbox(0.16, 0.05, 0.56, 0.02), { c: s.mark, p: [0, Y + 0.265, -0.01], bone: B.head, ...hard });
    // Reflektor nad czołem
    b.add(rod(0.1, 0.12, 0.11, 14), { c: s.dark, p: [0, Y + 0.27, 0.16], r: [-0.25, 0, 0], bone: B.head, ...hard });
    b.add(rod(0.098, 0.098, 0.012, 14), { ...glow(s.glow, 3), p: [0, Y + 0.298, 0.268], r: [-0.25, 0, 0], bone: B.head });
    b.pair(() => rod(0.1, 0.085, 0.07, 12), { c: s.mark, p: [0.27, Y, -0.02], r: [0, Math.PI / 2, 0], ...hard }, B.head, B.head);
    b.pair(() => rbox(0.05, 0.03, 0.2, 0.012), { ...glow(0xff5a3a, 1.8), p: [0.2, Y + 0.262, -0.12] }, B.head, B.head);
  },
  ring(b, s) {
    b.add(ball(R, 22, 15), { c: s.shell, p: [0, Y, 0], s: [0.98, 1.05, 1.02], bone: B.head, rough: 0.2, metal: 0.7 });
    visor(b, s, 0.95, 1.1, 1.8);
    b.add(torus(0.42, 0.04, 34), { c: s.mark, p: [0, Y + 0.06, -0.02], r: [Math.PI / 2 - 0.33, 0, 0], bone: B.hat, metal: 1, rough: 0.25 });
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i - 2) * 0.62;
      b.add(ball(0.045, 10, 8), { ...glow(s.glow, 2.4), p: [Math.sin(a) * 0.42, Y + 0.075 + Math.cos(a) * 0.136, -0.02 + Math.cos(a) * 0.397], bone: B.hat });
    }
    b.add(ball(0.06, 6, 4), { ...glow(s.glow, 2.4), p: [0, Y + 0.3, 0.06], s: [0.8, 1.2, 0.8], bone: B.head });
  },
  hex(b, s) {
    b.add(ball(R - 0.01, 16, 12), { c: s.shell, p: [0, Y - 0.02, 0], bone: B.head, ...hard });
    visor(b, s, 0.85, 1.5, 1.78);
    const y = DIM.hatY - 0.03;
    // Sześciokąt ostrzem do przodu; toNonIndexed daje płaskie ścianki
    const cone = lathe([[0.2, -0.04], [0.4, 0], [0.385, 0.04], [0.2, 0.11], [0, 0.11]], 6).toNonIndexed();
    cone.computeVertexNormals();
    b.add(cone, { c: s.shell, p: [0, y, 0.02], bone: B.hat, ...hard, shade: [0.8, 1.9] });
    b.add(ball(0.2, 14, 9), { c: s.shell, p: [0, y + 0.03, -0.01], s: [1, 0.95, 1.1], bone: B.head, ...hard, shade: [0.8, 1.9] });
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i / 6) * Math.PI * 2, r = 0.4 * Math.cos(Math.PI / 6);
      b.add(rbox(0.385, 0.03, 0.035, 0.01), { ...glow(s.mark, 1.9), p: [Math.sin(a) * r, y + 0.022, 0.02 + Math.cos(a) * r], r: [0, a, 0], bone: B.hat });
    }
    b.add(torus(0.2, 0.022, 14, Math.PI * 0.72), { ...glow(s.mark, 1.8), p: [0, y + 0.03, -0.01], r: [0, -Math.PI / 2, 0.45], s: [1.1, 0.97, 1], bone: B.head });
  },
};
