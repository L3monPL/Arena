import type { RenderView } from '../contracts';
import { el, showCell, textCell } from './dom';
import { icon } from './icons';
import type { Roster } from './names';
import { awardBox, type Award, type Profile } from './profile';
import { button } from './spectate';
import { S } from './strings';

function table(parent: HTMLElement) {
  const t = el('table', 'da-table', parent);
  const hr = el('tr', '', el('thead', '', t));
  for (const h of ['', S.scores.player, S.scores.kills]) el('th', '', hr, h);
  const body = el('tbody', '', t);
  const rows = Array.from({ length: 16 }, () => {
    const tr = el('tr', '', body);
    tr.hidden = true;
    const pos = el('td', 'n', tr);
    const who = el('td', '', tr);
    const name = el('span', 'who', who);
    const bot = el('small', '', who, S.scores.bot);
    const out = el('small', 'out', who, S.scores.out);
    return { tr, pos, name, bot, out, k: el('td', 'n', tr) };
  });
  let shown = '';
  /** live: mecz trwa, więc odpadłych trzeba odróżnić od żywych. */
  return (roster: Roster, selfId: string | null, live: boolean): void => {
    const key = `${roster.version}|${selfId}|${live}`;
    if (key === shown) return;
    shown = key;
    rows.forEach((r, i) => {
      const s = roster.rows[i];
      r.tr.hidden = !s;
      if (!s) return;
      r.tr.classList.toggle('me', s.id === selfId);
      const gone = live && s.place > 0;
      r.tr.classList.toggle('gone', gone);
      r.out.hidden = !gone;
      r.pos.textContent = s.place > 0 ? String(s.place) : '–';
      r.name.textContent = s.name;
      r.bot.hidden = !s.isBot;
      r.k.textContent = String(s.kills);
    });
  };
}

export function createScoreboard(root: HTMLElement) {
  const box = el('div', 'da-board', root);
  box.hidden = true;
  el('h2', '', box, S.scores.title);
  const fill = table(box);
  const show = showCell(box);
  return (visible: boolean, view: RenderView, roster: Roster): void => {
    show(visible);
    if (visible) fill(roster, view.selfId, view.phase !== 'ended');
  };
}

export function createEnd(root: HTMLElement, profile: Profile, restart: () => void, leave: () => void) {
  const box = el('div', 'da-board da-end', root);
  box.hidden = true;
  const fill = table(box);
  const side = el('div', '', box);
  const badge = el('div', 'da-badge', side);
  badge.append(icon('planet'));
  const title = textCell(el('h2', '', side));
  const mine = el('p', 'da-yours', side);
  const pay = awardBox(side, profile);
  const showMine = showCell(mine);
  const mineText = textCell(mine);
  const next = textCell(el('p', 'da-note', side));
  const row = el('div', 'da-endrow', side);
  button(row, S.out.restart, 'da-play', restart, 'Y');
  button(row, S.out.menu, 'da-btn', leave);
  const show = showCell(box);
  return (view: RenderView, roster: Roster, award: Award | null): boolean => {
    const on = view.phase === 'ended';
    show(on);
    if (on) {
      pay(award);
      const place = view.self?.place || roster.row(view.selfId)?.place || 0;
      showMine(place > 0);
      if (place > 0) mineText(S.end.place(place, view.startCount));
      title(view.winnerId === null ? S.end.draw : view.winnerId === view.selfId ? S.end.win : S.end.winner(roster.name(view.winnerId, view)));
      next(S.end.next(Math.max(0, Math.ceil(view.timeLeft))));
      fill(roster, view.selfId, false);
    }
    return on;
  };
}
