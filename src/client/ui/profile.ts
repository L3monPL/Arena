import type { RenderView } from '../contracts';
import { isFree, levelAt, levelOf, matchPoints, MAX_LEVEL, pointsFor, REWARDS, type Item } from '../progress';
import { barCell, cell, el, showCell, textCell } from './dom';
import { load, save } from './settings';
import { S } from './strings';

const itemName = ([kind, n]: Item): string => `${S.style.tabs[kind]!}: ${[S.skins, S.style.trail, S.style.color, S.style.blade, S.style.wave][kind]![n]!}`;
const isItem = (v: unknown): v is Item => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && n >= 0);

export type Profile = ReturnType<typeof createProfile>;
/** Punkty gracza w tej przeglądarce. `equipped`: wygląd wybrany, zanim powstał profil, zostaje odblokowany. */
export function createProfile(equipped: readonly Item[]) {
  let points = 0;
  let owned: Item[] = equipped.filter((i) => !isFree(i));
  const read = (): boolean => {
    try {
      const v = JSON.parse(load('profile') ?? 'null') as { points?: unknown; owned?: unknown } | null;
      if (!v || !Number.isFinite(v.points)) return false;
      points = Math.max(0, Math.floor(v.points as number));
      owned = Array.isArray(v.owned) ? v.owned.filter(isItem) : [];
      return true;
    } catch { return false; }
  };
  const write = (): void => save('profile', JSON.stringify({ points, owned }));
  if (!read()) write();
  return {
    get points() { return points; },
    get level() { return levelAt(points); },
    has: (item: Item): boolean => levelOf(item) <= levelAt(points) || owned.some((o) => o[0] === item[0] && o[1] === item[1]),
    add(n: number): void {
      // Druga karta z grą mogła w międzyczasie coś dopisać
      read();
      points += n;
      write();
    },
  };
}

/** Poziom, pasek do następnego i najbliższa nagroda. */
export function rankBar(parent: HTMLElement, profile: Profile) {
  const box = el('div', 'da-rank', parent);
  const top = el('p', '', box);
  const level = textCell(el('b', '', top));
  const count = textCell(el('span', '', top));
  const bar = barCell(el('i', '', el('div', 'da-xp', box)));
  const next = textCell(el('p', 'da-next', box));
  return (): void => {
    const l = profile.level, from = pointsFor(l), max = l === MAX_LEVEL;
    level(S.rank.level(l));
    count(max ? S.rank.points(profile.points) : S.rank.progress(profile.points - from, pointsFor(l + 1) - from));
    bar(max ? 1 : (profile.points - from) / (pointsFor(l + 1) - from));
    next(max ? S.rank.max : S.rank.next(REWARDS[l - 1]!.map(itemName).join(', ')));
  };
}

export interface Award { total: number; why: string; level: number; fresh: string[] }
/** Rozlicza mecz, gdy gracz zna swoje miejsce. Kto wyszedł żywy albo dołączył w trakcie, nie dostaje nic. */
export function createRewards(profile: Profile) {
  let given = 0;
  let levelBefore = 0;
  let award: Award | null = null;
  const reset = (): void => { given = 0; award = null; };
  return {
    reset,
    update(view: RenderView, kills: number, rate: number, rateName: string): Award | null {
      const place = view.self?.place ?? 0;
      if (view.phase === 'waiting' || place === 0) { reset(); return null; }
      const won = view.phase === 'ended' && view.winnerId === view.selfId;
      const p = matchPoints({ place, players: view.startCount, kills, won, rate });
      // Pocisk wystrzelony przed śmiercią może jeszcze kogoś trafić, więc dopisujemy różnicę
      if (award && p.total <= given) return award;
      if (!award) levelBefore = profile.level;
      profile.add(p.total - given);
      given = p.total;
      const level = profile.level;
      award = {
        total: p.total, why: S.rank.why(p.outlived, p.kill, p.win, rate, rateName), level: level > levelBefore ? level : 0,
        fresh: REWARDS.slice(levelBefore - 1, level - 1).flat().map(itemName),
      };
      return award;
    },
  };
}

/** Rozliczenie na planszy po odpadnięciu i na końcu meczu. */
export function awardBox(parent: HTMLElement, profile: Profile) {
  const box = el('div', 'da-award', parent);
  box.hidden = true;
  const show = showCell(box);
  const total = el('p', 'da-pts', box), why = el('p', 'da-why', box);
  const up = el('p', 'da-up', box);
  const rank = rankBar(box, profile);
  const fill = cell<Award | null>((a) => {
    if (!a) return;
    total.textContent = S.rank.gain(a.total);
    why.textContent = a.why;
    up.hidden = !a.level;
    up.textContent = a.level ? S.rank.up(a.level, a.fresh) : '';
    rank();
  });
  return (a: Award | null): void => { show(!!a); fill(a); };
}
