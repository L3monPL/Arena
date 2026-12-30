import type { Vector3 } from 'three';
import { pushOut } from '../../shared/movement';
import type { Occluder } from './statics';

/** Mniejszy od promienia gracza: samo stanie przy ścianie nie uruchamia przenikania. */
const PAD = 0.42;

function hides(o: Occluder, x: number, y: number, z: number, cam: Vector3): boolean {
  // Najdalszy punkt linii wzroku, który sięga jeszcze poniżej szczytu bryły
  const far = (o.top - y) / (cam.y - y), reach = o.r + PAD;
  if (far <= 0 || Math.abs(o.obstacle.x - x) > reach + Math.abs(cam.x - x) * far || o.obstacle.z < z - reach || o.obstacle.z > z + (cam.z - z) * far + reach) return false;
  for (const y0 of [y + 0.1, y + 1.6]) {
    const tMax = (o.top - y0) / (cam.y - y0);
    if (tMax <= 0) return false;
    for (let k = 1; k <= 14; k++) {
      const t = (tMax * k) / 14;
      if (pushOut(x + (cam.x - x) * t, z + (cam.z - z) * t, PAD, o.obstacle)) return true;
    }
  }
  return false;
}

/** Płynnie wygasza bryły, które stoją między kamerą a graczem na wysokości y. */
export function updateOcclusion(list: readonly Occluder[], fades: Float32Array, x: number, y: number, z: number, cam: Vector3, dt: number): void {
  for (const o of list) {
    const want = hides(o, x, y, z, cam) ? 1 : 0, cur = fades[o.index];
    if (want || cur > 0) fades[o.index] = want || cur > 0.004 ? cur + (want - cur) * (1 - Math.exp(-(want ? 9 : 5) * dt)) : 0;
  }
}
