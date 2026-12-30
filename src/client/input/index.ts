import type { CreateInput } from '../contracts';
import type { InputCmd, SlotIndex } from '../../shared/types';
import { createGamepad } from './gamepad';
import { createKeyboardMouse } from './keyboard';
import { link } from './link';
import { clearEdges, createEdges, type StickState } from './state';
import { createTouch } from './touch';

/** Wysokość lufy: celujemy w punkt na tej wysokości, żeby tor kuli przechodził przez celownik. */
const MUZZLE_Y = 1.1;
const STICK_REACH = 14;
const DEFAULT_REACH = 7;

export const createInput: CreateInput = (canvas, root) => {
  const abort = new AbortController();
  const edges = createEdges();
  let on = false;
  let aim = 0;
  const kb = createKeyboardMouse(canvas, edges, () => on, abort.signal);
  const touch = createTouch(root, edges, abort.signal);
  const pad = createGamepad(edges);
  const move = { mx: 0, mz: 0 };
  let pulse = 0;

  /** Gałki dają kierunek wprost; wskaźnik ustawiamy przed postacią, by kamera wychylała się jak przy myszy. */
  const stickAim = (s: StickState): number => {
    let dist = DEFAULT_REACH;
    let reach = 0;
    if (s.aim) {
      aim = Math.atan2(s.aim.z, s.aim.x);
      reach = Math.min(1, Math.hypot(s.aim.x, s.aim.z));
      dist = Math.max(3, reach * STICK_REACH);
    } else if (Math.hypot(s.mx, s.mz) > 0.2) {
      aim = Math.atan2(s.mz, s.mx);
      reach = 0.35;
    }
    const r = Math.min(innerWidth, innerHeight) * 0.36 * reach;
    link.pointer.x = innerWidth / 2 + Math.cos(aim) * r;
    link.pointer.y = innerHeight / 2 + Math.sin(aim) * r;
    return dist;
  };

  return {
    pointer: link.pointer,
    sample(self, toGround): InputCmd {
      const ps = pad.poll(on);
      const ts = touch.poll();
      const cmd: InputCmd = {
        seq: 0, mx: 0, mz: 0, aim, aimDist: DEFAULT_REACH, fire: false, heal: false,
        reload: false, interact: false, dash: false, bubble: false, wave: false, jet: false, slot: -1,
      };
      if (!on) { clearEdges(edges); return cmd; }

      kb.move(move);
      const stick = link.device === 'touch' ? ts : ps;
      if (link.device === 'mouse') {
        const g = toGround(link.pointer.x, link.pointer.y, MUZZLE_Y);
        const dx = g.x - self.x;
        const dz = g.z - self.z;
        // Kursor na postaci nie wyznacza kierunku: zostaje poprzedni kąt
        if (Math.hypot(dx, dz) > 0.15) aim = Math.atan2(dz, dx);
        cmd.aimDist = Math.hypot(dx, dz);
      } else {
        move.mx = stick.mx;
        move.mz = stick.mz;
        cmd.aimDist = stickAim(stick);
      }
      cmd.mx = move.mx;
      cmd.mz = move.mz;
      cmd.aim = aim;
      // Symulacja wymaga osobnego naciśnięcia na strzał; wychylonej gałki nie da się „klikać”, więc pulsuje
      pulse = ts.fire ? pulse + 1 : 0;
      const stickFire = stick.fire && (link.device !== 'touch' || link.autoWeapon || pulse % 5 === 1);
      cmd.fire = kb.fire || stickFire || edges.fire;
      cmd.heal = kb.heal || stick.heal;
      cmd.reload = edges.reload;
      cmd.interact = edges.interact;
      // Naciśnięcie tuż nad ziemią to jeszcze ciąg, a nie unik po lądowaniu
      cmd.dash = edges.dash && link.air !== 'fall';
      cmd.jet = kb.jet || stick.jet;
      cmd.bubble = edges.bubble;
      cmd.wave = edges.wave;
      cmd.slot = edges.slot !== -1 ? edges.slot : edges.swap ? ((link.activeSlot + edges.swap + link.guns) % link.guns) as SlotIndex : -1;
      clearEdges(edges);
      return cmd;
    },
    setEnabled(v): void {
      // main.ts woła to co klatkę
      if (v === on) return;
      on = v;
      clearEdges(edges);
      kb.release();
      touch.show(v);
    },
    dispose(): void { abort.abort(); touch.dispose(); },
  };
};
