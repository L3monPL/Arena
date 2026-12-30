import { Color } from 'three';
import { WAVE } from '../../../shared/config';
import { rand } from '../math';
import { F } from './atlas';
import type { Particles, Preset } from './particles';

const c = (h: number): Color => new Color(h);
const WHITE = c(0xffffff);
/** Barwa błysku światła, kolejność jak WAVE_FX. */
export const WAVE_LIGHT = [0x55d8ff, 0x9fe8ff, 0x2fb8ff, 0xa06bff, 0xff4fc8, 0xff7a1f, 0xb04dff].map(c);

const DUST: Preset = { frame: F.puff, life: 0.6, size: [0.4, 1.1], color: [c(0x8f86b8), c(0x5d5688)], alpha: 0.4, add: 0, drag: 3 };
const spark = (a: Color, b: Color, grav: number, size = 0.24): Preset => ({ frame: F.spark, life: 0.7, size: [size, 0.04], color: [a, b], alpha: 1, add: 0.85, drag: 2, grav, spin: 3, gain: 1.9 });
const streak = (b: Color): Preset => ({ frame: F.streak, life: 0.35, size: [0.09, 0.03], color: [WHITE, b], alpha: 1, add: 0.9, drag: 1, grav: 5, stretch: 0.05, gain: 2 });
/** Cząstki wyrzucane przez czoło: preset, prędkość pozioma i pionowa (od–do). */
type Burst = [presets: Preset[], count: number, v: [number, number], up: [number, number]];
const BURSTS: Burst[][] = [
  [],
  [[[spark(WHITE, c(0x6fd0ff), 1.5)], 26, [4, 13], [0.5, 4]], [[{ ...DUST, color: [c(0xcdf2ff), c(0x7fb8ff)], alpha: 0.35, life: 0.9 }], 12, [3, 10], [0, 0.8]]],
  [[[{ frame: F.glow, life: 0.75, size: [0.22, 0.08], color: [c(0xe8ffff), c(0x2fa8ff)], alpha: 0.9, add: 0.5, drag: 0.6, grav: 11, gain: 1.4 }], 44, [4, 12], [2, 6.5]]],
  [[[streak(c(0x9a5bff))], 34, [5, 16], [0, 7]]],
  [[[0xff2f6d, 0xffb01f, 0x4dff6a, 0x2fc8ff, 0xb04dff].map((h) => spark(WHITE, c(h), 3, 0.34)), 36, [3, 12], [2, 6]]],
  [[[{ frame: F.glow, life: 1.1, size: [0.16, 0.03], color: [c(0xffd070), c(0xff3a08)], alpha: 1, add: 0.95, drag: 1.8, grav: -2.5, gain: 2.2 }], 40, [2, 11], [0.5, 3.5]],
    [[{ ...DUST, color: [c(0x4a2a30), c(0x1c1420)], alpha: 0.45, life: 1.1, grav: -1.2 }], 8, [2, 9], [0.3, 1.2]]],
  [],
];
const SUCKED: Preset = { ...streak(c(0xc06bff)), life: 0.42, grav: 0, drag: 0, stretch: 0.09 };

/** Cząstki fali. `many` przycina ich liczbę do jakości grafiki. */
export function waveBurst(out: Particles, kind: number, x: number, z: number, angle: number, many: (n: number) => number): void {
  if (kind === 6) {
    // Czarna dziura wciąga: smugi lecą z brzegu wiru do środka
    const cx = x + Math.cos(angle) * 3, cz = z + Math.sin(angle) * 3;
    for (let i = many(40); i > 0; i--) {
      const a = rand(0, 6.283), r = rand(1.5, 2.5), v = r / 0.42, y = rand(0.2, 2);
      out.emit(SUCKED, cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, -Math.cos(a + 0.5) * v, (1.15 - y) / 0.42, -Math.sin(a + 0.5) * v);
    }
    return;
  }
  for (const [presets, n, v, up] of [...BURSTS[kind]!, [[DUST], kind ? 10 : 22, [7, 15], [0, 1.2]] as Burst]) {
    for (let i = many(n); i > 0; i--) {
      const a = angle + rand(-WAVE.arc, WAVE.arc), s = rand(v[0], v[1]);
      out.emit(presets[i % presets.length]!, x + Math.cos(a) * 0.8, 0.25, z + Math.sin(a) * 0.8, Math.cos(a) * s, rand(up[0], up[1]), Math.sin(a) * s);
    }
  }
}
