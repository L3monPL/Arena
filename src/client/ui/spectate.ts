import type { RenderView } from '../contracts';
import { PLAYER } from '../../shared/config';
import type { KillCause, PlayerView, WeaponId } from '../../shared/types';
import { barCell, cell, classCell, el, showCell, textCell } from './dom';
import { icon, weaponIcon } from './icons';
import type { Roster } from './names';
import { awardBox, type Award, type Profile } from './profile';
import { S } from './strings';
import { causeName } from './labels';

/** Tyle zostajemy przy poległym, zanim kamera przejdzie dalej. */
const LINGER = 1.5;
const BOARD_TIME = 6;
/** Klikanie z rozpędu po śmierci nie może od razu wybrać przycisku. */
const GUARD = 0.6;

export type SpectateAction = 'prev' | 'next' | 'watch' | 'restart';
interface Actions { restart: () => void; leave: () => void }

export function button(parent: HTMLElement, text: string, cls: string, fn: () => void, padKey?: string): HTMLButtonElement {
  const b = el('button', cls, parent, text);
  b.type = 'button';
  if (padKey) el('span', 'da-padkey', b, padKey);
  b.addEventListener('click', fn);
  return b;
}

/** Po odpadnięciu: plansza z miejscem, pasek widza i wybór oglądanego gracza. */
export function createSpectate(root: HTMLElement, roster: Roster, profile: Profile, actions: Actions) {
  let out = false;
  let blocks = false;
  let board = false;
  /** Miejsce gracza; 0 u widza, który wszedł w trakcie meczu i nie ma czego zobaczyć na planszy. */
  let place = 0;
  let age = 0;
  let watchId: string | null = null;
  /** Ile sekund temu zginął oglądany; -1 = żyje. */
  let gone = -1;
  let lastX = 0;
  let lastZ = 0;
  let last: RenderView | null = null;
  const killers = new Map<string, string | null>();

  // Plansza po odpadnięciu
  const box = el('div', 'da-out', root);
  box.hidden = true;
  const card = el('div', 'da-card', box);
  const title = textCell(el('h2', '', card));
  const cause = el('div', '', card);
  cause.hidden = true;
  const causeLabel = el('p', '', cause);
  const causeWho = el('p', 'da-who', cause);
  const causeGun = el('p', 'da-gun', cause);
  const kills = textCell(el('p', 'da-mykills', card));
  const pay = awardBox(card, profile);
  const buttons = el('div', 'da-stack', card);
  const ready = (fn: () => void) => (): void => { if (age > GUARD) fn(); };
  button(buttons, S.out.restart, 'da-play', ready(actions.restart), 'Y');
  button(buttons, S.out.watch, 'da-btn', ready(() => watch()), 'A');
  button(buttons, S.out.menu, 'da-btn', ready(actions.leave));
  const showBoard = showCell(box);

  // Pasek widza
  const bar = el('div', 'da-watch', root);
  bar.hidden = true;
  const arrow = (dir: 'prev' | 'next', key: string): void => {
    const b = button(bar, '', `da-step ${dir}`, () => act(dir), key);
    b.setAttribute('aria-label', dir === 'prev' ? S.out.prev : S.out.next);
    b.prepend(icon('arrow'));
  };
  arrow('prev', 'LB');
  const info = el('div', 'da-watched', bar);
  const line = el('p', '', info);
  el('span', '', line, `${S.out.watching} `);
  const name = textCell(el('b', '', line));
  const hp = el('div', 'da-whp', info);
  const hpFill = barCell(el('i', '', hp));
  const hpNum = textCell(el('b', '', hp));
  const gun = el('p', 'da-gun', info);
  const setGun = cell<WeaponId | null>((w) => {
    gun.replaceChildren(...(w ? [weaponIcon(w), el('span', '', undefined, S.weapons[w].short)] : []));
  });
  arrow('next', 'RB');
  button(bar, S.out.restart, 'da-play', ready(actions.restart), 'Y');
  button(bar, S.out.menu, 'da-btn', ready(actions.leave));
  const showBar = showCell(bar);
  const isOut = classCell(root, 'is-out');
  const isBoard = classCell(root, 'is-board');

  const find = (id: string | null): PlayerView | undefined => id === null ? undefined : last?.players.find((p) => p.id === id);
  const follow = (p: PlayerView | undefined): void => { watchId = p?.id ?? null; gone = p ? -1 : LINGER; };

  /** Następny po śmierci `of`: jego zabójca, a gdy też nie żyje, najbliższy żywy. */
  const heir = (of: string | null): PlayerView | undefined => {
    const killer = find((of !== null && killers.get(of)) || null);
    if (killer?.alive) return killer;
    let best: PlayerView | undefined;
    let bestD = Infinity;
    for (const p of last?.players ?? []) {
      const d = Math.hypot(p.x - lastX, p.z - lastZ);
      if (p.alive && p.id !== last?.selfId && d < bestD) { best = p; bestD = d; }
    }
    return best;
  };
  const step = (dir: 1 | -1): void => {
    // Kolejność według id, bo kolejność w snapshocie może się zmieniać
    const list = (last?.players ?? []).filter((p) => p.alive && p.id !== last?.selfId).sort((a, b) => a.id < b.id ? -1 : 1);
    if (list.length === 0) return;
    const i = list.findIndex((p) => p.id === watchId);
    follow(i < 0 ? heir(watchId) : list[(i + dir + list.length) % list.length]);
  };
  const watch = (): void => {
    board = false;
    if (watchId === null) follow(heir(last?.selfId ?? null));
  };
  const act = (a: SpectateAction): void => {
    if (!blocks || age <= GUARD) return;
    if (a === 'restart') return actions.restart();
    if (!out) return;
    if (a === 'watch') { if (board) watch(); }
    else if (!board || place === 0) step(a === 'next' ? 1 : -1);
  };
  const clearCause = (): void => { cause.hidden = true; killers.clear(); };
  const reset = (): void => {
    out = blocks = board = false;
    age = 0;
    watchId = null;
    gone = -1;
    last = null;
    clearCause();
    showBoard(false);
    showBar(false);
    isOut(false);
    isBoard(false);
  };

  return {
    get watchId() { return watchId; },
    /** Gracz ogląda innych albo wynik, więc nie steruje postacią. */
    get blocks() { return blocks; },
    get out() { return out; },
    act,
    reset,
    newMatch: clearCause,
    kill(target: string, by: string | null, weapon: KillCause, selfId: string | null): void {
      const killer = by === target ? null : by;
      killers.set(target, killer);
      if (target !== selfId) return;
      const storm = weapon === 'storm';
      causeLabel.textContent = S.out.cause;
      causeWho.textContent = storm ? causeName(weapon) : killer === null ? S.out.self : last ? roster.name(killer, last) : roster.row(killer)?.name ?? '?';
      causeGun.replaceChildren(weaponIcon(weapon), ...(storm ? [] : [el('span', '', undefined, causeName(weapon))]));
      cause.hidden = false;
    },
    update(view: RenderView, dt: number, tab: boolean, award: Award | null): void {
      last = view;
      place = view.self?.place ?? 0;
      const ended = view.phase === 'ended';
      const nowOut = view.phase !== 'waiting' && (place > 0 || find(view.selfId)?.alive === false) && !(ended && view.winnerId === view.selfId);
      const nowBlocks = nowOut || ended;
      if (nowBlocks && !blocks) {
        age = 0;
        board = nowOut && !ended;
        watchId = null;
        gone = 0;
        const me = find(view.selfId);
        if (me) { lastX = me.x; lastZ = me.z; }
      }
      out = nowOut;
      blocks = nowBlocks;
      age += dt;
      if (ended) {
        watchId = view.winnerId !== view.selfId && find(view.winnerId) ? view.winnerId : null;
      } else if (out) {
        const p = find(watchId);
        if (p?.alive) { gone = -1; lastX = p.x; lastZ = p.z; }
        // Kto wyszedł z meczu, tego nie ma w widoku i nie ma przy kim czekać
        else if (watchId !== null && !p) gone = LINGER;
        else gone = Math.max(0, gone) + dt;
        if (gone >= LINGER) follow(heir(watchId ?? view.selfId));
        if (board && age > BOARD_TIME) watch();
      } else watchId = null;

      const playing = out && !ended;
      isOut(out);
      const open = playing && board && place > 0;
      isBoard(open);
      showBoard(open && !tab);
      showBar(playing && !open);
      if (!playing) return;
      if (open) {
        pay(award);
        title(S.out.place(place, view.startCount));
        kills(S.out.kills(find(view.selfId)?.kills ?? roster.row(view.selfId)?.kills ?? 0));
      } else {
        const p = find(watchId);
        name(p?.name ?? '');
        hpFill(p?.alive ? p.hp / PLAYER.maxHp : 0);
        hpNum(p?.alive ? Math.ceil(p.hp) : 0);
        setGun(p?.weapon ?? null);
      }
    },
  };
}
