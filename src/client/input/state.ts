import type { SlotIndex } from '../../shared/types';

/** Zbocza zapamiętane do najbliższego sample(), żeby szybkie naciśnięcie nie zginęło między tickami. */
export interface Edges { fire: boolean; reload: boolean; interact: boolean; dash: boolean; bubble: boolean; wave: boolean; /** Następna (1) albo poprzednia (-1) broń. */ swap: -1 | 0 | 1; slot: -1 | SlotIndex }

export function createEdges(): Edges {
  return { fire: false, reload: false, interact: false, dash: false, bubble: false, wave: false, swap: 0, slot: -1 };
}
export function clearEdges(e: Edges): void {
  e.fire = e.reload = e.interact = e.dash = e.bubble = e.wave = false;
  e.swap = 0;
  e.slot = -1;
}

/** Odczyt urządzenia bez myszy (dotyk, gamepad). aim = null, gdy gałka w spoczynku. */
export interface StickState {
  mx: number;
  mz: number;
  aim: { x: number; z: number } | null;
  fire: boolean;
  heal: boolean;
  /** Trzymany przycisk uniku: ciąg jetpacka. */
  jet: boolean;
}
