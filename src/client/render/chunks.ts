import { Group, type Material } from 'three';
import { Builder, toMesh } from './builder';
import { makeRng } from './rng';

export interface Lod { group: Group; /** true = wersja uproszczona, na widok z wysoka. */ setFar(on: boolean): void }

/** Nieruchoma geometria w kwadratach, które karta odrzuca poza kadrem, od razu w dwóch wersjach: na ziemię i na widok z wysoka. */
export class Chunks {
  private readonly near = new Map<string, Builder>();
  private readonly far = new Map<string, Builder>();
  constructor(private readonly cell: number) {}

  /** fn wywołuje się raz na wersję z tym samym zarodkiem, więc losuje tylko z b.rng. */
  put(x: number, z: number, seed: number, fn: (b: Builder) => void, fade = 0): void {
    for (const [map, cell] of [[this.near, this.cell], [this.far, this.cell * 2]] as const) {
      const key = `${Math.floor(x / cell)}:${Math.floor(z / cell)}`;
      let b = map.get(key);
      if (!b) map.set(key, b = new Builder(map === this.far));
      b.rng = makeRng(seed);
      b.fade = fade;
      fn(b);
    }
  }
  build(mat: Material): Lod {
    const group = new Group(), near = new Group(), far = new Group();
    for (const b of this.near.values()) near.add(toMesh(b, mat));
    for (const b of this.far.values()) far.add(toMesh(b, mat));
    far.visible = false;
    group.add(near, far);
    return { group, setFar(on) { near.visible = !on; far.visible = on; } };
  }
}
