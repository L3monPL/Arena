import { link, setDevice } from './link';
import type { Edges, StickState } from './state';

const DEAD = 0.18;
/** Układ „standard” z Gamepad API. */
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, R3: 11, UP: 12, LEFT: 14, RIGHT: 15 };

function stick(x: number, y: number): { x: number; z: number; len: number } {
  const len = Math.hypot(x, y);
  if (len < DEAD) return { x: 0, z: 0, len: 0 };
  const k = Math.min(1, (len - DEAD) / (1 - DEAD - 0.05));
  return { x: (x / len) * k, z: (y / len) * k, len: k };
}

export function createGamepad(edges: Edges) {
  const out: StickState = { mx: 0, mz: 0, aim: null, fire: false, heal: false, jet: false };
  let prev: boolean[] = [];
  let connected = false;
  addEventListener('gamepadconnected', () => { connected = true; });

  return {
    poll(enabled: boolean): StickState {
      out.mx = out.mz = 0;
      out.aim = null;
      out.fire = out.heal = out.jet = false;
      // Poza secure context (Electron, app://) API może nie istnieć
      if (!connected || typeof navigator.getGamepads !== 'function') return out;
      const pad = navigator.getGamepads().find((p) => p?.connected && p.mapping === 'standard');
      if (!pad) { prev = []; return out; }
      const now = pad.buttons.map((b) => b.pressed || b.value > 0.4);
      const hit = (i: number): boolean => !!now[i] && !prev[i];
      const l = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
      const r = stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
      if (l.len > 0 || r.len > 0 || now.some(Boolean)) setDevice('pad');
      if (hit(B.START)) link.onPause?.();
      if (!!now[B.BACK] !== !!prev[B.BACK]) link.onScores?.(!!now[B.BACK]);
      if (hit(B.UP)) link.onMap?.();
      if (enabled) {
        out.mx = l.x;
        out.mz = l.z;
        if (r.len > 0) out.aim = { x: r.x, z: r.z };
        out.fire = !!now[B.RT];
        out.heal = !!now[B.LB];
        out.jet = !!now[B.A] || !!now[B.LT];
        if (hit(B.RT)) edges.fire = true;
        if (hit(B.A) || hit(B.LT)) edges.dash = true;
        if (hit(B.B)) edges.interact = true;
        if (hit(B.X)) edges.reload = true;
        if (hit(B.Y)) edges.swap = 1;
        if (hit(B.LEFT)) edges.swap = -1;
        if (hit(B.RIGHT)) edges.swap = 1;
        if (hit(B.RB)) edges.wave = true;
        if (hit(B.R3)) edges.bubble = true;
      } else {
        if (hit(B.LB) || hit(B.LEFT)) link.onSpectate?.('prev');
        if (hit(B.RB) || hit(B.RIGHT)) link.onSpectate?.('next');
        if (hit(B.A)) link.onSpectate?.('watch');
        if (hit(B.Y)) link.onSpectate?.('restart');
      }
      prev = now;
      return out;
    },
  };
}
