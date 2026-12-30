import { pushOut } from '../../movement';
import type { GameMap, Obstacle } from '../../types';
import { createSolids, firstHit, type Solid } from '../geometry';

export interface Point { x: number; z: number }
export type PathResult = Point[] | 'busy' | null;

/** Nieco więcej niż promień gracza, żeby droga nie ocierała się o ściany. */
const CLEARANCE = 0.58;
const LINE_PAD = 0.47;
const WALL_COST = 0.6;
/** Odwiedzone komórki A* na tick, łącznie dla wszystkich botów. */
const TICK_BUDGET = 2500;
/** Powyżej 1 droga bywa o kilka procent dłuższa od najkrótszej, za to szukanie na dużej mapie odwiedza kilka razy mniej komórek. */
const HEURISTIC = 1.25;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Siatka 1 m z A*. Bufory są wspólne dla wszystkich zapytań, więc szukanie nie alokuje. */
export class NavGrid {
  private readonly n: number;
  private readonly half: number;
  private readonly open: Uint8Array;
  private readonly cost: Float32Array;
  private readonly crateBlock: Uint8Array;
  private readonly g: Float32Array;
  private readonly f: Float32Array;
  private readonly from: Int32Array;
  /** Numer szukania, w którym komórka była użyta; zastępuje czyszczenie buforów. */
  private readonly seen: Uint32Array;
  private readonly closed: Uint32Array;
  private readonly solids: Solid[];
  private crates: Solid[] = [];
  private readonly heap: number[] = [];
  private run = 0;
  private budget = TICK_BUDGET;
  private crateVersion = -1;

  constructor(map: GameMap) {
    this.half = map.half;
    const n = this.n = Math.ceil(map.half * 2), size = n * n;
    this.open = new Uint8Array(size).fill(1);
    this.cost = new Float32Array(size).fill(1);
    this.crateBlock = new Uint8Array(size);
    this.g = new Float32Array(size);
    this.f = new Float32Array(size);
    this.from = new Int32Array(size);
    this.seen = new Uint32Array(size);
    this.closed = new Uint32Array(size);
    this.solids = createSolids(map.obstacles);
    for (const s of this.solids) this.stamp(s, this.open, 0);
    this.keepLargestArea();
    for (let i = 0; i < size; i++)
      if (DIRS.some(([dx, dz]) => !this.openAt((i % n) + dx, Math.floor(i / n) + dz))) this.cost[i] = 1 + WALL_COST;
  }

  beginTick(crates: readonly Obstacle[], version: number): void {
    this.budget = TICK_BUDGET;
    if (version === this.crateVersion) return;
    this.crateVersion = version;
    this.crates = createSolids(crates);
    this.crateBlock.fill(0);
    for (const s of this.crates) this.stamp(s, this.crateBlock, 1);
  }

  /** Wpisuje value w komórki zajęte przez bryłę. */
  private stamp({ o, r }: Solid, grid: Uint8Array, value: number): void {
    const { n, half } = this, R = r + CLEARANCE;
    const lo = (v: number): number => Math.max(0, Math.floor(v - R + half)), hi = (v: number): number => Math.min(n - 1, Math.floor(v + R + half));
    for (let z = lo(o.z); z <= hi(o.z); z++)
      for (let x = lo(o.x); x <= hi(o.x); x++)
        if (pushOut(x + 0.5 - half, z + 0.5 - half, CLEARANCE, o)) grid[z * n + x] = value;
  }

  /** Zamyka kieszenie między bryłami: szukanie drogi do odciętej komórki przeglądałoby całą mapę. */
  private keepLargestArea(): void {
    const { n, open } = this, area = new Int32Array(open.length);
    let best = 0, bestSize = 0, id = 0;
    for (let s = 0; s < open.length; s++) {
      if (!open[s] || area[s]) continue;
      const stack = [s];
      let count = 0;
      area[s] = ++id;
      while (stack.length > 0) {
        const i = stack.pop() as number, x = i % n, z = Math.floor(i / n);
        count++;
        for (let k = 0; k < 4; k++) {
          const [dx, dz] = DIRS[k], j = (z + dz) * n + x + dx;
          if (!this.openAt(x + dx, z + dz) || area[j]) continue;
          area[j] = id;
          stack.push(j);
        }
      }
      if (count > bestSize) { best = id; bestSize = count; }
    }
    for (let i = 0; i < open.length; i++) if (area[i] !== best) open[i] = 0;
  }

  walkable(x: number, z: number): boolean {
    if (Math.abs(x) >= this.half - 0.5 || Math.abs(z) >= this.half - 0.5) return false;
    const i = this.index(x, z);
    return this.open[i] === 1 && this.crateBlock[i] === 0;
  }

  /** Czy da się przejść po prostej. */
  clearLine(a: Point, b: Point): boolean {
    return !firstHit(this.solids, a.x, a.z, b.x, b.z, LINE_PAD) && !firstHit(this.crates, a.x, a.z, b.x, b.z, LINE_PAD);
  }

  /** 'busy' = budżet ticku wyczerpany, spróbuj w następnym; null = nie ma drogi. */
  findPath(a: Point, b: Point): PathResult {
    if (this.budget <= 0) return 'busy';
    const start = this.nearestOpen(a), goal = this.nearestOpen(b);
    if (start < 0 || goal < 0) return null;
    const { n, g, f, from, seen, closed } = this, run = ++this.run;
    const gx = goal % n, gz = Math.floor(goal / n);
    this.heap.length = 0;
    g[start] = 0; f[start] = 0; from[start] = -1; seen[start] = run;
    this.push(start);
    while (this.heap.length > 0) {
      const cur = this.pop();
      if (cur === goal) return this.trace(goal, b);
      if (closed[cur] === run) continue;
      closed[cur] = run;
      this.budget--;
      const cx = cur % n, cz = Math.floor(cur / n);
      for (const [dx, dz] of DIRS) {
        const x = cx + dx, z = cz + dz;
        if (!this.openAt(x, z)) continue;
        const diag = dx !== 0 && dz !== 0;
        if (diag && (!this.openAt(x, cz) || !this.openAt(cx, z))) continue;
        const i = z * n + x, ng = g[cur] + (diag ? Math.SQRT2 : 1) * this.cost[i];
        if (closed[i] === run || (seen[i] === run && g[i] <= ng)) continue;
        const ax = Math.abs(x - gx), az = Math.abs(z - gz);
        g[i] = ng;
        f[i] = ng + HEURISTIC * (Math.max(ax, az) + (Math.SQRT2 - 1) * Math.min(ax, az));
        from[i] = cur;
        seen[i] = run;
        this.push(i);
      }
    }
    return null;
  }

  private trace(goal: number, b: Point): Point[] {
    const out: Point[] = [];
    for (let i = goal; i >= 0; i = this.from[i]) out.push(this.center(i));
    out.reverse();
    if (this.walkable(b.x, b.z)) out.push({ x: b.x, z: b.z });
    return out;
  }

  private openAt(x: number, z: number): boolean {
    if (x < 0 || z < 0 || x >= this.n || z >= this.n) return false;
    const i = z * this.n + x;
    return this.open[i] === 1 && this.crateBlock[i] === 0;
  }

  private index(x: number, z: number): number {
    const c = (v: number): number => Math.max(0, Math.min(this.n - 1, Math.floor(v + this.half)));
    return c(z) * this.n + c(x);
  }

  private center(i: number): Point {
    return { x: (i % this.n) + 0.5 - this.half, z: Math.floor(i / this.n) + 0.5 - this.half };
  }

  private nearestOpen(p: Point): number {
    const i = this.index(p.x, p.z), cx = i % this.n, cz = Math.floor(i / this.n);
    let best = -1, bestD = Infinity;
    for (let r = 0; r <= 4 && best < 0; r++)
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r || !this.openAt(cx + dx, cz + dz)) continue;
          const j = (cz + dz) * this.n + cx + dx, c = this.center(j), d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2;
          if (d < bestD) { best = j; bestD = d; }
        }
    return best;
  }

  private push(i: number): void {
    const h = this.heap, f = this.f;
    let k = h.length;
    h.push(i);
    while (k > 0) {
      const up = (k - 1) >> 1;
      if (f[h[up]] <= f[i]) break;
      h[k] = h[up];
      k = up;
    }
    h[k] = i;
  }

  private pop(): number {
    const h = this.heap, f = this.f, top = h[0], last = h.pop() as number;
    if (h.length === 0) return top;
    let k = 0;
    for (;;) {
      let c = 2 * k + 1;
      if (c >= h.length) break;
      if (c + 1 < h.length && f[h[c + 1]] < f[h[c]]) c++;
      if (f[h[c]] >= f[last]) break;
      h[k] = h[c];
      k = c;
    }
    h[k] = last;
    return top;
  }
}
