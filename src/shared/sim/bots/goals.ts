import { PLAYER } from '../../config';
import type { SlotIndex, WeaponId } from '../../types';
import { firstHit } from '../geometry';
import { ammoShare, freeSlot, GUN_SLOTS } from '../loot';
import type { Loot, Player, SlotState } from '../world';
import { isMelee } from './blade';
import { dist, type BotCtx, type Goal } from './state';
import { inArea, pointIn, safeArea } from './storm';
import { rivalCost } from './temper';

/** Etapy burzy, w których boty jeszcze nie szukają się nawzajem. */
const CALM_STAGES = 3;

export const WEAPON_RANK: Record<WeaponId, number> = { blaster: 0, scatter: 1, rifle: 2, rotary: 3, lance: 3, saber: 1 };

const isDry = (s: SlotState): boolean => !isMelee(s.weapon) && s.mag + s.reserve <= 0;
/** Slot do oddania: pusta broń albo najniższa w rankingu. */
export function weakestSlot(p: Player): SlotIndex {
  const worth = (i: SlotIndex): number => { const s = p.slots[i]; return !s || isDry(s) ? -1 : WEAPON_RANK[s.weapon]; };
  return GUN_SLOTS.reduce<SlotIndex>((a, b) => (worth(b) < worth(a) ? b : a), 1);
}

function lootValue(p: Player, l: Loot): number {
  switch (l.kind) {
    case 'medkit': return p.medkits >= PLAYER.maxMedkits ? 0 : 6 + (2 - p.medkits) * 5 + (p.hp < 60 ? 18 : 0);
    case 'ammo': {
      let least = 1;
      for (const i of GUN_SLOTS) { const s = p.slots[i]; if (s) least = Math.min(least, ammoShare(s)); }
      return (1 - least) * 18;
    }
    case 'armor': return (PLAYER.maxArmor - p.armor) * 0.45;
    case 'stim': return p.boostT > 1 ? 0 : 4;
    case 'weapon': {
      if (!l.weapon) return 0;
      const same = p.slots.find((s, i) => i > 0 && s?.weapon === l.weapon);
      if (same) return ammoShare(same) < 0.5 ? 10 : 0;
      // Druga i trzecia broń to już tylko wygoda, więc bot nie biega po nie daleko
      if (freeSlot(p) !== undefined) return (p.slots[1] ? 8 : 26) + WEAPON_RANK[l.weapon] * 3;
      const worst = p.slots[weakestSlot(p)];
      if (!worst) return 0;
      return isDry(worst) ? 24 : Math.max(0, WEAPON_RANK[l.weapon] - WEAPON_RANK[worst.weapon]) * 7;
    }
  }
}

export function bestLoot(c: BotCtx, medkitOnly = false): Goal | null {
  const { w, p, m } = c, area = safeArea(c);
  let best: Loot | null = null, bestScore = 0;
  for (const l of w.loot) {
    if (medkitOnly && l.kind !== 'medkit') continue;
    if ((m.avoid.get(l.id) ?? 0) > w.time) continue;
    if (!inArea(area, l)) continue;
    const value = lootValue(p, l);
    if (value <= 0) continue;
    // Przywiązanie do wybranego celu, żeby bot nie wahał się między dwoma.
    const score = value - dist(p, l) * 0.45 + (m.goal?.loot === l.id ? 4 : 0) + 12 - rivalCost(c, l);
    if (score > bestScore) { best = l; bestScore = score; }
  }
  return best && { x: best.x, z: best.z, loot: best.id };
}

/** Punkt do patrolowania: losowe miejsce z łupem, bo tam zwykle ktoś przychodzi. */
export function roamPoint(c: BotCtx): Goal {
  const { w, p, m } = c, area = safeArea(c);
  // Dopóki koło jest duże, uzbrojony bot trzyma się swojej okolicy, zamiast wpadać na innych po całej mapie.
  if (w.zone && area && w.zone.stage < CALM_STAGES) {
    const own = pointIn(c, { x: p.x, z: p.z, r: 12 }, 0);
    if (inArea(area, own)) return own;
  }
  const spots = w.map.lootSpawns.filter((s) => dist(s, p) > 8 && inArea(area, s) && rivalCost(c, s) === 0);
  // W małym kole miejsc z łupem jest za mało, a krążenie między dwoma byłoby przewidywalne.
  if (area && spots.length < 4) return pointIn(c, area, 0);
  const s = spots[m.rng.int(spots.length)] ?? { x: 0, z: 0 };
  return { x: s.x, z: s.z, loot: null };
}

/** Kryjówka: daleko od wroga, blisko bota, najlepiej za ścianą. */
export function coverPoint(c: BotCtx): Goal | null {
  const { w, nav, p, m } = c, area = safeArea(c);
  let best: Goal | null = null, bestScore = -Infinity;
  const away = Math.atan2(p.z - m.seen.z, p.x - m.seen.x);
  for (let i = 0; i < 10; i++) {
    const a = away + m.rng.range(-1.9, 1.9), d = m.rng.range(6, 18);
    const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
    if (!nav.walkable(x, z) || !inArea(area, { x, z })) continue;
    const hidden = firstHit(w.walls, m.seen.x, m.seen.z, x, z) ? 14 : 0;
    const score = hidden + dist({ x, z }, m.seen) * 0.8 - d * 0.5;
    if (score > bestScore) { best = { x, z, loot: null }; bestScore = score; }
  }
  return best;
}
