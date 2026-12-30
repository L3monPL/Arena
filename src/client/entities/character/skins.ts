import type { RigSpec } from './rig';

/** Sylwetka i krój okrycia; kolory i hełmy opisuje space/skins.ts w tej samej kolejności. */
export interface BodyDef {
  female?: boolean;
  /** Skala całej postaci i szerokość tułowia. */
  tall: number;
  girth: number;
  cut: 'long' | 'cape' | 'jacket' | 'gown' | 'bulky';
  /** Długi płaszcz bez pelerynki na ramionach. */
  plainShoulders?: boolean;
  /** Warkocz albo kucyk wychodzący z hełmu. */
  hairTail?: boolean;
}

export const BODIES: BodyDef[] = [
  { tall: 1.0, girth: 1.05, cut: 'long', plainShoulders: true },
  { female: true, tall: 0.95, girth: 0.92, cut: 'cape', hairTail: true },
  { tall: 1.08, girth: 0.86, cut: 'long' },
  { tall: 0.98, girth: 1.12, cut: 'cape' },
  { female: true, tall: 0.98, girth: 0.95, cut: 'jacket', hairTail: true },
  { tall: 0.93, girth: 1.28, cut: 'bulky' },
  { female: true, tall: 0.97, girth: 0.93, cut: 'gown' },
  { tall: 1.03, girth: 1.08, cut: 'long' },
];

export function rigOf(d: BodyDef): RigSpec {
  const cape = d.cut === 'cape', hair = d.hairTail === true;
  return {
    cloth: cape ? 'spine' : 'hips', clothY: cape ? 1.24 : 0.94,
    tail: hair ? [0, 1.55, -0.2] : [0.05, 1.38, (d.cut === 'long' && !d.plainShoulders ? -0.29 : -0.245) * d.girth], tailLen: hair ? 0.2 : 0.16, tailOnHead: hair,
  };
}
