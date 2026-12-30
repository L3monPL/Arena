import { Color, type Vector3 } from 'three';
import { BLADE_FX } from '../../../shared/style';
import { rand } from '../math';
import { F } from './atlas';
import type { Particles, Preset } from './particles';

const WHITE = new Color(0xffffff), EMBER = new Color(0xffc860), SOOT = new Color(0x2a2140), NIGHT = new Color(0x0c0818);

const make = (kind: number, c: Color): Preset | null => {
  switch (kind) {
    case BLADE_FX.unstable: return { frame: F.streak, life: 0.26, size: [0.07, 0.03], color: [WHITE, c], alpha: 1, add: 0.9, grav: 6, stretch: 0.045, gain: 2 };
    case BLADE_FX.fire: return { frame: F.puff, life: 0.42, size: [0.3, 0.06], color: [EMBER, c], alpha: 0.75, add: 0.85, drag: 1.5, grav: -3.2, spin: 2, gain: 1.7 };
    case BLADE_FX.dark: return { frame: F.puff, life: 0.55, size: [0.16, 0.42], color: [SOOT, NIGHT], alpha: 0.55, add: 0, drag: 2, grav: -0.7, spin: 1.5 };
    case BLADE_FX.glitter: return { frame: F.spark, life: 0.7, size: [0.3, 0.04], color: [WHITE, c], alpha: 1, add: 0.85, drag: 2, grav: 0.8, spin: 3, gain: 1.8 };
    default: return null;
  }
};
/** Kolor należy do postaci, więc jej zestaw znika razem z nią. */
const cache = new WeakMap<Color, Preset | null>();

/** Cząstki z ostrza; w zamachu sypie się ich więcej. Kolor jednej postaci zawsze ma ten sam efekt. */
export function bladeFx(out: Particles, kind: number, c: Color, base: Vector3, tip: Vector3, swinging: boolean): void {
  let p = cache.get(c);
  if (p === undefined) cache.set(c, (p = make(kind, c)));
  if (!p) return;
  const v = kind === BLADE_FX.unstable ? 2.6 : 0.5;
  for (let i = swinging ? 5 : kind === BLADE_FX.fire ? 2 : 1; i > 0; i--) {
    const k = rand(0.05, 1);
    out.emit(p, base.x + (tip.x - base.x) * k, base.y + (tip.y - base.y) * k, base.z + (tip.z - base.z) * k, rand(-v, v), rand(0, v), rand(-v, v));
  }
}
