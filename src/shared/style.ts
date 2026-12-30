/** Efekty wybierane w menu. Tylko wygląd: numery idą do snapshotu, a barwy i kształty zna klient. */
export const TRAIL = { classic: 0, comet: 1, lightning: 2, sparks: 3, rainbow: 4, helix: 5 } as const;
export const BLADE_FX = { classic: 0, unstable: 1, pulse: 2, fire: 3, dark: 4, glitter: 5 } as const;
export const WAVE_FX = { classic: 0, ice: 1, tsunami: 2, thunder: 3, bass: 4, lava: 5, hole: 6 } as const;
/** 0 = kolor postaci, ostatni = tęczowy. */
export const BLADE_COLOR_COUNT = 11;

export type Style = readonly [trail: number, bladeColor: number, bladeFx: number, wave: number];
export const STYLE_SIZES: Style = [Object.keys(TRAIL).length, BLADE_COLOR_COUNT, Object.keys(BLADE_FX).length, Object.keys(WAVE_FX).length];
export const DEFAULT_STYLE: Style = [0, 0, 0, 0];

/** Wygląd wybrany przez gracza; brak pola = dobiera symulacja. */
export interface Look { skin?: number; style?: Style }

export const isStyle = (v: unknown): v is Style =>
  Array.isArray(v) && v.length === STYLE_SIZES.length && v.every((n, i) => Number.isInteger(n) && n >= 0 && n < STYLE_SIZES[i]!);
