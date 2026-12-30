import type { RenderView, WorldRenderer } from '../contracts';
import { PLAYER } from '../../shared/config';
import type { PlayerView, ZoneView } from '../../shared/types';
import { cell, classCell, el, place, showCell, textCell } from './dom';
import { icon } from './icons';
import { S } from './strings';

/** Zapas ponad czas biegu, z jakim ostrzegamy przed ruszeniem burzy. */
const HEAD_START = 6;

const clock = (sec: number): string => {
  // Zero widać tylko przez ułamek sekundy między etapami, więc go nie pokazujemy
  const t = Math.max(1, Math.ceil(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const isLast = (z: ZoneView): boolean => z.stage >= z.stages - 1;

function stormText(z: ZoneView): string {
  if (isLast(z) && z.timeLeft <= 0) return S.royale.stormAll;
  return z.shrinking ? S.royale.stormMoves(clock(z.timeLeft)) : S.royale.stormWaits(clock(z.timeLeft));
}

/** Tabliczka u góry i ostrzeżenie przed burzą ze strzałką do koła. */
export function createRoyaleHud(root: HTMLElement) {
  const top = el('div', 'da-top', root);
  const counts = el('div', 'da-counts', top);
  const count = (label: string) => {
    const s = el('span', '', counts, `${label} `);
    return el('b', '', s);
  };
  const alive = textCell(count(S.royale.alive));
  const kills = textCell(count(S.royale.kills));
  const storm = el('div', 'da-stormline', top);
  storm.append(icon('storm'));
  const showStorm = showCell(storm);
  const stormLine = textCell(el('span', '', storm));
  const moving = classCell(top, 'moving');

  const warn = el('div', 'da-warn', root);
  warn.hidden = true;
  warn.setAttribute('role', 'status');
  const showWarn = showCell(warn);
  const warnText = textCell(el('span', '', warn));
  const warnDist = textCell(el('b', '', warn));
  const danger = classCell(warn, 'danger');
  const pivot = el('div', 'da-way', root);
  pivot.hidden = true;
  const showWay = showCell(pivot);
  const wayDanger = classCell(pivot, 'danger');
  const at = place(pivot);
  const needle = el('div', '', pivot);
  el('i', '', needle);
  const turn = cell<number>((deg) => { needle.style.transform = `rotate(${deg}deg)`; });

  const guide = (view: RenderView, me: PlayerView | undefined, project: WorldRenderer['worldToScreen']): boolean => {
    const z = view.zone;
    if (!z || !me?.alive || me.air !== 'ground' || view.phase !== 'playing') return false;
    const out = Math.hypot(me.x - z.x, me.z - z.z) - z.r;
    const next = Math.hypot(me.x - z.nextX, me.z - z.nextZ) - z.nextR;
    const inStorm = out > 0;
    if (inStorm && z.r <= 0) {
      // Nie ma już dokąd uciekać: zostaje samo ostrzeżenie
      warnText(S.royale.stormAll);
      warnDist('');
      danger(true);
      showWay(false);
      return true;
    }
    // Ostatnie koło znika, więc każdy jest poza nim; ostrzeganie do końca meczu tylko by przeszkadzało
    const hurry = z.nextR > 0 && next > 0 && (z.shrinking || z.timeLeft < next / PLAYER.speed + HEAD_START);
    if (!inStorm && !hurry) return false;
    const [cx, cz, dist] = inStorm ? [z.x, z.z, out] : [z.nextX, z.nextZ, next];
    warnText(inStorm ? S.royale.inStorm : S.royale.nextCircle);
    warnDist(S.royale.metres(Math.max(1, Math.ceil(dist))));
    danger(inStorm);
    wayDanger(inStorm);
    // Kamera patrzy pod kątem, więc kierunek liczymy na ekranie, a nie w świecie
    const l = Math.hypot(cx - me.x, cz - me.z) || 1;
    const a = project(me.x, 0, me.z);
    const b = project(me.x + (cx - me.x) / l, 0, me.z + (cz - me.z) / l);
    at(a.x, a.y);
    turn(Math.round(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI));
    showWay(true);
    return true;
  };

  return {
    update(view: RenderView, me: PlayerView | undefined, myKills: number, project: WorldRenderer['worldToScreen']): void {
      alive(`${view.aliveCount}/${view.startCount}`);
      kills(myKills);
      const z = view.phase === 'playing' ? view.zone : null;
      showStorm(!!z);
      if (z) stormLine(view.ship ? S.royale.stormLater : stormText(z));
      moving(!!z && z.shrinking);
      const warned = guide(view, me, project);
      showWarn(warned);
      if (!warned) showWay(false);
    },
  };
}
