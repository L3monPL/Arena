import { PLAYER, WEAPONS } from '../config';
import type { ItemKind, LootSpawn, SlotIndex, WeaponId } from '../types';
import { freePoint } from './geometry';
import type { Rng } from './rng';
import { onGround, type Loot, type Player, type SlotState, type World } from './world';

type Drop = readonly [weight: number, kind: ItemKind, weapon?: WeaponId];
type Table = LootSpawn['tier'] | 'crate';
const TABLES: Record<Table, readonly Drop[]> = {
  common: [
    [24, 'medkit'], [20, 'ammo'], [11, 'armor'], [9, 'stim'],
    [13, 'weapon', 'scatter'], [10, 'weapon', 'rifle'], [14, 'weapon', 'saber'],
  ],
  rare: [
    [25, 'weapon', 'rifle'], [23, 'weapon', 'lance'], [23, 'weapon', 'rotary'], [22, 'armor'],
    [22, 'weapon', 'saber'],
  ],
  crate: [
    [28, 'medkit'], [24, 'ammo'], [12, 'armor'], [8, 'stim'],
    [6, 'weapon', 'scatter'], [4, 'weapon', 'rifle'], [2, 'weapon', 'lance'], [5, 'weapon', 'saber'],
  ],
};
/** Część maksymalnego zapasu, którą daje skrzynka amunicji i nowa broń. */
const AMMO_SHARE = 0.4;
const NEW_WEAPON_SHARE = 0.5;
/** Broń z podłogi nie wskakuje do ręki w środku strzelaniny. */
const EQUIP_CALM = 1;
const EQUIP_TIME = 0.2;

function pick(rng: Rng, table: readonly Drop[]): Drop {
  let r = rng.next() * table.reduce((s, d) => s + d[0], 0);
  for (const d of table) if ((r -= d[0]) < 0) return d;
  return table[0];
}

export function addLoot(w: World, kind: ItemKind, x: number, z: number, o: Partial<Loot> = {}): Loot {
  const def = o.weapon ? WEAPONS[o.weapon] : null;
  const item: Loot = {
    id: w.nextId++, kind, x, z,
    mag: def?.mag ?? 0, reserve: def ? Math.ceil(def.reserveMax * NEW_WEAPON_SHARE) : 0, ...o,
  };
  w.loot.push(item);
  return item;
}

function rollLoot(w: World, table: Table, x: number, z: number): void {
  const [, kind, weapon] = pick(w.rng, TABLES[table]);
  addLoot(w, kind, x, z, weapon ? { weapon } : {});
}

/** Łup na cały mecz: w trakcie nic się nie odnawia. */
export function resetLoot(w: World): void {
  w.loot = [];
  for (const s of w.map.lootSpawns) rollLoot(w, s.tier, s.x, s.z);
}

function scatter(w: World, x: number, z: number, i: number, n: number): { x: number; z: number } {
  const a = (i / Math.max(1, n)) * Math.PI * 2 + w.rng.range(-0.4, 0.4), d = n > 1 ? 0.9 : 0.2;
  return freePoint(w.map, x + Math.cos(a) * d, z + Math.sin(a) * d, 0.35);
}

export function dropFromCrate(w: World, x: number, z: number): void {
  const n = w.rng.chance(0.35) ? 2 : 1;
  for (let i = 0; i < n; i++) { const p = scatter(w, x, z, i, n); rollLoot(w, 'crate', p.x, p.z); }
}

export function dropOnDeath(w: World, p: Player): void {
  const drops: { kind: ItemKind; o?: Partial<Loot> }[] = [];
  for (const s of p.slots.slice(1)) if (s && s.mag + s.reserve > 0)
    drops.push({ kind: 'weapon', o: { weapon: s.weapon, mag: s.mag, reserve: s.reserve } });
  if (p.medkits > 0 && w.rng.chance(0.5)) drops.push({ kind: 'medkit' });
  if (w.rng.chance(0.5)) drops.push({ kind: 'ammo' });
  drops.forEach((d, i) => { const at = scatter(w, p.x, p.z, i, drops.length); addLoot(w, d.kind, at.x, at.z, d.o); });
}

/** Sloty na znalezione bronie. */
export const GUN_SLOTS = [1, 2, 3] as const;
export const owns = (p: Player, weapon: WeaponId): boolean => GUN_SLOTS.some((i) => p.slots[i]?.weapon === weapon);
export const freeSlot = (p: Player): SlotIndex | undefined => GUN_SLOTS.find((i) => !p.slots[i]);
/** Część pełnego zapasu amunicji; miecz jej nie potrzebuje. */
export const ammoShare = (s: SlotState): number => (Number.isFinite(s.reserve) ? s.reserve / WEAPONS[s.weapon].reserveMax : 1);

/** Broń, do której trafi amunicja: trzymana, a gdy jej nie trzeba, najbardziej pusta. */
function needsAmmo(p: Player): SlotState | null {
  const held = p.activeSlot === 0 ? null : p.slots[p.activeSlot];
  if (held && ammoShare(held) < 1) return held;
  let worst: SlotState | null = null;
  for (const i of GUN_SLOTS) {
    const s = p.slots[i];
    if (s && ammoShare(s) < (worst ? ammoShare(worst) : 1)) worst = s;
  }
  return worst;
}

function equip(p: Player, slot: SlotIndex): void {
  if (p.activeSlot !== slot) p.activeSlot = slot;
  p.reloadT = 0;
  p.equipT = EQUIP_TIME;
}

/** Podniesienie bez pytania; false = gracz tego nie potrzebuje. */
function autoPickup(w: World, p: Player, l: Loot): boolean {
  switch (l.kind) {
    case 'medkit': if (p.medkits >= PLAYER.maxMedkits) return false; p.medkits++; return true;
    case 'armor': if (p.armor >= PLAYER.maxArmor) return false; p.armor = PLAYER.maxArmor; return true;
    case 'stim': if (p.boostT > 1) return false; p.boostT = PLAYER.boostTime; return true;
    case 'ammo': {
      const s = needsAmmo(p);
      if (!s) return false;
      const max = WEAPONS[s.weapon].reserveMax;
      s.reserve = Math.min(max, s.reserve + Math.ceil(max * AMMO_SHARE));
      return true;
    }
    case 'weapon': {
      if (!l.weapon) return false;
      const s = p.slots.find((o, i) => i > 0 && o?.weapon === l.weapon);
      if (!s) {
        const free = freeSlot(p);
        if (free === undefined) return false;
        p.slots[free] = { weapon: l.weapon, mag: l.mag, reserve: l.reserve, cd: 0 };
        // Znaleziona broń zastępuje w ręku tylko blaster
        if (p.activeSlot === 0 && w.time - p.lastShotAt > EQUIP_CALM && p.healT <= 0) equip(p, free);
        return true;
      }
      const max = WEAPONS[s.weapon].reserveMax;
      if (s.reserve >= max) return false;
      s.reserve = Math.min(max, s.reserve + l.mag + l.reserve);
      return true;
    }
  }
}

function take(w: World, p: Player, l: Loot): void {
  w.loot.splice(w.loot.indexOf(l), 1);
  w.events.push({ t: 'pickup', by: p.id, kind: l.kind, ...(l.weapon ? { weapon: l.weapon } : {}), x: l.x, z: l.z });
}

/** Oddaje trzymaną broń, a z blasterem w ręku pierwszą znalezioną. */
function swapWeapon(w: World, p: Player, l: Loot): void {
  const slot = p.activeSlot || 1, old = p.slots[slot];
  if (!old || !l.weapon) return;
  take(w, p, l);
  p.slots[slot] = { weapon: l.weapon, mag: l.mag, reserve: l.reserve, cd: 0 };
  equip(p, slot);
  // Pustej broni nie zostawiamy: nikomu się nie przyda.
  if (old.mag + old.reserve > 0) addLoot(w, 'weapon', p.x, p.z, { weapon: old.weapon, mag: old.mag, reserve: old.reserve });
}

function stepPickups(w: World, p: Player): void {
  const near = w.loot
    .map((l) => ({ l, d: Math.hypot(l.x - p.x, l.z - p.z) }))
    .filter((e) => e.d <= PLAYER.pickupRadius)
    .sort((a, b) => a.d - b.d);
  for (const { l } of near) if (autoPickup(w, p, l)) take(w, p, l);
  const full = freeSlot(p) === undefined;
  const choice = near.find(({ l }) => full && l.weapon && !owns(p, l.weapon))?.l ?? null;
  p.nearbyLoot = choice?.id ?? null;
  if (p.wantInteract && choice) { swapWeapon(w, p, choice); p.nearbyLoot = null; }
  p.wantInteract = false;
}

export function stepLoot(w: World): void {
  if (w.phase !== 'waiting') for (const p of w.players.values()) if (onGround(p)) stepPickups(w, p);
}
