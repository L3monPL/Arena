import { BatchedMesh, Matrix4, type BufferGeometry } from 'three';
import type { WeaponId } from '../../../shared/types';
import { createPaintMaterial, type PaintMaterial } from '../material';
import { weaponLootGeometry } from '../weapons/models';
import { propGeometry, type PropModel } from './models';

export type PropKey = PropModel | WeaponId;
const PROPS: PropModel[] = ['medkit', 'ammo', 'armor', 'stim', 'crate'];
const GUNS: WeaponId[] = ['blaster', 'scatter', 'rifle', 'lance', 'rotary', 'saber'];
const ZERO = new Matrix4().makeScale(0, 0, 0);

/** Łup i skrzynie w jednym BatchedMesh: jeden draw call plus cień. */
export class PropBatch {
  /** Zmiana motywu podmienia siatkę, więc nie zapamiętuj jej na zewnątrz. */
  mesh: BatchedMesh;
  private paint: PaintMaterial;
  private ids = {} as Record<PropKey, number>;
  private free: number[] = [];
  /** Co pokazuje każdy egzemplarz, null = wolny; numery przeżywają podmianę siatki. */
  private shown: (PropKey | null)[];

  constructor(private max = 256) {
    this.paint = createPaintMaterial();
    this.shown = new Array<PropKey | null>(max).fill(null);
    for (let i = 0; i < max; i++) this.free.push(i);
    this.mesh = this.build();
  }
  private build(): BatchedMesh {
    const geos: [PropKey, BufferGeometry][] = [
      ...PROPS.map((k): [PropKey, BufferGeometry] => [k, propGeometry(k)]),
      ...GUNS.map((k): [PropKey, BufferGeometry] => [k, weaponLootGeometry(k)]),
    ];
    let nv = 0, ni = 0;
    for (const [, g] of geos) { nv += g.getAttribute('position').count; ni += g.getIndex()!.count; }
    const mesh = new BatchedMesh(this.max, nv, ni, this.paint.mat);
    mesh.sortObjects = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    for (const [k, g] of geos) { this.ids[k] = mesh.addGeometry(g); g.dispose(); }
    for (const k of this.shown) {
      const id = mesh.addInstance(this.ids[k ?? 'medkit']);
      mesh.setMatrixAt(id, ZERO);
      mesh.setVisibleAt(id, k !== null);
    }
    return mesh;
  }
  /** -1, gdy pula pusta. */
  take(k: PropKey): number {
    const id = this.free.pop();
    if (id === undefined) return -1;
    this.shown[id] = k;
    this.mesh.setGeometryIdAt(id, this.ids[k]);
    this.mesh.setMatrixAt(id, ZERO);
    this.mesh.setVisibleAt(id, true);
    return id;
  }
  give(id: number): void {
    if (id < 0) return;
    this.shown[id] = null;
    this.mesh.setVisibleAt(id, false);
    this.free.push(id);
  }
  /** Chowa egzemplarz bez oddawania miejsca w puli. */
  show(id: number, on: boolean): void { if (id >= 0) this.mesh.setVisibleAt(id, on); }
  set(id: number, m: Matrix4): void { if (id >= 0) this.mesh.setMatrixAt(id, m); }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.dispose(); this.paint.mat.dispose(); }
}
