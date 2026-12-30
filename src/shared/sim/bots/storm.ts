import { MATCH, PLAYER } from '../../config';
import { speedMultiplier } from '../speed';
import type { Player, Zone } from '../world';
import type { Point } from './nav';
import { dist, type BotCtx, type Goal } from './state';
import { rivalCost } from './temper';

export interface Circle extends Point { r: number }

/** Poniżej tego promienia koło jest areną: ucieczka na jego środek nic już nie daje. */
const ARENA_R = 4;
/** Najmniejsze koło, w którym boty szukają celów, także gdy prawdziwe ma już promień 0. */
const MIN_R = 3;
/** Drogi po ulicach są dłuższe niż linia prosta. */
const DETOUR = 1.3;
const FORESIGHT = 2.5;
/** Unik razem z rozpędem, który zostaje po nim. */
const DASH_LENGTH = PLAYER.dashSpeed * PLAYER.dashTime + 2.5;
/** Punkt za ścianą bywa blisko, ale droga dookoła potrafi wyprowadzić z koła. */
const BEHIND_WALL = 8;

const gap = (p: Point, c: Circle): number => dist(p, c) - c.r;
const next = (z: Zone): Circle => ({ x: z.nextX, z: z.nextZ, r: Math.max(MIN_R, z.nextR) });
const smooth = (r: number, m: number): number => Math.min(m, r * 0.3);

/** Ile sekund zapasu bot zostawia sobie przed burzą; złoty podział rozkłada charaktery równo w całym składzie. */
const caution = (c: BotCtx): number => (2.5 + 9 * ((c.m.phase * 0.618) % 1)) * (c.m.visible ? 0.5 : 1);

/** Koło po części k (0..1) drogi, która mu została do następnego. */
const circleAt = (z: Zone, k: number): Circle =>
  ({ x: z.x + (z.nextX - z.x) * k, z: z.z + (z.nextZ - z.z) * k, r: z.r + (z.nextR - z.r) * k });

/** Koło za chwilę: w walce liczy się to, gdzie krawędź będzie, a nie gdzie jest. */
function soon(z: Zone): Circle {
  const t = z.shrinking ? FORESIGHT : FORESIGHT - z.timeLeft, left = z.shrinking ? z.timeLeft : MATCH.stages[z.stage].shrink;
  return t <= 0 || left <= 0 ? z : circleAt(z, Math.min(1, t / left));
}

/** Sekundy, po których krawędź burzy dojdzie do punktu; Infinity, jeśli w tym etapie nie dojdzie. */
function stormEta(z: Zone, p: Point): number {
  if (gap(p, z) >= 0) return 0;
  if (gap(p, { x: z.nextX, z: z.nextZ, r: z.nextR }) <= 0) return Infinity;
  let lo = 0, hi = 1;
  for (let i = 0; i < 7; i++) {
    const k = (lo + hi) / 2;
    if (gap(p, circleAt(z, k)) < 0) lo = k; else hi = k;
  }
  return z.shrinking ? z.timeLeft * lo : z.timeLeft + MATCH.stages[z.stage].shrink * lo;
}

const runSpeed = (p: Player): number => PLAYER.speed
  * speedMultiplier({ weapon: (p.slots[p.activeSlot] ?? p.slots[0]).weapon, healing: false, boosted: p.boostT > 0 });

/** Czy burza ma teraz pierwszeństwo przed łupem i pościgiem. */
export function mustRun(c: BotCtx): boolean {
  const { w: { zone: z }, p, m } = c;
  if (!z) return false;
  const to = next(z), out = gap(p, z);
  // W arenie ucieczkę zastępuje dociąganie do środka w trakcie walki.
  // Marsz kończy się wyraźnie w środku, a zaczyna dopiero przy krawędzi, inaczej bot drgałby na granicy.
  if (gap(p, to) < -smooth(to.r, m.mode === 'storm' ? 3.5 : 0.5) || (z.r < ARENA_R && (m.visible || z.r < MIN_R))) return false;
  if (out > 0) return true;
  const eta = stormEta(z, p), end = z.shrinking ? z.timeLeft : z.timeLeft + MATCH.stages[z.stage].shrink;
  const spare = Math.min(eta, end - (Math.max(0, gap(p, to)) * DETOUR) / runSpeed(p));
  return spare < caution(c) + (m.mode === 'storm' ? 5 : 0) || (m.mode === 'storm' && out > -2);
}

/** Obszar, w którym warto mieć cele; null = cała mapa. */
export function safeArea(c: BotCtx): Circle | null {
  const z = c.w.zone;
  if (!z) return null;
  if (z.shrinking || z.timeLeft < caution(c)) return next(z);
  return { x: z.x, z: z.z, r: Math.max(MIN_R, z.r - smooth(z.r, 1.5)) };
}

export const inArea = (area: Circle | null, p: Point): boolean => !area || dist(area, p) <= area.r;

/** Losowe dostępne miejsce w kole, raczej po drodze niż po drugiej stronie; każdy bot trafia gdzie indziej. */
export function pointIn(c: BotCtx, area: Circle, near = 0.5): Goal {
  const { nav, p, m } = c;
  let best: Goal = { x: area.x, z: area.z, loot: null }, bestScore = Infinity;
  for (let i = 0; i < 12; i++) {
    const a = m.rng.range(-Math.PI, Math.PI), d = Math.sqrt(m.rng.next()) * (area.r - smooth(area.r, 1.5));
    const x = area.x + Math.cos(a) * d, z = area.z + Math.sin(a) * d;
    if (!nav.walkable(x, z)) continue;
    const score = dist(p, { x, z }) * near + m.rng.range(0, area.r) + rivalCost(c, { x, z }) + (nav.clearLine(p, { x, z }) ? 0 : BEHIND_WALL);
    if (score < bestScore) { best = { x, z, loot: null }; bestScore = score; }
  }
  return best;
}

/** Punkt marszu do następnego koła; stary zostaje, dopóki leży w bezpiecznym miejscu. */
export function shelter(c: BotCtx): Goal {
  const to = next(c.w.zone as Zone), g = c.m.goal;
  return g && g.loot === null && inArea(to, g) ? g : pointIn(c, to);
}

/** Dociąga ruch w walce do środka koła, tym mocniej, im bliżej krawędzi. */
export function pullInside({ w: { zone: z }, p }: BotCtx, x: number, zz: number): Point {
  const c = z && soon(z);
  if (!c || c.r < 1) return { x, z: zz };
  const band = Math.min(3, c.r * 0.5), d = Math.max(0.1, dist(p, c)), edge = c.r - smooth(c.r, 1);
  const pull = Math.max(0, Math.min(3, ((d - edge + band) / band) * 2));
  return { x: x + ((c.x - p.x) / d) * pull, z: zz + ((c.z - p.z) / d) * pull };
}

/** Czy unik w obranym kierunku wyrzuci bota za krawędź; ruch już w stronę koła jest zawsze dobry. */
export function dashLeaves({ w: { zone: z }, p, cmd }: BotCtx): boolean {
  const c = z && soon(z);
  if (!c || c.r < 1) return false;
  const to = { x: p.x + cmd.mx * DASH_LENGTH, z: p.z + cmd.mz * DASH_LENGTH };
  return gap(to, c) > -1 && dist(to, c) > dist(p, c);
}

/** Leczenie spowalnia, więc w burzy ma sens tylko wtedy, gdy bez niego bot nie dojdzie do koła albo koła już nie ma. */
export function canHeal({ w: { zone: z }, p }: BotCtx): boolean {
  if (!z || z.r < 1) return true;
  const out = gap(p, z);
  if (out <= 0) return stormEta(z, p) > PLAYER.medkitTime + 1;
  return p.healT > 0 || p.hp <= z.dps * ((out * DETOUR) / runSpeed(p) + 1);
}
