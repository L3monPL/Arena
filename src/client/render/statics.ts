import type { Material } from 'three';
import type { GameMap, Obstacle } from '../../shared/types';
import { Chunks, type Lod } from './chunks';
import { MAX_FADES } from './materials';
import type { WorldTheme } from './themes/theme';

export interface Occluder { obstacle: Obstacle; index: number; top: number; /** Promień opisany. */ r: number }
export interface Statics extends Lod { occluders: Occluder[] }

const CELL = 21;

export function createStatics(map: GameMap, mat: Material, theme: WorldTheme): Statics {
  const chunks = new Chunks(CELL), occluders: Occluder[] = [];
  for (const o of map.obstacles) {
    const [w, d] = o.shape.type === 'box' ? [o.shape.w, o.shape.d] : [o.shape.r, o.shape.r];
    let fade = 0;
    if (theme.fades(o) && occluders.length < MAX_FADES - 1) {
      fade = occluders.length + 1;
      occluders.push({ obstacle: o, index: fade, top: o.height + (theme.extraTop[o.kind] ?? 0), r: o.shape.type === 'box' ? Math.hypot(w, d) / 2 : w });
    }
    chunks.put(o.x, o.z, o.id * 7919, (b) => b.at(o.x, 0, o.z, -o.rot, () => theme.draw[o.kind]?.(b, w, d, o.height, o)), fade);
  }
  return { ...chunks.build(mat), occluders };
}
