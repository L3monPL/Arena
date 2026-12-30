import { ball, capsule, rbox, rod, torus, type GeoBuilder } from '../../geo';
import { glow, HULL, ORANGE } from '../../weapons/spaceKit';
import { B } from '../rig';
import type { SpaceDef } from './skins';

const hard = { rough: 0.38, metal: 0.35 };

export function addPack(b: GeoBuilder, s: SpaceDef, g: number): void {
  const z = -0.24 * g, S = B.spine, o = { bone: S, ...hard };
  switch (s.pack) {
    case 'slim':
      b.add(rbox(0.36, 0.44, 0.16, 0.05, 3), { c: s.plate, p: [0, 1.17, z - 0.08], ...o });
      b.add(rbox(0.2, 0.06, 0.17, 0.02), { c: s.dark, p: [0, 1.38, z - 0.08], ...o });
      b.pair(() => rbox(0.05, 0.3, 0.03, 0.012), { ...glow(s.glow), p: [0.1, 1.2, z - 0.16] }, S, S);
      b.pair(() => rbox(0.05, 0.03, 0.1, 0.012), { ...glow(s.glow), p: [0.13, 1.392, z - 0.08] }, S, S);
      if (s.helmet === 'hex') {
        b.add(rod(0.014, 0.008, 0.55, 6), { c: s.dark, p: [-0.15, 1.36, z - 0.1], r: [-Math.PI / 2 - 0.25, 0, 0], ...o });
        b.add(ball(0.032, 8, 6), { ...glow(s.glow, 2.8), p: [-0.15, 1.9, z - 0.24], bone: S });
      }
      break;
    case 'roll':
      b.add(rod(0.095, 0.095, 0.5, 14, 0.02), { c: s.mark, p: [-0.25, 1.36, z - 0.16], r: [0, Math.PI / 2, 0], ...o });
      b.pair(() => torus(0.098, 0.018, 14), { ...glow(s.glow, 1.8), p: [0.17, 1.36, z - 0.16], r: [0, Math.PI / 2, 0] }, S, S);
      break;
    case 'staff':
      b.add(rbox(0.26, 0.3, 0.12, 0.04, 2), { c: s.dark, p: [0, 1.2, z - 0.1], ...o });
      b.add(rod(0.022, 0.022, 1.12, 8), { c: s.plate, p: [0.32, 0.66, z - 0.14], r: [-Math.PI / 2, -0.42, 0], ...o });
      b.add(torus(0.1, 0.022, 16, Math.PI * 1.5), { c: s.mark, p: [-0.17, 1.76, z - 0.14], r: [0, 0, 0.42 - Math.PI / 4], ...o });
      b.add(ball(0.075, 6, 4), { ...glow(s.glow, 2.8), p: [-0.17, 1.76, z - 0.14], s: [0.8, 1.35, 0.8], bone: S });
      break;
    case 'tanks':
      b.add(rbox(0.46, 0.44, 0.14, 0.05, 3), { c: s.dark, p: [0, 1.13, z - 0.05], ...o });
      b.pair(() => capsule(0.115, 0.34, 14), { c: s.plate, p: [0.14, 1.17, z - 0.17], ...hard }, S, S);
      b.pair(() => torus(0.118, 0.018, 14), { ...glow(s.glow), p: [0.14, 1.24, z - 0.17], r: [Math.PI / 2, 0, 0] }, S, S);
      b.add(rod(0.03, 0.03, 0.5, 8), { c: s.mark, p: [-0.25, 1.46, z - 0.1], r: [0, Math.PI / 2, 0], ...o });
      // Wiertło sterczące w bok, żeby plecak nie był symetryczny
      b.add(rod(0.06, 0.05, 0.24, 10), { c: HULL, p: [0.3, 1.3, z - 0.12], r: [-1.1, 0.5, 0], ...o });
      b.add(rod(0.075, 0.008, 0.2, 7), { ...glow(ORANGE, 1.5), p: [0.352, 1.51, z - 0.02], r: [-1.1, 0.5, 0], bone: S });
      break;
    case 'jets':
      b.add(rbox(0.2, 0.3, 0.12, 0.03), { c: s.dark, p: [0, 1.2, z - 0.06], ...o });
      b.pair(() => rod(0.055, 0.09, 0.36, 12), { c: s.plate, p: [0.15, 1.38, z - 0.08], r: [Math.PI / 2 + 0.25, 0, 0], ...hard }, S, S);
      b.pair(() => rod(0.07, 0.05, 0.03, 12), { ...glow(s.glow, 2.6), p: [0.15, 1.033, z - 0.168], r: [Math.PI / 2 + 0.25, 0, 0] }, S, S);
      b.pair(() => ball(0.055, 10, 8), { ...glow(s.glow, 1.6), p: [0.15, 1.385, z - 0.08] }, S, S);
      break;
    case 'orb':
      b.add(torus(0.15, 0.035, 20), { c: s.plate, p: [0, 1.2, z - 0.08], ...o, metal: 1 });
      b.add(ball(0.13, 14, 10), { ...glow(s.glow, 1.7), shade: [0.6, 1.2], p: [0, 1.2, z - 0.07], s: [1, 1, 0.75], bone: S });
      break;
    case 'none': break;
  }
}
