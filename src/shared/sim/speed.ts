import { PLAYER, WEAPONS } from '../config';
import type { PlayerView } from '../types';

/** Mnożnik prędkości ruchu; wspólne źródło dla symulacji i predykcji klienta. */
export function speedMultiplier({ weapon, healing, boosted }: Pick<PlayerView, 'weapon' | 'healing' | 'boosted'>): number {
  return WEAPONS[weapon].move * (healing ? PLAYER.healSlow : 1) * (boosted ? PLAYER.boostMul : 1);
}
