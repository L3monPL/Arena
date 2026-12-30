import { PLAYER } from '../config';
import type { KillCause } from '../types';
import { dropOnDeath } from './loot';
import { aliveCount, onGround, type Player, type World } from './world';

/** Bańka przejmuje jedno trafienie i znika; true = obrażeń nie ma. bullet = pocisk, który się na niej rozbił. */
export function popBubble(w: World, p: Player, x: number, z: number, bullet = -1): boolean {
  if (p.bubbleT <= 0 || p.shieldT > 0 || w.phase !== 'playing') return false;
  p.bubbleT = 0;
  w.events.push({ t: 'deflect', by: p.id, bullet, x, z });
  return true;
}

/** Wszystkie obrażenia są całkowite, więc hp i pancerz też takie pozostają. */
export function applyDamage(w: World, target: Player, amount: number, by: string, weapon: KillCause,
  x: number, z: number): void {
  if (!onGround(target) || target.shieldT > 0 || w.phase !== 'playing' || amount <= 0 || popBubble(w, target, x, z)) return;
  const absorbed = Math.min(target.armor, Math.round(amount * PLAYER.armorAbsorb));
  target.armor -= absorbed;
  target.hp = Math.max(0, target.hp - (amount - absorbed));
  target.hurtAt = w.time;
  target.hurtBy = by;
  emitHit(w, by, target.id, amount, x, z, absorbed > 0);
  if (target.hp <= 0) kill(w, target, by, weapon);
}

/** Burza omija pancerz i tarczę, a śmierć nie jest niczyją zasługą. */
export function applyStorm(w: World, target: Player, amount: number): void {
  if (!onGround(target) || w.phase !== 'playing' || amount <= 0) return;
  target.hp = Math.max(0, target.hp - amount);
  target.hurtAt = w.time;
  target.hurtBy = null;
  w.events.push({ t: 'stormHit', target: target.id, damage: amount, x: target.x, z: target.z });
  if (target.hp <= 0) kill(w, target, null, 'storm');
}

/** Śruciny z jednego ticku łączymy w jedno trafienie: czytelniejsza liczba i mniej ruchu w sieci. */
function emitHit(w: World, by: string, target: string, damage: number, x: number, z: number, armor: boolean): void {
  for (let i = w.tickEvents; i < w.events.length; i++) {
    const e = w.events[i];
    if (e.t === 'hit' && e.by === by && e.target === target) {
      e.damage += damage;
      e.armor ||= armor;
      return;
    }
  }
  w.events.push({ t: 'hit', by, target, damage, x, z, armor });
}

function kill(w: World, target: Player, by: string | null, weapon: KillCause): void {
  const killer = by === null || by === target.id ? undefined : w.players.get(by);
  target.alive = false;
  target.place = aliveCount(w) + 1;
  target.vx = target.vz = target.dashT = 0;
  target.reloadT = target.healT = target.bubbleT = target.waveT = target.boostT = target.fireBuffer = target.swingT = 0;
  target.nearbyLoot = null;
  target.wantInteract = false;
  if (killer) killer.kills++;
  w.events.push({ t: 'kill', by: killer?.id ?? null, target: target.id, weapon, x: target.x, z: target.z });
  w.scoresDirty = true;
  dropOnDeath(w, target);
}
