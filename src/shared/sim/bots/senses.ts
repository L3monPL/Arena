import { firstHit } from '../geometry';
import { visibleTo } from '../visibility';
import { onGround, type Player, type World } from '../world';
import { landingOf } from './landing';
import type { Point } from './nav';
import { dist, type BotCtx } from './state';
import { engageRange, hearingRange, holdsGrudge, SIGHT } from './temper';

const NOISE_MEMORY = 2.5;
/** Niżej niż tyle opadającego widać na ekranie; ściany go nie zasłaniają. */
const LANDER_Y = 22;

export function canSee(w: World, p: Player, e: Player): boolean {
  return e !== p && onGround(e) && dist(p, e) < SIGHT && visibleTo(p, e) && !firstHit(w.walls, p.x, p.z, e.x, e.z);
}

export function look(c: BotCtx): void {
  const { w, p, m } = c, reach = engageRange(c);
  let best: Player | null = null, bestScore = Infinity;
  for (const e of w.players.values()) {
    if (e.air === 'fall' && e.alive && e.y < LANDER_Y && dist(p, e) < SIGHT) m.lander = { ...landingOf(e), at: w.time };
    if (!canSee(w, p, e)) continue;
    // Raz zaczęta walka trwa dalej, nawet gdy cel trochę się odsunie.
    if (dist(p, e) > reach * (e.id === m.target ? 1.35 : 1) && !holdsGrudge(c, e.id)) {
      m.rival = { x: e.x, z: e.z, at: w.time };
      continue;
    }
    const score = dist(p, e) + e.hp * 0.04 + (e.shieldT > 0 ? 8 : 0) - (e.id === m.target ? 4 : 0);
    if (score < bestScore) { best = e; bestScore = score; }
  }
  if (!best) { m.visible = false; return; }
  // Nowy cel lub ponowne pojawienie się po dłuższej chwili wymaga czasu reakcji.
  if (best.id !== m.target || (!m.visible && w.time - m.seen.at > 0.6)) m.visibleSince = w.time;
  m.target = best.id;
  m.visible = true;
  m.seen = { x: best.x, z: best.z, vx: best.vx, vz: best.vz, at: w.time };
}

/** Miejsce niedawnego strzału w zasięgu słuchu albo strzelca, który właśnie trafił bota. */
export function heardNoise(c: BotCtx): Point | null {
  const { w, p } = c;
  let best: Player | null = null, bestD = hearingRange(c);
  for (const e of w.players.values()) {
    if (e === p || !onGround(e) || w.time - e.lastShotAt > NOISE_MEMORY) continue;
    const d = e.id === p.hurtBy && w.time - p.hurtAt < NOISE_MEMORY ? 0 : Math.hypot(p.x - e.lastShotX, p.z - e.lastShotZ);
    if (d < bestD) { best = e; bestD = d; }
  }
  return best && { x: best.lastShotX, z: best.lastShotZ };
}
