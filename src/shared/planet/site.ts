import type { BushZone, GameMap, LootSpawn, Obstacle, PropKind } from '../types';

type Bare = Omit<Obstacle, 'id'>;
interface Point { x: number; z: number }

/** Zbiera obiekty jednego rejonu we współrzędnych mapy; rot w radianach. */
export class Site {
  readonly obstacles: Bare[] = [];
  readonly bushes: BushZone[] = [];
  readonly spawns: Point[] = [];
  readonly loot: LootSpawn[] = [];
  readonly crates: Point[] = [];
  readonly roads: GameMap['roads'] = [];

  box(kind: PropKind, x: number, z: number, w: number, d: number, height: number, rot = 0, low = false): void {
    this.obstacles.push({ kind, x, z, rot, shape: { type: 'box', w, d }, height, blocksBullets: !low, surface: 'stone' });
  }
  circle(kind: PropKind, x: number, z: number, r: number, height: number): void {
    this.obstacles.push({ kind, x, z, rot: 0, shape: { type: 'circle', r }, height, blocksBullets: true, surface: kind === 'alienPlant' ? 'wood' : 'stone' });
  }
  circles(kind: PropKind, list: readonly (readonly [x: number, z: number, r: number, height: number])[]): void {
    for (const c of list) this.circle(kind, ...c);
  }
  /** Niskie osłony: kule przelatują górą. */
  barrier(x: number, z: number, rot = 0): void { this.box('barrier', x, z, 3, 0.6, 1.1, rot, true); }
  pipes(x: number, z: number, rot = 0, length = 5): void { this.box('pipes', x, z, length, 1, 1.1, rot, true); }
  container(x: number, z: number, rot = 0, levels: 1 | 2 = 1): void { this.box('container', x, z, 5, 2.4, 2.2 * levels, rot); }
  habitat(x: number, z: number, rot = 0): void { this.box('habitat', x, z, 9, 5.5, 3.6, rot); }
  generator(x: number, z: number): void { this.circle('generator', x, z, 0.9, 1.7); }
  pod(x: number, z: number): void { this.circle('pod', x, z, 1.3, 2.2); }

  bush(...list: readonly (readonly [x: number, z: number, r: number])[]): void { for (const [x, z, r] of list) this.bushes.push({ x, z, r }); }
  spawn(...list: readonly (readonly [x: number, z: number])[]): void { for (const [x, z] of list) this.spawns.push({ x, z }); }
  crate(...list: readonly (readonly [x: number, z: number])[]): void { for (const [x, z] of list) this.crates.push({ x, z }); }
  common(...list: readonly (readonly [x: number, z: number])[]): void { for (const [x, z] of list) this.loot.push({ x, z, tier: 'common' }); }
  rare(...list: readonly (readonly [x: number, z: number])[]): void { for (const [x, z] of list) this.loot.push({ x, z, tier: 'rare' }); }

  road(x1: number, z1: number, x2: number, z2: number, width: number): void { this.roads.push({ x1, z1, x2, z2, width }); }
  /** Odcinek krótszy od swojej szerokości to okrągła płyta lądowiska. */
  pad(x: number, z: number, width: number): void { this.road(x, z, x + 0.01, z, width); }
}

/** Nazwany rejon mapy; x, z = miejsce napisu na minimapie. */
export interface Region { name: string; x: number; z: number; site: Site }
export function region(name: string, x: number, z: number, fill: (s: Site) => void): Region {
  const site = new Site();
  fill(site);
  return { name, x, z, site };
}
