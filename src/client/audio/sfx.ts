import { WEAPONS } from '../../shared/config';
import type { ItemKind, WeaponId } from '../../shared/types';
import type { Voice } from './engine';

/** Brzmienia obcej planety: szklane, elektryczne. */
const vary = (v: number, by = 0.05): number => v * (1 + (Math.random() * 2 - 1) * by);

const blip = (v: Voice, at: number, f: number, gain: number, dur = 0.05): void => v.tone({ at, dur, wave: 'triangle', from: f, to: f * 1.25, gain });
/** Szklany dźwięk: nieharmoniczne składowe kryształu. */
const glass = (v: Voice, at: number, f: number, gain: number, dur = 0.7): void => {
  v.tone({ at, dur, from: f, gain: gain * 0.6 });
  v.tone({ at, dur: dur * 0.6, from: f * 2.41, gain: gain * 0.25 });
  v.tone({ at, dur: dur * 0.3, from: f * 4.07, gain: gain * 0.12 });
};

export const SHOT_LEN: Record<WeaponId, number> = { blaster: 0.3, scatter: 0.55, rifle: 0.4, lance: 1.3, rotary: 0.12, saber: 0.3 };

export function shot(v: Voice, w: WeaponId): void {
  switch (w) {
    case 'blaster':
      v.tone({ dur: 0.2, wave: 'triangle', from: vary(1250), to: 210, gain: 0.7 });
      v.tone({ dur: 0.14, wave: 'square', from: vary(840), to: 130, gain: 0.16 });
      v.noise({ dur: 0.04, type: 'highpass', from: 3600, gain: 0.45 });
      v.tone({ dur: 0.09, from: 150, to: 62, gain: 0.5 });
      break;
    case 'scatter':
      for (let i = 0; i < 4; i++) v.tone({ at: i * 0.012, dur: 0.26, wave: 'sawtooth', from: vary(620, 0.25), to: 90, gain: 0.2 });
      v.noise({ dur: 0.34, type: 'bandpass', from: 2600, to: 320, q: 1.1, gain: 0.9 });
      v.tone({ dur: 0.3, from: 120, to: 34, gain: 1 });
      v.noise({ at: 0.08, dur: 0.42, type: 'highpass', from: 5200, gain: 0.12 });
      break;
    case 'rifle':
      v.tone({ dur: 0.12, wave: 'sawtooth', from: vary(2300), to: 700, gain: 0.3 });
      v.tone({ dur: 0.28, from: vary(980), to: 420, gain: 0.5 });
      v.noise({ dur: 0.05, type: 'highpass', from: 4200, gain: 0.5 });
      v.tone({ dur: 0.12, from: 170, to: 55, gain: 0.6 });
      break;
    case 'lance':
      // Wyładowanie i długi, opadający ogon jonów
      v.noise({ dur: 0.06, type: 'highpass', from: 2500, gain: 1.1 });
      v.tone({ dur: 0.5, wave: 'sawtooth', from: vary(1700), to: 60, gain: 0.42 });
      v.tone({ dur: 0.5, from: 110, to: 28, gain: 1.2 });
      v.noise({ at: 0.04, dur: 1.2, type: 'bandpass', from: 3800, to: 260, q: 4, gain: 0.8 });
      glass(v, 0.05, 520, 0.18, 1.1);
      break;
    case 'rotary':
      v.tone({ dur: 0.075, wave: 'square', from: vary(1050, 0.1), to: 330, gain: 0.2 });
      v.tone({ dur: 0.07, from: vary(230, 0.1), to: 80, gain: 0.45 });
      v.noise({ dur: 0.025, type: 'highpass', from: 4600, gain: 0.25 });
      break;
    case 'saber': break;
  }
}

/** Zamach: rosnący i opadający świst powietrza z jasnym tonem ostrza. */
export const swing = (v: Voice): void => {
  v.noise({ dur: 0.26, type: 'bandpass', from: 700, to: 2600, q: 1.6, gain: 0.6, attack: 0.09 });
  v.tone({ dur: 0.15, wave: 'triangle', from: 196, to: 330, gain: 0.35, attack: 0.05 });
  v.tone({ at: 0.13, dur: 0.17, wave: 'triangle', from: 330, to: 175, gain: 0.32, attack: 0.02 });
  v.tone({ dur: 0.28, from: 588, to: 784, gain: 0.08, attack: 0.08 });
};
/** Bańka: szybko nadymający się, szklany ton. */
export const bubble = (v: Voice): void => {
  v.tone({ dur: 0.3, wave: 'triangle', from: 260, to: 1040, gain: 0.35, attack: 0.03 });
  v.noise({ dur: 0.22, type: 'bandpass', from: 900, to: 3800, q: 3, gain: 0.3, attack: 0.05 });
  glass(v, 0.06, 1175, 0.3, 0.4);
};
/** Fala: niskie uderzenie i oddalający się podmuch. */
export const wave = (v: Voice): void => {
  v.tone({ dur: 0.45, from: 190, to: 34, gain: 1.1 });
  v.noise({ dur: 0.6, type: 'bandpass', from: 2400, to: 220, q: 0.9, gain: 0.9, attack: 0.02 });
  v.tone({ dur: 0.3, wave: 'triangle', from: 880, to: 220, gain: 0.2 });
};
/** Odbita wiązka: szklane uderzenie i iskrzenie. */
export const deflect = (v: Voice): void => {
  glass(v, 0, vary(1480), 0.75, 0.55);
  v.noise({ dur: 0.05, type: 'highpass', from: 3000, gain: 0.7 });
  v.tone({ dur: 0.22, wave: 'triangle', from: 700, to: 1900, gain: 0.25 });
  for (let i = 0; i < 4; i++) v.noise({ at: 0.05 + Math.random() * 0.18, dur: 0.018, type: 'bandpass', from: vary(5200, 0.3), q: 3, gain: 0.3 });
};

export function reload(v: Voice, w: WeaponId): void {
  if (w === 'saber') return;
  const t = WEAPONS[w].reload;
  // Ogniwo wypada, nowe wskakuje i ładuje się coraz wyższym tonem
  v.noise({ at: 0.04, dur: 0.09, type: 'bandpass', from: 1800, to: 900, q: 2, gain: 0.35 });
  v.tone({ at: t * 0.3, dur: t * 0.55, wave: 'triangle', from: 170, to: 620, gain: 0.16, attack: t * 0.3 });
  const n = w === 'rotary' ? 6 : w === 'lance' ? 2 : 4;
  for (let i = 0; i < n; i++) blip(v, t * (0.34 + (i / n) * 0.48), 420 + i * 95, 0.13);
  v.noise({ at: t * 0.92, dur: 0.05, type: 'bandpass', from: 2300, q: 3, gain: 0.45 });
  blip(v, t * 0.93, 1180, 0.25, 0.09);
}
export const dry = (v: Voice): void => { blip(v, 0, 300, 0.35, 0.06); blip(v, 0.08, 220, 0.3, 0.08); };

export const hitTick = (v: Voice, armor: boolean): void => {
  v.tone({ dur: 0.07, wave: 'triangle', from: armor ? 2900 : 1750, to: armor ? 2300 : 1050, gain: 0.35 });
  v.noise({ dur: 0.03, type: 'highpass', from: 4500, gain: 0.25 });
};
export const flesh = (v: Voice): void => { v.noise({ dur: 0.07, type: 'bandpass', from: 2400, to: 700, q: 1, gain: 0.4 }); };
/** Potwierdzenie eliminacji: trzy szklane tony w górę. */
export const killBell = (v: Voice): void => {
  [784, 1175, 1568].forEach((f, i) => glass(v, i * 0.075, f, 0.42, 0.7));
  v.tone({ dur: 0.25, from: 98, to: 49, gain: 0.5 });
};
export const death = (v: Voice): void => {
  v.tone({ dur: 1, wave: 'sawtooth', from: 330, to: 41, gain: 0.22 });
  v.tone({ at: 0.04, dur: 1.1, from: 98, to: 33, gain: 0.7 });
  v.noise({ dur: 0.8, type: 'bandpass', from: 3000, to: 150, q: 3, gain: 0.35 });
};

export function impact(v: Voice, s: 'flesh' | 'wood' | 'stone' | 'dirt'): void {
  v.noise({ dur: 0.06, type: 'bandpass', from: vary(s === 'dirt' ? 900 : 3300, 0.2), to: 600, q: 1.5, gain: 0.4 });
  // Kadłub dzwoni metalicznie, kryształ szklanie
  if (s === 'wood') v.tone({ dur: 0.12, wave: 'triangle', from: vary(520, 0.15), to: 390, gain: 0.2 });
  else if (s === 'stone' && Math.random() < 0.5) glass(v, 0, vary(1900, 0.2), 0.14, 0.3);
}

export function crate(v: Voice): void {
  for (let i = 0; i < 4; i++) v.tone({ at: i * 0.03, dur: 0.14, wave: 'triangle', from: vary(430, 0.4), to: 200, gain: 0.32 });
  v.noise({ dur: 0.25, type: 'bandpass', from: 2800, to: 500, q: 1, gain: 0.55 });
}
export function pickup(v: Voice, kind: ItemKind): void {
  if (kind === 'weapon') { blip(v, 0, 392, 0.4, 0.08); blip(v, 0.08, 588, 0.4, 0.08); blip(v, 0.16, 880, 0.4, 0.14); return; }
  if (kind === 'ammo') { for (let i = 0; i < 3; i++) blip(v, i * 0.05, 740 + i * 120, 0.28); return; }
  const f = kind === 'armor' ? 392 : kind === 'stim' ? 440 : 523;
  glass(v, 0, f, 0.4, 0.35);
  glass(v, 0.08, f * 1.5, 0.4, 0.45);
}
export const healed = (v: Voice): void => { [440, 554, 659, 988].forEach((f, i) => glass(v, i * 0.06, f, 0.3, 0.5)); };
export const dash = (v: Voice): void => {
  v.noise({ dur: 0.26, type: 'bandpass', from: 900, to: 3400, q: 1.4, gain: 0.5, attack: 0.03 });
  v.tone({ dur: 0.22, from: 130, to: 320, gain: 0.3 });
};
export const spawn = (v: Voice): void => {
  [294, 440, 659].forEach((f, i) => glass(v, i * 0.09, f, 0.34, 0.6));
  v.noise({ dur: 0.5, type: 'bandpass', from: 600, to: 4200, q: 3, gain: 0.3, attack: 0.25 });
};
export const step = (v: Voice): void => {
  v.noise({ dur: 0.07, type: 'lowpass', from: vary(480, 0.2), to: 140, gain: 0.5, attack: 0.006 });
  // Miękki stuk magnetycznej podeszwy
  v.tone({ at: 0.01, dur: 0.05, from: vary(190, 0.1), to: 90, gain: 0.12 });
};

/** Wyładowanie na skafandrze. */
export const stormHurt = (v: Voice): void => {
  for (let i = 0; i < 5; i++) v.noise({ at: i * 0.035 + Math.random() * 0.02, dur: 0.028, type: 'bandpass', from: vary(3600, 0.35), q: 2, gain: 0.6 });
  v.tone({ dur: 0.22, wave: 'sawtooth', from: 118, to: 74, gain: 0.3 });
  v.tone({ dur: 0.14, from: 120, to: 58, gain: 0.5 });
};
/** Trzask pobliskiej burzy, dokładany losowo do jej szumu. */
export const crackle = (v: Voice): void => {
  const f = vary(2400, 0.5);
  for (let i = 0; i < 3; i++) v.noise({ at: Math.random() * 0.14, dur: 0.03, type: 'bandpass', from: f, q: 2.5, gain: 0.5 });
  v.noise({ at: 0.05, dur: 0.6, type: 'lowpass', from: 420, to: 90, gain: 0.35, attack: 0.05 });
};
/** Nowe koło ogłoszone: dwa spokojne, opadające sygnały syntezatora. */
export const ZONE_WAIT_LEN = 2;
export const zoneWait = (v: Voice): void => { for (const [at, f] of [[0, 880], [0.28, 659], [0.9, 880], [1.18, 659]] as const) glass(v, at, f, 0.55, 0.6); };
/** Koło rusza: alarm narastający razem z pomrukiem burzy. */
export const ZONE_MOVE_LEN = 3.4;
export const zoneMove = (v: Voice): void => {
  for (let i = 0; i < 4; i++) {
    v.tone({ at: i * 0.5, dur: 0.42, wave: 'triangle', from: 392, to: 622, gain: 0.4, attack: 0.05 });
    v.tone({ at: i * 0.5, dur: 0.42, wave: 'sawtooth', from: 196, to: 311, gain: 0.09, attack: 0.05 });
  }
  v.noise({ dur: 3.2, type: 'bandpass', from: 180, to: 1300, q: 3, gain: 0.8, attack: 1.8 });
};

export const hurt = (v: Voice): void => {
  v.tone({ dur: 0.16, from: 150, to: 55, gain: 0.9 });
  v.noise({ dur: 0.1, type: 'lowpass', from: 900, to: 250, gain: 0.7 });
};
/** Rozrywane opakowanie nanopakietu na początku leczenia. */
export const bandage = (v: Voice): void => {
  v.noise({ dur: 0.28, type: 'bandpass', from: 1400, to: 3400, q: 1.4, gain: 0.3, attack: 0.08 });
  v.noise({ at: 0.6, dur: 0.24, type: 'bandpass', from: 1200, to: 2600, q: 1.4, gain: 0.2, attack: 0.08 });
};

/** Drzwi promu otwarte: syk hydrauliki i dwa jasne sygnały „można skakać”. */
export const DOORS_LEN = 1.3;
export const doors = (v: Voice): void => {
  v.noise({ dur: 0.7, type: 'bandpass', from: 2600, to: 500, q: 1.2, gain: 0.5, attack: 0.04 });
  v.tone({ dur: 0.5, from: 90, to: 48, gain: 0.5, attack: 0.05 });
  for (const at of [0.35, 0.6]) { v.tone({ at, dur: 0.2, wave: 'triangle', from: 880, gain: 0.4 }); glass(v, at, 1319, 0.28, 0.5); }
};
/** Skok: zwolnienie zaczepu i uderzenie wiatru. */
export const JUMP_LEN = 0.8;
export const jump = (v: Voice): void => {
  v.noise({ dur: 0.05, type: 'bandpass', from: 1700, q: 3, gain: 0.6 });
  v.tone({ dur: 0.22, from: 210, to: 70, gain: 0.5 });
  v.noise({ at: 0.03, dur: 0.75, type: 'bandpass', from: 420, to: 1900, q: 0.9, gain: 0.7, attack: 0.16 });
};
/** Lądowanie: głuche uderzenie butów, osiadający pył i gasnące dysze. */
export const LAND_LEN = 0.75;
export const land = (v: Voice): void => {
  v.tone({ dur: 0.24, from: 135, to: 42, gain: 1 });
  v.noise({ dur: 0.09, type: 'lowpass', from: 1500, to: 300, gain: 0.8 });
  v.noise({ at: 0.04, dur: 0.6, type: 'bandpass', from: 1500, to: 260, q: 0.8, gain: 0.35, attack: 0.03 });
  v.tone({ at: 0.07, dur: 0.28, wave: 'triangle', from: 520, to: 180, gain: 0.12 });
};
