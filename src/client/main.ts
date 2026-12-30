import { WEAPONS } from '../shared/config';
import { PLANET } from '../shared/mapPlanet';
import type { InputCmd } from '../shared/types';
import { createAudio } from './audio';
import type { Session, StartOptions } from './contracts';
import { createEntityLayer } from './entities';
import { createInput } from './input';
import { link } from './input/link';
import { createOfflineSession, createOnlineSession } from './net';
import { createWorldRenderer } from './render';
import { createUI } from './ui';
import { registerServiceWorker } from './ui/pwa';

registerServiceWorker();

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const uiRoot = document.querySelector<HTMLElement>('#ui')!;

const ui = createUI(uiRoot, PLANET);
const input = createInput(canvas, uiRoot);
const audio = createAudio();
const world = createWorldRenderer(canvas, PLANET, ui.settings.quality);
const entities = createEntityLayer(world.scene, PLANET, ui.settings.quality);
let session: Session | null = null;
let starting = false;
let lastStart: StartOptions | null = null;

function stop(message?: string): void {
  const s = session;
  session = null;
  if (s) { s.onClose = null; s.close(); }
  entities.clear();
  input.setEnabled(false);
  ui.showMenu(message);
}

async function start(o: StartOptions): Promise<void> {
  if (starting || session) return;
  starting = true;
  lastStart = o;
  audio.unlock();
  try {
    const s = o.mode === 'online' ? await createOnlineSession(o.serverUrl, o.name, o) : createOfflineSession(o.name, o.bots, o, o.level);
    s.onClose = (reason) => stop(reason);
    session = s;
    ui.showGame();
  } catch (e) {
    stop(e instanceof Error ? e.message : 'Nie udało się rozpocząć gry');
  } finally {
    starting = false;
  }
}

ui.onStart = (o) => void start(o);
ui.onLeave = () => stop();
ui.onRestart = () => { const o = lastStart; stop(); if (o) void start(o); };
ui.onSettings = (s) => {
  world.setQuality(s.quality);
  entities.setQuality(s.quality);
  audio.setVolume(s.volume);
};
audio.setVolume(ui.settings.volume);

let last = performance.now();
let menuTime = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  // Pierwsza klatka bywa oznaczona czasem sprzed startu pętli
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  const s = session;
  if (s) {
    input.setEnabled(!ui.blocksInput);
    const sample = (): InputCmd => {
      const v = s.view();
      const me = v?.players.find((p) => p.id === v.selfId);
      return input.sample(me ?? { x: 0, z: 0 }, world.screenToGround);
    };
    s.update(dt, sample);
    const view = s.view();
    if (view && session === s) {
      const me = view.players.find((p) => p.id === view.selfId);
      const watched = ui.watchId === null ? undefined : view.players.find((p) => p.id === ui.watchId);
      const focus = watched ?? me;
      view.focusId = focus?.id ?? view.selfId;
      if (focus) world.setFocus(focus.x, focus.z, focus.y);
      if (me) {
        // Sesja próbkuje celowanie 30 razy na sekundę; własną postać obracamy co klatkę, żeby nie szarpała
        if (me.alive && link.device === 'mouse' && !ui.blocksInput) {
          const m = world.screenToGround(input.pointer.x, input.pointer.y, 1.1);
          if (Math.hypot(m.x - me.x, m.z - me.z) > 0.15) me.aim = Math.atan2(m.z - me.z, m.x - me.x);
        }
      }
      for (const ev of s.drainEvents()) {
        entities.handleEvent(ev, view);
        ui.handleEvent(ev, view);
        audio.handleEvent(ev, view);
        if (ev.t === 'wave' && ev.by === view.focusId) world.shake(0.5);
        if (ev.t === 'shot' && ev.by === view.focusId) world.shake(WEAPONS[ev.weapon].kick);
      }
      entities.update(view, dt);
      ui.update(view, dt, s.pingMs, world.worldToScreen);
    }
    audio.update(view, dt);
  } else {
    // Powolny przelot nad planetą w tle menu
    menuTime += dt;
    world.setFocus(Math.cos(menuTime * 0.06) * 14, Math.sin(menuTime * 0.06) * 8);
    audio.update(null, dt);
  }
  world.render(dt);
}

/** Krótki mecz pokazowy przed menu: kompiluje shadery i rozgrzewa symulację, zanim gracz zacznie grać. */
function warmUp(): void {
  const demo = createOfflineSession('', 11);
  for (let i = 0; i < 90; i++) demo.update(1 / 30, () => input.sample({ x: 0, z: 0 }, world.screenToGround));
  const view = demo.view(), me = view?.players.find((p) => p.id === view.selfId);
  if (view && me) {
    world.setFocus(me.x, me.z);
    entities.warm(view, () => world.render(0));
  }
  demo.close();
}
warmUp();

ui.showMenu();
requestAnimationFrame(frame);

// Uchwyt do pomiarów z konsoli, tylko na serwerze deweloperskim
if (import.meta.env.DEV) Object.assign(window, { arena: { world, entities, ui, audio } });
