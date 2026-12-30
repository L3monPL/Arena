import type { Point } from './nav';
import { dist, type BotCtx } from './state';

/** Mniej więcej tyle widzi człowiek na ekranie. */
export const SIGHT = 25;
const HEARING = 34;
const GRUDGE = 2;
const RIVAL_MEMORY = 5;

/**
 * Z jakiej odległości bot sam zaczyna walkę. Przy jednym życiu na początku szuka broni i omija innych,
 * a z każdym etapem robi się śmielszy; bez tego mecz kończył się przed pierwszym zwężeniem.
 */
export function engageRange({ w, p, m }: BotCtx): number {
  const z = w.zone;
  if (!z || z.stage >= 4) return SIGHT;
  const stage = z.stage + (z.shrinking ? 0.5 : 0);
  return Math.min(SIGHT, ((p.slots[1] ? 4.5 : 3.5) + 2.5 * m.skill + stage * 0.7) * (p.hp < 45 ? 0.6 : 1));
}

/** Etapy, w których przeżycie liczy się bardziej niż zabójstwo. */
export const isCautious = ({ w }: BotCtx): boolean => w.zone !== null && w.zone.stage < 4;

/** Mnożnik błędu celowania: na początku pudłują częściej, więc z przegranej walki da się jeszcze wycofać. */
export const nerves = ({ w }: BotCtx): number => (w.zone ? 1 + Math.max(0, 4 - w.zone.stage) * 0.4 : 1);

/** Czy bot idzie za hałasem albo zbiegiem. Wczesny etap: tylko uzbrojony, zdrowy i akurat w nastroju. */
export function wantsHunt({ w, p, m }: BotCtx): boolean {
  const z = w.zone;
  if (!z || z.stage >= 4) return true;
  if (w.time >= m.moodUntil) {
    m.moodUntil = w.time + m.rng.range(4, 8);
    m.bold = m.rng.chance(0.1 + 0.3 * m.skill + 0.1 * z.stage);
  }
  return m.bold && p.slots[1] !== null && p.hp > 65;
}

/** Kto właśnie trafił bota, tego bot nie zlekceważy z żadnej odległości. */
export const holdsGrudge = ({ w, p }: BotCtx, id: string): boolean => p.hurtBy === id && w.time - p.hurtAt < GRUDGE;

export const hearingRange = (c: BotCtx): number => (c.w.zone ? Math.min(HEARING, engageRange(c) * 1.36) : HEARING);

/** Kara za cel obok zauważonego przeciwnika, z którym bot nie chce zaczynać. */
export function rivalCost({ w, p, m }: BotCtx, at: Point): number {
  let cost = 0;
  for (const r of [m.rival, m.lander])
    if (r && w.time - r.at < RIVAL_MEMORY) cost = Math.max(cost, (p.slots[1] ? 22 : 14) - dist(r, at));
  return cost;
}
