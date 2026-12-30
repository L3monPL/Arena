import { PLAYER, SABER, WEAPONS } from '../../config';
import type { WeaponId } from '../../types';
import { GUN_SLOTS } from '../loot';
import type { Player } from '../world';
import { angleDiff, dist, type BotCtx } from './state';

/** Z tej odległości da się dobiec z mieczem, zanim strzelec zdąży zabić; drugi próg to histereza zamiany. */
const RUSH = 8, RUSH_KEEP = 11;
/** Strzelec nie chce miecza bliżej niż tyle. */
const KEEP_AWAY = 7.5;
const PARRY_DIST = 9;

const held = (p: Player): WeaponId => (p.slots[p.activeSlot] ?? p.slots[0]).weapon;
export const isMelee = (id: WeaponId): boolean => WEAPONS[id].melee !== undefined;
export const holdsBlade = (p: Player): boolean => isMelee(held(p));

/** Czy przy celu w tej odległości miecz jest lepszy od broni palnej. */
export const bladeFits = (p: Player, d: number): boolean => d < (holdsBlade(p) ? RUSH_KEEP : RUSH);

/** Najmniejszy dystans strzelca do widocznego przeciwnika z mieczem; 0, gdy ten nie ma miecza. */
export function bladeDistance({ w, m }: BotCtx): number {
  const foe = m.visible && m.target ? w.players.get(m.target) : undefined;
  return foe && holdsBlade(foe) ? KEEP_AWAY : 0;
}

/** Cięcie: trzyma ogień, gdy cel jest w zasięgu i przed ostrzem. */
export const canSlash = (p: Player, d: number, off: number): boolean => {
  const def = WEAPONS[held(p)];
  return !!def.melee && d < def.range + PLAYER.radius * 0.8 && off < def.melee.arc * 0.7;
};

/** Zamach w nadlatujący pocisk; nie zawsze, bo bezbłędna zasłona byłaby nie do przebicia. */
export function wantsParry({ w, p, m }: BotCtx): boolean {
  for (const b of w.bullets) {
    if (b.by === p.id) continue;
    const x = p.x - b.x, z = p.z - b.z, along = x * b.dx + z * b.dz;
    if (along <= 0 || along > PARRY_DIST || Math.abs(x * b.dz - z * b.dx) > 1) continue;
    if (Math.abs(angleDiff(Math.atan2(-b.dz, -b.dx), m.aim)) > SABER.deflectArc) continue;
    return m.rng.chance(0.06 + 0.16 * m.skill);
  }
  return false;
}

/** Unik jako doskok z mieczem albo odskok od niego. */
export function bladeDash(c: BotCtx, d: number): boolean {
  const { p, m } = c;
  if (p.dashCd > 0) return false;
  if (holdsBlade(p)) return d > 3 && d < 7 && m.rng.chance(0.08 + 0.12 * m.skill);
  return d < 4 && bladeDistance(c) > 0 && m.rng.chance(0.1 + 0.15 * m.skill);
}

/** Cel schował się tuż obok: z mieczem opłaca się wejść za róg. */
export const ambush = ({ p, m }: BotCtx): boolean => holdsBlade(p) && dist(p, m.seen) < RUSH;

/** Bez celu na oku: blaster, gdy wróg jest gdzieś dalej za osłoną, a miecz w drodze, bo biega się z nim szybciej. */
export function carryBlade({ w, p, m, cmd }: BotCtx, d: number): void {
  const blade = GUN_SLOTS.find((i) => p.slots[i]?.weapon === 'saber');
  if (!blade || w.time < m.swapAt || p.reloadT > 0) return;
  const want = w.time - m.seen.at < 4 && d > RUSH ? 0 : blade;
  if (want === p.activeSlot) return;
  cmd.slot = want;
  m.swapAt = w.time + 1.2;
}
