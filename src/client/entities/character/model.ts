import type { BufferGeometry } from 'three';
import { GeoBuilder } from '../geo';
import { BODIES, rigOf } from './skins';
import { addAstronaut } from './space/astronaut';

const cache = new Map<number, BufferGeometry>();

export function skinGeometry(skin: number): BufferGeometry {
  let g = cache.get(skin);
  if (!g) {
    const b = new GeoBuilder();
    addAstronaut(b, skin, rigOf(BODIES[skin]));
    g = b.build(true);
    cache.set(skin, g);
  }
  return g;
}
export function disposeSkinGeometries(): void {
  for (const g of cache.values()) g.dispose();
  cache.clear();
}
