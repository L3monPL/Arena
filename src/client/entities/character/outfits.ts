import type { Vector3 } from 'three';
import { ball, shell, type GeoBuilder, type WeightFn } from '../geo';
import { smooth } from '../math';
import { B, type RigSpec } from './rig';
import type { BodyDef } from './skins';

/** Wagi czterech klap materiału: cos^2 i sin^2 sumują się do 1. */
export function clothWeights(pivotY: number, depth: number, parent: number): WeightFn {
  return (v: Vector3) => {
    const f = smooth(pivotY + 0.02, pivotY - depth, v.y), a = Math.atan2(v.x, v.z);
    const c = Math.cos(a), s = Math.sin(a);
    return [parent, 1 - f, c > 0 ? B.clothF : B.clothB, f * c * c, s > 0 ? B.clothL : B.clothR, f * s * s];
  };
}

export function coat(b: GeoBuilder, d: BodyDef, color: number, trim: number, rig: RigSpec): void {
  const g = d.girth, long = d.cut === 'long', gown = d.cut === 'gown', hem = long ? 0.36 : gown ? 0.3 : 0.74;
  const flare = long ? 0.36 : gown ? 0.42 : 0.27, waist = d.female ? 0.19 : 0.232, gap = gown ? 0.42 : 0.4;
  const body: [number, number][] = [[flare, hem], [(flare + waist) / 2 + 0.02, (hem + 0.92) / 2], [waist, 0.95], [d.female ? 0.222 : 0.27, 1.14], [d.female ? 0.232 : 0.29, 1.25], [0.245, 1.35], [0.13, 1.43]];
  const cloth = clothWeights(rig.clothY, long || gown ? 0.3 : 0.12, B.hips);
  b.add(shell(body, 0.022, 32, 16, gap, Math.PI * 2 - gap * 2), {
    c: (v) => {
      const a = Math.abs(Math.atan2(v.x, v.z));
      return v.y < hem + 0.06 || a < gap + 0.13 ? trim : color;
    },
    s: [g, 1, 0.8 * g], rough: 0.88, shade: [0.66, 1.14],
    w: (v) => {
      const k = smooth(0.9, 1.0, v.y);
      return k > 0.001 && v.y > rig.clothY ? [B.hips, 1 - k, B.spine, k] : cloth(v);
    },
    warp: (v) => {
      const a = Math.atan2(v.x, v.z), low = smooth(0.92, hem, v.y);
      const f = 1 + 0.07 * low * Math.sin(a * 9);
      v.x *= f; v.z *= f;
      // Rozcięcie z przodu rozszerza się ku dołowi
      if (v.z > 0) v.x += Math.sign(v.x) * low * 0.07 * (v.z / flare);
      if (d.female && v.z > 0) v.z += 0.06 * Math.exp(-(((v.y - 1.19) / 0.08) ** 2));
    },
  });
  // Postawiony kołnierz i klapy
  b.add(shell([[0.12, 1.36], [0.17, 1.42], [0.205, 1.48]], 0.02, 24, 6, 0.6, Math.PI * 2 - 1.2), { c: d.cut === 'jacket' ? trim : color, s: [1.02, 1, 0.95], bone: B.spine, shade: [0.8, 1.25] });
  if (gown) b.pair(() => ball(0.115, 14, 10), { c: color, p: [0.27, 1.32, 0], s: [1, 0.95, 1.05] }, B.uarmL, B.uarmR);
  if (long && !d.plainShoulders) {
    // Krótka pelerynka na ramionach
    b.add(shell([[0.35, 1.12], [0.33, 1.24], [0.22, 1.37], [0.13, 1.42]], 0.02, 26, 7, 0.75, Math.PI * 2 - 1.5), {
      c: (v) => (v.y < 1.155 ? trim : color), s: [1.06 * g, 1, 0.84 * g], bone: B.spine, shade: [0.72, 1.2],
    });
  }
}

/** Peleryna na plecach: otwarta z przodu i węższa ku dołowi, żeby ręce z bronią i łokcie jej nie przebijały. */
export function cape(b: GeoBuilder, d: BodyDef, rig: RigSpec, stripes: number[]): void {
  const g = d.girth, hem = 0.7, top = 1.44, open = 1.3;
  /** O ile opada brzeg peleryny na plecach. */
  const dropBy = 0.15;
  const dropAt = (y: number, x: number, z: number): number =>
    dropBy * Math.cos(Math.atan2(x, z)) ** 2 * smooth(1.36, 0.86, y);
  /** Jaką część połowy obwodu zajmuje materiał na danej wysokości. */
  const spread = (y: number): number => 1 - 0.36 * smooth(1.36, 1.12, y);
  b.add(shell([[0.47, hem], [0.45, 0.86], [0.415, 1.0], [0.375, 1.14], [0.32, 1.27], [0.23, 1.37], [0.12, top]], 0.02, 32, 30, open, Math.PI * 2 - open * 2), {
    c: (v) => {
      // Pasy liczone sprzed opuszczenia brzegu, inaczej ząbkują
      let y = v.y;
      const x = v.x / 1.04, z = v.z / 0.9;
      for (let i = 0; i < 4; i++) y = v.y + dropAt(y, x, z);
      const edge = (Math.PI - Math.abs(Math.atan2(x, z))) / spread(y) > Math.PI - open - 0.13;
      return edge ? stripes[0] : stripes[Math.min(stripes.length - 1, Math.max(0, Math.floor(((y + 1e-3 - hem) / (top - hem)) * stripes.length)))];
    },
    s: [1.04 * g, 1, 0.9 * g], rough: 0.95, shade: [0.72, 1.16], w: clothWeights(rig.clothY, 0.32, B.spine),
    warp: (v) => {
      const y0 = v.y, a0 = Math.atan2(v.x, v.z), side = Math.sign(a0) || 1, a = side * (Math.PI - (Math.PI - Math.abs(a0)) * spread(y0));
      const r = Math.hypot(v.x, v.z) * (1 + 0.05 * smooth(1.2, 0.85, y0) * Math.sin(a * 8 + 0.6));
      v.x = Math.sin(a) * r; v.z = Math.cos(a) * r;
      v.y -= dropAt(y0, v.x, v.z);
    },
  });
}
