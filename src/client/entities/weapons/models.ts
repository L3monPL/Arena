import type { BufferGeometry } from 'three';
import { WEAPONS } from '../../../shared/config';
import type { WeaponId } from '../../../shared/types';
import { GeoBuilder, type V3 } from '../geo';
import { BLADE, disposeBlades } from './blade';
import { blaster, hilt, lance, rifle, rotary, rotaryBarrels, saberOnGround, scatter } from './space';

/** Początek układu = prawa dłoń na chwycie, +Z = lufa. */
export interface WeaponModel {
  geo: BufferGeometry;
  /** Lufy lasera obrotowego jako osobna siatka, bo się obracają. */
  spin: BufferGeometry | null;
  spinY: number;
  muzzleY: number;
  muzzleZ: number;
  fore: V3;
}

function make(fn: (b: GeoBuilder) => void): BufferGeometry {
  const b = new GeoBuilder();
  fn(b);
  return b.build(false);
}

const PARTS: Record<WeaponId, (b: GeoBuilder) => void> = { blaster, scatter, rifle, lance, rotary, saber: saberOnGround };
let models: Record<WeaponId, WeaponModel> | null = null;

export function weaponModels(): Record<WeaponId, WeaponModel> {
  return models ??= {
    blaster: { geo: make(blaster), spin: null, spinY: 0, muzzleY: 0.1, muzzleZ: 0.43, fore: [0, 0, 0.1] },
    scatter: { geo: make(scatter), spin: null, spinY: 0, muzzleY: 0.085, muzzleZ: 0.68, fore: [0.01, 0.0, 0.32] },
    rifle: { geo: make(rifle), spin: null, spinY: 0, muzzleY: 0.095, muzzleZ: 0.8, fore: [0.01, 0.025, 0.34] },
    lance: { geo: make(lance), spin: null, spinY: 0, muzzleY: 0.092, muzzleZ: 0.95, fore: [0.01, 0.015, 0.33] },
    rotary: { geo: make(rotary), spin: make((b) => rotaryBarrels(b)), spinY: 0.03, muzzleY: 0.03, muzzleZ: 0.78, fore: [0.02, 0.22, 0.2] },
    saber: { geo: make(hilt), spin: null, spinY: 0, muzzleY: 0, muzzleZ: BLADE.z, fore: [0, 0, -0.06] },
  };
}
/** Kompletna broń w jednej siatce, na ziemię. */
export function weaponLootGeometry(w: WeaponId): BufferGeometry {
  const b = new GeoBuilder();
  PARTS[w](b);
  if (w === 'rotary') rotaryBarrels(b, 0.03);
  return b.build(false).translate(0, 0, w === 'saber' ? -0.42 : -(WEAPONS[w].muzzle - 0.6) * 0.35);
}
export function disposeWeaponModels(): void {
  for (const m of Object.values(models ?? {})) { m.geo.dispose(); m.spin?.dispose(); }
  models = null;
  disposeBlades();
}
