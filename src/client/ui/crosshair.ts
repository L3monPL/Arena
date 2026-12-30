import type { RenderView, WorldRenderer } from '../contracts';
import { WEAPONS } from '../../shared/config';
import type { WeaponId } from '../../shared/types';
import { link } from '../input/link';
import { weaponCursor } from './cursor';
import { cell, classCell, el, flasher } from './dom';

export function createCrosshair(root: HTMLElement) {
  const box = el('div', 'da-cross', root);
  const arms = Array.from({ length: 4 }, () => el('i', '', box));
  el('i', 'dot', box);
  const hit = el('div', 'da-hit', box);
  for (let i = 0; i < 4; i++) el('i', '', hit);
  const mark = flasher(hit, [{ opacity: 1, transform: 'scale(1.35)' }, { opacity: 1, transform: 'scale(1)', offset: 0.35 }, { opacity: 0, transform: 'scale(1)' }], 260);
  const markKill = flasher(hit, [{ opacity: 1, transform: 'scale(2.1)' }, { opacity: 1, transform: 'scale(1.4)', offset: 0.3 }, { opacity: 0, transform: 'scale(1.4)' }], 600);
  let killUntil = 0;

  const setGap = cell<number>((g) => {
    arms.forEach((a, i) => { a.style.transform = `rotate(${i * 90}deg) translateY(${-g}px)`; });
  });
  const reloading = classCell(box, 'reloading');
  const far = classCell(box, 'far');
  const empty = classCell(box, 'empty');
  const type = cell<WeaponId | ''>((w) => { box.dataset['w'] = w; });
  /** W powietrzu nie da się strzelać, więc zostaje zwykła strzałka. */
  const setCursor = cell<string>((v) => { document.body.style.setProperty('--da-cursor', v); });
  const show = cell<boolean>((v) => { box.style.display = v ? '' : 'none'; });
  let px = NaN;
  let py = NaN;
  let bloom = 0;

  return {
    kick(w: WeaponId): void { bloom = Math.min(16, bloom + 3 + WEAPONS[w].kick * 9); },
    hit(kill: boolean): void {
      const now = performance.now();
      // Trafienia tego samego strzału nie mogą zgasić znacznika zabójstwa
      if (!kill && now < killUntil) return;
      if (kill) killUntil = now + 350;
      hit.classList.toggle('kill', kill);
      (kill ? markKill : mark)();
    },
    update(view: RenderView, dt: number, project: WorldRenderer['worldToScreen'], hidden: boolean): void {
      const me = view.players.find((p) => p.id === view.selfId);
      const slot = view.self?.slots[view.self.activeSlot];
      const air = !!me?.alive && me.air !== 'ground';
      const on = !hidden && !air && !!me?.alive && !!slot && link.device !== 'touch';
      show(on);
      if (air) setCursor('default');
      if (!on || !me || !slot) return;
      const { x, y } = link.pointer;
      if (x !== px || y !== py) {
        px = x;
        py = y;
        box.style.transform = `translate3d(${x}px,${y}px,0)`;
      }
      const def = WEAPONS[slot.weapon];
      const s = project(me.x, 1.1, me.z);
      const reach = def.range + def.muzzle;
      const e = project(me.x + Math.cos(me.aim) * reach, 1.1, me.z + Math.sin(me.aim) * reach);
      const d = Math.hypot(x - s.x, y - s.y);
      bloom = Math.max(0, bloom - dt * (18 + bloom * 6));
      // Odstęp odpowiada prawdziwemu rozrzutowi w miejscu kursora
      setGap(Math.round(Math.min(70, 5 + d * Math.tan(def.spread) + bloom) * 2) / 2);
      far(d > Math.hypot(e.x - s.x, e.y - s.y) * 1.03);
      type(slot.weapon);
      setCursor(weaponCursor(slot.weapon, slot.mag === 0));
      empty(slot.mag === 0);
      reloading((view.self?.reloadProgress ?? 0) > 0);
    },
  };
}
