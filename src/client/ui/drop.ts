import type { RenderView } from '../contracts';
import { DROP } from '../../shared/config';
import { doorsOpen } from '../../shared/drop';
import type { PlayerView } from '../../shared/types';
import { link, type Device } from '../input/link';
import { barCell, cell, classCell, el, showCell, textCell } from './dom';
import { S } from './strings';

/** Desant: w promie odliczanie i podpowiedź skoku, w locie wysokość i paliwo. Po lądowaniu znika. */
export function createDropHud(root: HTMLElement) {
  const box = el('div', 'da-drop', root);
  box.hidden = true;
  const show = showCell(box);
  const isOpen = classCell(box, 'open');
  const inAir = classCell(root, 'is-air');

  const ride = el('div', '', box);
  const showRide = showCell(ride);
  const head = el('h2', '', ride);
  el('kbd', '', head, S.drop.key);
  const pad = el('span', 'da-padkey', head, 'A');
  const keys = [head.firstElementChild as HTMLElement, pad].map(showCell);
  const title = textCell(el('span', '', head));
  const note = textCell(el('p', '', ride));
  const route = barCell(el('i', '', el('div', 'da-dbar', ride)));

  const fall = el('div', 'da-fall', box);
  const showFall = showCell(fall);
  const alt = el('div', 'da-alt', fall);
  const metres = textCell(el('span', '', alt));
  el('small', '', alt, ' m');
  const tank = el('div', 'da-fuel', fall);
  el('span', '', tank, S.drop.fuel);
  const fuel = barCell(el('i', '', el('div', 'da-dbar', tank)));
  const low = classCell(tank, 'low');
  const help = el('p', '', fall);
  const setHelp = cell<Device>((d) => { help.textContent = S.drop.fly[d]; });

  return (view: RenderView, me: PlayerView | undefined): void => {
    const air = me?.alive ? me.air : 'ground', { ship } = view;
    inAir(air !== 'ground');
    show(air === 'fall' || (air === 'ship' && !!ship));
    if (air === 'ship' && ship) {
      const open = doorsOpen(ship);
      isOpen(open);
      for (const k of keys) k(open);
      title(open ? S.drop.jump[link.device] : S.drop.doors(Math.max(1, Math.ceil(DROP.doorsAfter - ship.t))));
      note(open ? S.drop.left(Math.ceil(ship.duration - ship.t)) : S.drop.choose);
      route(1 - ship.t / ship.duration);
    } else if (air === 'fall' && me) {
      isOpen(false);
      metres(Math.ceil(me.y));
      fuel(me.fuel);
      low(me.fuel < 0.25);
      setHelp(link.device);
    }
    showRide(air === 'ship');
    showFall(air === 'fall');
  };
}
