import { describe, expect, it } from 'vitest';
import { BLADE_COLOR_COUNT, STYLE_SIZES } from '../src/shared/style';
import { SKIN_COUNT } from '../src/shared/config';
import { levelAt, levelOf, matchPoints, MAX_LEVEL, pointsFor, REWARDS } from '../src/client/progress';

const full = { players: 12, rate: 1, won: false, kills: 0 };

describe('punkty i poziomy profilu', () => {
  it('wygrana bez zabójstw jest warta tyle, co 5 zabójstw i 8. miejsce', () => {
    const quiet = matchPoints({ ...full, place: 1, won: true }).total;
    expect(quiet).toBe(165);
    expect(matchPoints({ ...full, place: 8, kills: 5 }).total).toBe(quiet);
  });
  it('mały mecz i łatwe boty dają mniej, a ostatnie miejsce bez zabójstw nic', () => {
    expect(matchPoints({ place: 1, players: 2, kills: 1, won: true, rate: 0.6 }).total).toBe(24);
    expect(matchPoints({ ...full, place: 12 }).total).toBe(0);
  });
  it('poziom zmienia się dokładnie na progu i zatrzymuje na ostatnim', () => {
    for (let l = 2; l <= MAX_LEVEL; l++) {
      expect(levelAt(pointsFor(l) - 1)).toBe(l - 1);
      expect(levelAt(pointsFor(l))).toBe(l);
    }
    expect(levelAt(1e9)).toBe(MAX_LEVEL);
  });
  it('każdy przedmiot jest darmowy albo jest nagrodą dokładnie jednego poziomu', () => {
    const sizes = [SKIN_COUNT, ...STYLE_SIZES];
    expect(sizes[2]).toBe(BLADE_COLOR_COUNT);
    const all = sizes.flatMap((n, kind) => Array.from({ length: n }, (_, i) => levelOf([kind, i])));
    // levelOf nieznanego przedmiotu to 1, więc liczba darmowych musi się zgadzać
    expect(all.filter((l) => l === 1)).toHaveLength(8);
    expect(all.filter((l) => l > 1).sort((a, b) => a - b)).toEqual(REWARDS.flatMap((r, i) => r.map(() => i + 2)));
  });
});
