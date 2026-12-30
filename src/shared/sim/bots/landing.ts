import { DROP } from '../../config';
import { shipAt } from '../../drop';
import type { ShipView } from '../../types';
import type { Rng } from '../rng';
import type { Player, World } from '../world';
import type { NavGrid, Point } from './nav';
import { dist, resetMind, type BotCtx, type BotMind } from './state';
import { steer } from './travel';

/** Plan desantu: cel, chwila skoku na trasie promu i wysokości, między którymi słabszy pilot marnuje paliwo. */
export interface DropPlan extends Point { at: number; burnFrom: number; burnTo: number; diverted: boolean }

/** Taki dystans w bok bot pokonuje pewnie, bez liczenia na paliwo. */
const REACH = 42;
/** Promień okolicy, z której bot zbierze łup po wylądowaniu. */
const AREA = 14;
/** Bliżej niż tyle od cudzego celu robi się tłoczno. */
const ROOM = 38;
const JUMP_GAP = 0.35;
/** Od tej umiejętności bot oszczędza paliwo i omija zajęte lądowiska. */
const PILOT = 0.5;

/** Najbliższy cel punkt trasy: czas przelotu i odległość. */
function passing(s: ShipView, p: Point): { t: number; d: number } {
  const dx = s.x2 - s.x1, dz = s.z2 - s.z1;
  const k = Math.max(0, Math.min(1, ((p.x - s.x1) * dx + (p.z - s.z1) * dz) / (dx * dx + dz * dz)));
  return { t: k * s.duration, d: Math.hypot(s.x1 + dx * k - p.x, s.z1 + dz * k - p.z) };
}

function standingSpot(nav: NavGrid, rng: Rng, at: Point): Point {
  for (let i = 0; i < 10; i++) {
    const p = { x: at.x + rng.range(-4, 4), z: at.z + rng.range(-4, 4) };
    if (nav.walkable(p.x, p.z)) return p;
  }
  return { x: at.x, z: at.z };
}

/** Wybiera cele wszystkim botom naraz, bo mają się rozejść. Boty znają mapę, ale nie wiedzą, co dokładnie gdzie leży. */
export function planDrops(w: World, nav: NavGrid, minds: ReadonlyMap<string, BotMind>, rng: Rng): void {
  const { ship: s, zone: z, map } = w;
  if (!s) return;
  const speed = Math.hypot(s.x2 - s.x1, s.z2 - s.z1) / s.duration, taken: Point[] = [], plans: DropPlan[] = [];
  const spots = map.lootSpawns.map((l) => {
    let worth = 0;
    for (const o of map.lootSpawns) if (dist(l, o) < AREA) worth += o.tier === 'rare' ? 3 : 1;
    for (const o of map.crateSpawns) if (dist(l, o) < AREA) worth += 0.5;
    const away = z ? Math.max(0, dist(l, { x: z.nextX, z: z.nextZ }) - z.nextR) : 0;
    return { x: l.x, z: l.z, worth, away, ...passing(s, l) };
  });
  // Bez łupu na mapie cele są losowe
  if (spots.length === 0) for (let i = 0; i < 40; i++) {
    const p = { x: rng.range(-0.9, 0.9) * map.half, z: rng.range(-0.9, 0.9) * map.half };
    spots.push({ ...p, worth: 0, away: 0, ...passing(s, p) });
  }
  for (const m of minds.values()) {
    resetMind(m);
    const greed = m.rng.range(0.5, 1.6);
    let best = spots[0], bestScore = -Infinity;
    for (const p of spots) {
      let score = p.worth * greed - p.away * 0.4 - Math.max(0, p.d - REACH) * 2 + m.rng.range(0, 6);
      for (const o of taken) score -= Math.max(0, ROOM - dist(o, p)) * 0.6;
      if (score > bestScore) { best = p; bestScore = score; }
    }
    taken.push(best);
    const window = Math.sqrt(Math.max(0, REACH * REACH - best.d * best.d)) / speed;
    const at = Math.max(DROP.doorsAfter + m.rng.range(0.1, 1.5), Math.min(s.duration - 0.2, best.t + m.rng.range(-0.9, 0.6) * window));
    const burnFrom = m.rng.range(15, 42), burn = m.skill < PILOT ? m.rng.range(1, 6) : 0;
    plans.push(m.drop = { ...standingSpot(nav, m.rng, best), at, burnFrom, burnTo: burnFrom - burn, diverted: m.skill < PILOT });
  }
  plans.sort((a, b) => a.at - b.at);
  for (let i = 1; i < plans.length; i++) plans[i].at = Math.max(plans[i].at, plans[i - 1].at + JUMP_GAP);
}

/** Czas do ziemi bez ciągu. */
const fallTime = (y: number): number => Math.max(0, y - DROP.brakeY) / DROP.fallSpeed + Math.min(y, DROP.brakeY) / DROP.landSpeed;

/** Ktoś już siada na celu: lepszy pilot raz zmienia lądowisko, jeśli ma dokąd dolecieć. */
function divert({ w, nav, p, m }: BotCtx, d: DropPlan): void {
  const rivalNear = (at: Point): boolean => {
    for (const e of w.players.values())
      if (e !== p && e.alive && e.air !== 'ship' && e.y < p.y && dist(e, at) < 9 && dist(e, p) < 40) return true;
    return false;
  };
  if (!rivalNear(d)) return;
  d.diverted = true;
  const range = fallTime(p.y) * DROP.steerSpeed * 0.8;
  let best: Point | null = null;
  for (const l of w.map.lootSpawns)
    if (dist(l, p) < range && dist(l, d) > 14 && (!best || dist(l, d) < dist(best, d)) && !rivalNear(l)) best = l;
  if (best) Object.assign(d, standingSpot(nav, m.rng, best));
}

/** Komenda bota w promie i w powietrzu. */
export function dropCommand(c: BotCtx): void {
  const { w, p, m, cmd } = c, d = m.drop;
  if (!d) return;
  cmd.aim = m.aim = Math.atan2(d.z - p.z, d.x - p.x);
  if (p.air === 'ship') {
    if (w.ship) { cmd.dash = w.ship.t >= d.at; const s = shipAt(w.ship); cmd.aim = m.aim = Math.atan2(s.vz, s.vx); }
    return;
  }
  if (!d.diverted && p.y < 28 && (w.tick + m.phase) % 10 === 0) divert(c, d);
  const left = dist(p, d), late = left / DROP.steerSpeed + 0.3 > fallTime(p.y);
  steer(cmd, d.x - p.x, d.z - p.z);
  // Przed celem zwalnia, żeby go nie przelecieć
  const k = Math.min(1, left / 7);
  cmd.mx *= k; cmd.mz *= k;
  cmd.jet = late || (p.y < d.burnFrom && p.y > d.burnTo);
}

/** Gdzie mniej więcej usiądzie ktoś, kto właśnie opada. */
export const landingOf = (e: Player): Point => { const t = Math.min(1, fallTime(e.y)) * 0.6; return { x: e.x + e.vx * t, z: e.z + e.vz * t }; };
