import type { AirState, SlotIndex } from '../../shared/types';

export type Device = 'mouse' | 'touch' | 'pad';

/**
 * Wspólny stan interfejsu i sterowania. Kontrakt InputController nie zna slotów ani łupu,
 * a UI nie zna położenia celownika, więc oba moduły wymieniają te dane tutaj.
 */
export const link = {
  pointer: { x: innerWidth / 2, y: innerHeight / 2 },
  device: (matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse') as Device,
  /** Zapisuje UI, czyta sterowanie. */
  activeSlot: 0 as SlotIndex,
  /** Liczba broni; zajmują sloty po kolei. */
  guns: 1,
  canInteract: false,
  /** Broń strzela ciągle przy trzymanym spuście. */
  autoWeapon: false,
  medkits: 0,
  dashReady: true,
  bubbleReady: true,
  waveReady: true,
  /** Stan powietrzny własnego gracza: od niego zależy, co robi przycisk uniku. */
  air: 'ground' as AirState,
  doorsOpen: false,
  fuel: 0,
  /** Duża mapa zajmuje na telefonie górę strefy lewej gałki. */
  bigMap: false,
  /** Podpina UI; wywołuje gamepad i przyciski dotykowe. */
  onPause: null as (() => void) | null,
  onScores: null as ((show: boolean) => void) | null,
  onMap: null as (() => void) | null,
  /** Przyciski gamepada, gdy gracz odpadł i ogląda innych. */
  onSpectate: null as ((a: 'prev' | 'next' | 'watch' | 'restart') => void) | null,
  onDevice: null as ((d: Device) => void) | null,
};

export function setDevice(d: Device): void {
  if (link.device === d) return;
  link.device = d;
  link.onDevice?.(d);
}
