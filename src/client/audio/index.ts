import type { AudioLayer, CreateAudio, RenderView } from '../contracts';
import { DROP } from '../../shared/config';
import { doorsOpen, shipAt } from '../../shared/drop';
import type { AirState, PlayerView } from '../../shared/types';
import { Thrust } from '../entities/thrust';
import { CENTER, createEngine, type Engine, type Spot, type Voice } from './engine';
import { createMusic, createWind } from './music';
import { createHum, createJet, createRush, createShipHum, createStorm, type Drone } from './drones';
import * as sfx from './sfx';

const HEAR = 44;
const STEP_LEN = 1.7;

export const createAudio: CreateAudio = (): AudioLayer => {
  let engine: Engine | null = null;
  let music: ReturnType<typeof createMusic> | null = null;
  let storm: Drone | null = null;
  let hum: Drone | null = null;
  let engines: Drone | null = null;
  let rush: Drone | null = null;
  let jet: Drone | null = null;
  /** Czy drzwi promu były otwarte w poprzedniej klatce; null = nie było promu. */
  let doorsWere: boolean | null = null;
  /** Sekundy do następnego trzasku burzy. */
  let crackT = 0;
  let volume = 0.7;
  /** Dystans od ostatniego kroku i poprzedni stan każdego gracza. */
  const walk = new Map<string, { x: number; z: number; y: number; d: number; healing: boolean; air: AirState; thrust: Thrust }>();

  const unlock = (): void => {
    if (!engine) {
      if (typeof AudioContext === 'undefined') return;
      try { engine = createEngine(); } catch { return; }
      engine.setVolume(volume);
      music = createMusic(engine);
      createWind(engine);
      storm = createStorm(engine);
      hum = createHum(engine);
      engines = createShipHum(engine);
      rush = createRush(engine);
      jet = createJet(engine);
    }
    if (engine.ctx.state !== 'running' && !document.hidden) void engine.ctx.resume().catch(() => undefined);
  };
  // Muzyka ma grać już w menu, a iOS potrafi uśpić kontekst w trakcie gry, więc nasłuch zostaje na stałe
  for (const t of ['pointerdown', 'pointerup', 'keydown'] as const) addEventListener(t, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!engine) return;
    void (document.hidden ? engine.ctx.suspend() : engine.ctx.resume()).catch(() => undefined);
  });

  /** Uszy są tam, gdzie kamera: po odpadnięciu słychać otoczenie oglądanego. */
  const ears = (v: RenderView): PlayerView | undefined => v.players.find((p) => p.id === v.focusId);
  /** 0 = daleko od burzy, 1 = w środku. */
  const inStorm = (v: RenderView): number => {
    const z = v.zone, me = ears(v);
    if (!z || !me) return 0;
    const k = Math.max(0, Math.min(1, (Math.hypot(me.x - z.x, me.z - z.z) - z.r + 11) / 13));
    return k * k;
  };
  const spot = (v: RenderView, x: number, z: number, gain = 1, y = 0): Spot => {
    const me = ears(v);
    if (!me) return { gain: gain * 0.4, pan: 0, far: 0.3 };
    const dx = x - me.x;
    const d = Math.hypot(dx, y - me.y, z - me.z);
    if (d > HEAR) return { gain: 0, pan: 0, far: 1 };
    const far = d / HEAR;
    return { gain: (gain * (1 - far)) / (1 + (d / 11) ** 2), pan: Math.max(-0.85, Math.min(0.85, dx / 20)), far };
  };
  const at = (v: RenderView, id: string, gain = 1): Spot => {
    if (id === v.focusId) return { ...CENTER, gain };
    const p = v.players.find((q) => q.id === id);
    return p ? spot(v, p.x, p.z, gain, p.y) : { gain: 0, pan: 0, far: 1 };
  };

  const cue = (e: Engine, s: Spot, dur: number, fn: (v: Voice) => void, important: boolean): void => {
    const v = e.voice(s, dur, important);
    if (v) fn(v);
  };
  /** Silniki promu, sygnał drzwi i pęd powietrza. */
  const flight = (e: Engine, v: RenderView): void => {
    const s = v.ship, me = ears(v), aboard = me?.air === 'ship';
    let hull: Spot = { gain: 0, pan: 0, far: 1 };
    if (s) { const p = shipAt(s); hull = aboard ? CENTER : spot(v, p.x, p.z, 0.9, DROP.shipY); }
    engines?.set(hull.gain, hull.pan);
    const open = s ? doorsOpen(s) : null;
    if (open && doorsWere === false && aboard) cue(e, { ...CENTER, gain: 0.7 }, sfx.DOORS_LEN, sfx.doors, true);
    doorsWere = open;
    const k = me?.alive && me.air === 'fall' ? Math.min(1, Math.hypot(me.vx, me.vy, me.vz) / 17) : 0;
    rush?.set(k);
  };

  return {
    unlock,
    setVolume(v): void { volume = v; engine?.setVolume(v); },
    handleEvent(ev, view): void {
      const e = engine;
      // W oczekiwaniu mapę zasłania ekran ładowania, więc jej odgłosy też milkną
      if (!e || (view.phase === 'waiting' && ev.t !== 'matchStart')) return;
      const mine = view.selfId, near = view.focusId;
      const play = (s: Spot, dur: number, fn: (v: NonNullable<ReturnType<Engine['voice']>>) => void, important = false): void => {
        const v = e.voice(s, dur, important);
        if (v) fn(v);
      };
      switch (ev.t) {
        case 'shot': {
          const own = ev.by === near;
          play(own ? { ...CENTER, gain: 0.62 } : spot(view, ev.x, ev.z, 0.7), sfx.SHOT_LEN[ev.weapon], (v) => sfx.shot(v, ev.weapon), own);
          break;
        }
        case 'swing': play(ev.by === near ? { ...CENTER, gain: 0.6 } : spot(view, ev.x, ev.z, 0.7), 0.3, sfx.swing, ev.by === near); break;
        case 'bubble': play(ev.by === near ? { ...CENTER, gain: 0.7 } : spot(view, ev.x, ev.z, 0.6), 0.5, sfx.bubble, ev.by === near); break;
        case 'wave': play(ev.by === near ? { ...CENTER, gain: 0.8 } : spot(view, ev.x, ev.z, 0.8), 0.7, sfx.wave, ev.by === near); break;
        case 'reflect': case 'deflect': play(ev.by === near ? { ...CENTER, gain: 0.75 } : spot(view, ev.x, ev.z, 0.8), 0.6, sfx.deflect, ev.by === near); break;
        case 'impact': if (ev.surface !== 'flesh') play(spot(view, ev.x, ev.z, 0.4), 0.15, (v) => sfx.impact(v, ev.surface)); break;
        case 'hit':
          if (ev.target === mine) play({ ...CENTER, gain: 0.7 }, 0.2, sfx.hurt, true);
          else if (ev.by === mine) play({ ...CENTER, gain: 0.5 }, 0.1, (v) => sfx.hitTick(v, ev.armor), true);
          else play(spot(view, ev.x, ev.z, 0.4), 0.1, sfx.flesh);
          break;
        case 'kill':
          if (ev.target === mine) play({ ...CENTER, gain: 0.8 }, 1.1, sfx.death, true);
          else if (ev.by === mine) play({ ...CENTER, gain: 0.6 }, 0.8, sfx.killBell, true);
          break;
        case 'stormHit': if (ev.target === mine) play({ ...CENTER, gain: 0.6 }, 0.35, sfx.stormHurt, true); break;
        case 'zone': play({ ...CENTER, gain: 0.55 }, ev.shrinking ? sfx.ZONE_MOVE_LEN : sfx.ZONE_WAIT_LEN, ev.shrinking ? sfx.zoneMove : sfx.zoneWait, true); break;
        case 'crateBreak': play(spot(view, ev.x, ev.z, 0.6), 0.3, sfx.crate); break;
        case 'pickup': play(ev.by === near ? { ...CENTER, gain: 0.9 } : spot(view, ev.x, ev.z, 0.3), 0.5, (v) => sfx.pickup(v, ev.kind)); break;
        case 'reload': play(at(view, ev.by, ev.by === near ? 0.9 : 0.45), 1, (v) => sfx.reload(v, ev.weapon)); break;
        case 'dryFire': if (ev.by === near) play({ ...CENTER, gain: 1 }, 0.1, sfx.dry); break;
        case 'heal': play(at(view, ev.by, 0.5), 0.6, sfx.healed); break;
        case 'dash': play(ev.by === near ? { ...CENTER, gain: 0.9 } : spot(view, ev.x, ev.z, 0.45), 0.35, sfx.dash); break;
        case 'spawn': if (ev.id === mine && view.players.find((p) => p.id === mine)?.air !== 'ship') play({ ...CENTER, gain: 0.5 }, 0.6, sfx.spawn); break;
        case 'matchStart': music?.strum(false); break;
        case 'matchEnd': music?.strum(true); break;
        default: break;
      }
    },
    update(state, dt): void {
      if (!engine || engine.ctx.state !== 'running') return;
      music?.update(state !== null);
      const view = state?.phase === 'waiting' ? null : state;
      const k = view ? inStorm(view) : 0;
      storm?.set(k);
      if (!view) { for (const d of [hum, engines, rush, jet]) d?.set(0); doorsWere = null; walk.clear(); return; }
      crackT -= dt;
      if (k > 0.15 && crackT <= 0) {
        crackT = 0.25 + Math.random() * 1.6;
        const v = engine.voice({ gain: 0.45 * k, pan: Math.random() * 1.6 - 0.8, far: 0.5 * (1 - k) }, 0.65);
        if (v) sfx.crackle(v);
      }
      // Brzęczy najgłośniejsze ostrze w pobliżu; kilka naraz zlałoby się w hałas
      let blade: Spot = { gain: 0, pan: 0, far: 1 };
      for (const p of view.players) {
        if (!p.alive || p.weapon !== 'saber') continue;
        const s = p.id === view.focusId ? { ...CENTER, gain: 0.45 } : at(view, p.id);
        if (s.gain > blade.gain) blade = s;
      }
      hum?.set(blade.gain < 0.05 ? 0 : blade.gain, blade.pan);
      flight(engine, view);
      let burn: Spot = { gain: 0, pan: 0, far: 1 };
      for (const p of view.players) {
        let w = walk.get(p.id);
        if (!w) { w = { x: p.x, z: p.z, y: p.y, d: 0, healing: p.healing, air: p.air, thrust: new Thrust() }; walk.set(p.id, w); }
        const own = p.id === view.focusId;
        // Jak w warstwie postaci: za stanem gracza, bo własny skok i lądowanie wyprzedzają zdarzenia z serwera
        if (p.alive && w.air === 'ship' && p.air === 'fall') cue(engine, at(view, p.id, own ? 1 : 0.4), sfx.JUMP_LEN, sfx.jump, own);
        if (p.alive && w.air === 'fall' && p.air === 'ground' && w.y < 2) cue(engine, at(view, p.id, own ? 0.8 : 0.4), sfx.LAND_LEN, sfx.land, own);
        w.air = p.air;
        w.y = p.y;
        const thrust = p.alive ? w.thrust.update(p, dt) : 0;
        if (thrust > 0.03) { const s = at(view, p.id, thrust * (own ? 0.8 : 0.5)); if (s.gain > burn.gain) burn = s; }
        const d = Math.hypot(p.x - w.x, p.z - w.z);
        w.x = p.x;
        w.z = p.z;
        if (p.healing && !w.healing) { const v = engine.voice(at(view, p.id, 0.5), 0.9); if (v) sfx.bandage(v); }
        w.healing = p.healing;
        // Przeskok w inne miejsce nie jest krokiem
        if (!p.alive || p.air !== 'ground' || p.dashT > 0 || d > 2) { w.d = 0; continue; }
        w.d += d;
        if (w.d < STEP_LEN) continue;
        w.d = 0;
        const s = at(view, p.id, p.id === view.focusId ? 0.16 : 0.3);
        if (s.far > 0.4) continue;
        const v = engine.voice(s, 0.08);
        if (v) sfx.step(v);
      }
      jet?.set(burn.gain < 0.02 ? 0 : burn.gain, burn.pan);
    },
  };
};
