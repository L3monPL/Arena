import { Mesh, Vector3, type BufferGeometry, type Material } from 'three';
import { ball, capsule, GeoBuilder, lathe, rbox, slab } from '../geo';
import { glow, HULL, HULL_DARK, MAGENTA, TEAL } from '../weapons/spaceKit';
import { DIM } from './rig';

/** Dysze w układzie kości kręgosłupa, zanim plecak odsunie się od szerokich pleców. */
const NOZZLE = new Vector3(0.27, 0.8 - DIM.spineY, 0);
const hull = { c: HULL, rough: 0.4, metal: 0.4 }, dark = { c: HULL_DARK, rough: 0.45, metal: 0.6 };

let geo: BufferGeometry | null = null;
function geometry(): BufferGeometry {
  if (geo) return geo;
  const b = new GeoBuilder();
  b.add(rbox(0.36, 0.5, 0.22, 0.07, 3), { ...hull, p: [0, 1.22, 0] });
  b.add(rbox(0.16, 0.34, 0.06, 0.02), { c: MAGENTA, rough: 0.5, p: [0, 1.22, -0.1] });
  b.add(ball(0.06, 12, 8), { ...glow(TEAL, 2.8), p: [0, 1.36, -0.13] });
  b.pair(() => capsule(0.125, 0.36, 14), { ...hull, p: [0.27, 1.2, -0.01] }, 0, 0);
  b.pair(() => lathe([[0.128, 0], [0.134, 0.02], [0.134, 0.07], [0.128, 0.09]], 16), { ...glow(TEAL, 2), p: [0.27, 1.3, -0.01] }, 0, 0);
  b.pair(() => lathe([[0.03, 0.06], [0.075, 0.05], [0.115, 0], [0.13, 0], [0.095, 0.14], [0.06, 0.17]], 16), { ...dark, p: [0.27, 0.8, -0.01] }, 0, 0);
  b.pair(() => lathe([[0, 0], [0.09, 0], [0.08, 0.03], [0, 0.04]], 14), { ...glow(TEAL, 3), p: [0.27, 0.815, -0.01] }, 0, 0);
  // Krótkie stateczniki czytelne z góry
  b.pair(() => slab([[0.1, 0], [-0.14, 0], [-0.2, 0.3], [-0.08, 0.3]], 0.035, 0.01), { c: MAGENTA, rough: 0.5, p: [0.36, 1.2, -0.02], r: [Math.PI / 2, 0, -Math.PI / 2] }, 0, 0);
  return (geo = b.build(false).translate(0, -DIM.spineY, 0));
}
export function disposeJetpack(): void { geo?.dispose(); geo = null; }

/** Jetpack na plecach; siatka jest dzieckiem kości kręgosłupa. */
export class Jetpack {
  readonly mesh: Mesh;
  constructor(mat: Material, girth: number, order: number) {
    this.mesh = new Mesh(geometry(), mat);
    this.mesh.position.z = -0.24 * girth - 0.26;
    this.mesh.renderOrder = order;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
  }
  /** Dysza po stronie side (±1) i kierunek wylotu w świecie. */
  nozzle(side: number, at: Vector3, dir: Vector3): void {
    const m = this.mesh.matrixWorld;
    at.set(NOZZLE.x * side, NOZZLE.y, NOZZLE.z).applyMatrix4(m);
    dir.set(0, -1, 0).transformDirection(m);
  }
}
