import type { GameEvent, Snapshot } from './types';

/**
 * Czy widz może dostać zdarzenie. Czysta funkcja, używana też przez grę offline.
 * Strzały i trafienia pocisków są jawne: strzał odsłania strzelca, a pocisk widać wszędzie.
 */
export function canSeeEvent(ev: GameEvent, viewerId: string | null, snap: Snapshot): boolean {
  const sees = (id: string): boolean => id === viewerId || snap.players.some((p) => p.id === id);
  switch (ev.t) {
    case 'dash': case 'heal': case 'pickup': case 'reload': case 'dryFire': case 'bubble': case 'jump': case 'land':
      return sees(ev.by);
    case 'spawn':
      return sees(ev.id);
    case 'hit':
      return ev.by === viewerId || sees(ev.target);
    case 'swing': case 'wave':
      return sees(ev.by);
    case 'stormHit':
      return sees(ev.target);
    case 'shot': case 'impact': case 'deflect': case 'reflect': case 'kill': case 'crateBreak':
    case 'scores': case 'matchStart': case 'matchEnd': case 'zone':
      return true;
  }
}
