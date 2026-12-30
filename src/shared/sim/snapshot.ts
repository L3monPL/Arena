import { PLAYER, WEAPONS } from '../config';
import type { PlayerView, SelfView, Snapshot, WeaponSlot } from '../types';
import { visibleTo } from './visibility';
import { aliveCount, type Player, type SlotState, type World } from './world';
import { zoneView } from './zone';

const mm = (v: number): number => Math.round(v * 1000) / 1000;
const exact = (v: number): number => v;

/** Cudze pozycje zaokrąglamy do milimetra (mniejszy JSON); własna musi być dokładna dla predykcji. */
function playerView(p: Player, r: (v: number) => number): PlayerView {
  return {
    id: p.id, name: p.name, isBot: p.isBot, skin: p.skin, style: p.style,
    x: r(p.x), z: r(p.z), vx: r(p.vx), vz: r(p.vz),
    dashT: r(p.dashT), dashCd: r(p.dashCd), dashDx: r(p.dashDx), dashDz: r(p.dashDz),
    air: p.air, y: r(p.y), vy: r(p.vy), fuel: r(p.fuel),
    aim: r(p.aim), hp: p.hp, armor: p.armor, alive: p.alive,
    weapon: (p.slots[p.activeSlot] ?? p.slots[0]).weapon,
    reloading: p.reloadT > 0, healing: p.healT > 0, shielded: p.shieldT > 0, bubble: p.bubbleT > 0, boosted: p.boostT > 0,
    inBush: p.bush >= 0, kills: p.kills,
  };
}

/** Infinity nie przechodzi przez JSON, więc nieskończony zapas to -1. */
const slotView = (s: SlotState): WeaponSlot =>
  ({ weapon: s.weapon, mag: s.mag, reserve: Number.isFinite(s.reserve) ? s.reserve : -1 });

function selfView(p: Player): SelfView {
  const [a, b, c, d] = p.slots, active = p.slots[p.activeSlot] ?? a;
  return {
    slots: [slotView(a), b && slotView(b), c && slotView(c), d && slotView(d)], activeSlot: p.activeSlot, medkits: p.medkits, bubbleCd: p.bubbleCd, waveCd: p.waveCd,
    reloadProgress: p.reloadT > 0 ? 1 - p.reloadT / WEAPONS[active.weapon].reload : 0,
    healProgress: Math.min(1, p.healT / PLAYER.medkitTime),
    nearbyLoot: p.nearbyLoot, lastSeq: p.queue.lastSeq, place: p.place,
  };
}

export function buildSnapshot(w: World, viewerId: string | null): Snapshot {
  const viewer = viewerId === null ? null : w.players.get(viewerId) ?? null;
  const players: PlayerView[] = [];
  for (const p of w.players.values())
    if (visibleTo(viewer, p)) players.push(playerView(p, p === viewer ? exact : mm));
  return {
    tick: w.tick, time: w.time, phase: w.phase, timeLeft: w.timeLeft, winnerId: w.winnerId, players,
    self: viewer && selfView(viewer),
    loot: w.loot.map(({ id, kind, weapon, x, z }) => ({ id, kind, ...(weapon ? { weapon } : {}), x: mm(x), z: mm(z) })),
    crates: w.crates.filter((c) => c.alive).map(({ id, x, z, hp }) => ({ id, x, z, hp })),
    zone: zoneView(w.zone), ship: w.ship && { ...w.ship }, aliveCount: aliveCount(w), startCount: w.startCount || w.players.size,
  };
}
