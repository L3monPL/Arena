import type { GameMap, Obstacle } from './types';

const CELL = 8;
/** Zapas ponad promień gracza na przesunięcia w trakcie jednego kroku. */
const MARGIN = 3;

interface Grid { n: number; cells: Obstacle[][] }
const grids = new WeakMap<readonly Obstacle[], Grid>();

function build({ half, obstacles }: GameMap): Grid {
  const n = Math.ceil((half * 2) / CELL), cells = Array.from({ length: n * n }, (): Obstacle[] => []);
  for (const o of obstacles) {
    const R = MARGIN + (o.shape.type === 'circle' ? o.shape.r : Math.hypot(o.shape.w, o.shape.d) / 2);
    const lo = (v: number): number => Math.max(0, Math.floor((v - R + half) / CELL)), hi = (v: number): number => Math.min(n - 1, Math.floor((v + R + half) / CELL));
    for (let z = lo(o.z); z <= hi(o.z); z++) for (let x = lo(o.x); x <= hi(o.x); x++) cells[z * n + x].push(o);
  }
  return { n, cells };
}

/** Bryły mapy, których gracz w (x, z) może dotknąć w tym ticku, w kolejności z mapy. Przeglądanie wszystkich co tick to połowa kosztu symulacji. */
export function obstaclesNear(map: GameMap, x: number, z: number): readonly Obstacle[] {
  let g = grids.get(map.obstacles);
  if (!g) grids.set(map.obstacles, g = build(map));
  const { n, cells } = g, at = (v: number): number => Math.max(0, Math.min(n - 1, Math.floor((v + map.half) / CELL)));
  return cells[at(z) * n + at(x)];
}
