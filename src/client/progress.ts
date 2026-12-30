import type { BotLevel } from '../shared/config';

/** Punkty i poziomy profilu. Czyste funkcje; zapis jest w ui/profile.ts, a opis zasad w docs/ROYALE.md. */
export const POINTS = { outlived: 10, win: 5, kill: 25 } as const;
export const RATES: Record<BotLevel | 'online', number> = { easy: 0.6, normal: 1, hard: 1.25, expert: 1.5, online: 1.25 };

export interface Result { place: number; players: number; kills: number; won: boolean; rate: number }

/** Miejsce i wygrana zależą od liczby rywali, więc mały mecz daje proporcjonalnie mniej. */
export function matchPoints({ place, players, kills, won, rate }: Result) {
  const rivals = Math.max(0, players - 1);
  const outlived = Math.max(0, Math.min(rivals, players - place)) * POINTS.outlived;
  const win = won ? rivals * POINTS.win : 0;
  const kill = kills * POINTS.kill;
  return { outlived, win, kill, total: Math.round((outlived + win + kill) * rate) };
}

/** Rodzaj przedmiotu: 0 postać, 1 smuga, 2 kolor miecza, 3 efekt miecza, 4 fala uderzeniowa (kolejność zakładek personalizacji). */
export type Item = readonly [kind: number, n: number];
const FREE: readonly Item[] = [[0, 0], [0, 1], [1, 0], [2, 0], [2, 1], [2, 3], [3, 0], [4, 0]];
/** Nagrody za kolejne poziomy, od drugiego. */
const MAIN: readonly Item[] = [
  [1, 1], [2, 2], [0, 4], [3, 2], [2, 4], [1, 3], [0, 5], [2, 5], [3, 1], [2, 6], [0, 2], [1, 2],
  [2, 7], [3, 5], [0, 6], [2, 8], [1, 5], [0, 3], [3, 3], [2, 9], [0, 7], [1, 4], [3, 4], [2, 10],
];
/** Druga nagroda na wybranych poziomach. Osobno, bo wstawienie do listy przesunęłoby już zdobyte rzeczy. */
const WAVES: Record<number, number> = { 2: 1, 6: 2, 10: 3, 14: 4, 18: 5, 24: 6 };
export const REWARDS: readonly (readonly Item[])[] = MAIN.map((item, i) => (i + 2 in WAVES ? [item, [4, WAVES[i + 2]!]] : [item]));
export const MAX_LEVEL = REWARDS.length + 1;

const same = (a: Item, b: Item): boolean => a[0] === b[0] && a[1] === b[1];
export const isFree = (item: Item): boolean => FREE.some((f) => same(f, item));
/** Poziom, od którego przedmiot jest dostępny. */
export const levelOf = (item: Item): number => (isFree(item) ? 1 : REWARDS.findIndex((r) => r.some((i) => same(i, item))) + 2);

/** Suma punktów potrzebna na dany poziom: pierwszy krok kosztuje 100, każdy następny o 25 więcej. */
export const pointsFor = (level: number): number => (level - 1) * 100 + (25 * (level - 1) * (level - 2)) / 2;
export function levelAt(points: number): number {
  let level = 1;
  while (level < MAX_LEVEL && points >= pointsFor(level + 1)) level++;
  return level;
}
