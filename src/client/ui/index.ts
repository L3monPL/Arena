import './base.css';
import './menu.css';
import './hud.css';
import './overlays.css';
import './drop.css';
import './loading.css';
import type { CreateUI, GameUI } from '../contracts';
import { WEAPONS } from '../../shared/config';
import { doorsOpen } from '../../shared/drop';
import { PLACES } from '../../shared/mapPlanet';
import { link } from '../input/link';
import { RATES } from '../progress';
import { createEnd, createScoreboard } from './boards';
import { createCrosshair } from './crosshair';
import { el } from './dom';
import { createDropHud } from './drop';
import { createFeed, createHurtArcs, createToast } from './feed';
import { createHud } from './hud';
import { createLoading } from './loading';
import { createMenu } from './menu';
import { createMinimap } from './minimap';
import { Roster } from './names';
import { createPause } from './pause';
import { createNumbers, createPlates } from './plates';
import { savedLook } from './picker';
import { createProfile, createRewards } from './profile';
import { createRoyaleHud } from './royale';
import { loadSettings } from './settings';
import { createSpectate } from './spectate';
import { S } from './strings';

export const createUI: CreateUI = (root, map) => {
  const settings = loadSettings();
  root.classList.add('da');
  const hudRoot = el('div', 'da-hud', root);
  hudRoot.hidden = true;
  const leave = (): void => ui.onLeave?.();
  const restart = (): void => {
    ui.onRestart?.();
    // Do połączenia z serwerem widać menu
    if (!inGame) menu.connecting();
  };
  const roster = new Roster();
  const profile = createProfile(savedLook());
  const rewards = createRewards(profile);
  /** Kolejność tworzenia to zarazem kolejność warstw na ekranie. */
  const h = {
    plates: createPlates(hudRoot),
    numbers: createNumbers(hudRoot),
    hud: createHud(hudRoot),
    royale: createRoyaleHud(hudRoot),
    minimap: createMinimap(hudRoot, map, PLACES),
    drop: createDropHud(hudRoot),
    feed: createFeed(hudRoot),
    arcs: createHurtArcs(hudRoot),
    cross: createCrosshair(hudRoot),
    toast: createToast(hudRoot),
    zoneToast: createToast(hudRoot, 'zone'),
    scores: createScoreboard(hudRoot),
    spectate: createSpectate(hudRoot, roster, profile, { restart, leave }),
    end: createEnd(hudRoot, profile, restart, leave),
    loading: createLoading(hudRoot, leave),
  };
  el('div', 'da-rotate', hudRoot, S.rotate);

  /** Skąd ostatnio strzelał gracz; potrzebne, gdy strzelec siedzi w krzakach. */
  const shotFrom = new Map<string, { x: number; z: number }>();
  let inGame = false;
  let online = false;
  /** Mnożnik punktów profilu i jego nazwa do rozliczenia. */
  let rate: readonly [number, string] = [1, ''];
  let tab = false;

  const changed = (): void => ui.onSettings?.(settings);
  const menu = createMenu(root, settings, profile, changed, (o) => {
    online = o.mode === 'online';
    rate = online ? [RATES.online, S.menu.online] : [RATES[o.level], S.menu.levels[o.level]];
    ui.onStart?.(o);
  });
  const pause = createPause(root, settings, changed, leave, restart);

  const cursor = (): void => { document.body.classList.toggle('da-playing', inGame && !pause.open && !h.spectate.blocks && !h.loading.open); };
  const togglePause = (): void => { if (inGame) { pause.toggle(); tab = false; } };
  link.onPause = togglePause;
  link.onScores = (v) => { tab = v; };
  link.onSpectate = (a) => { if (inGame && !pause.open) h.spectate.act(a); };
  link.onMap = () => { if (inGame && !pause.open && !h.loading.open) h.minimap.toggle(); };
  link.onDevice = (d) => { root.dataset['device'] = d; };
  root.dataset['device'] = link.device;

  addEventListener('keydown', (e) => {
    if (!inGame) return;
    if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); togglePause(); }
    else if (e.code === 'Tab' && !pause.open && !e.altKey) { e.preventDefault(); tab = true; }
    else if (e.code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) link.onMap?.();
    else if (h.spectate.out && !pause.open && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') h.spectate.act('prev');
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') h.spectate.act('next');
    }
  });
  addEventListener('mousedown', (e) => {
    // Tylko kliknięcia w obraz gry; dotyk ma przyciski na pasku
    if (!inGame || !h.spectate.out || pause.open || link.device === 'touch' || !(e.target instanceof HTMLCanvasElement)) return;
    if (e.button === 0) h.spectate.act('prev');
    else if (e.button === 2) h.spectate.act('next');
  });
  addEventListener('keyup', (e) => { if (e.code === 'Tab') tab = false; });
  addEventListener('blur', () => { tab = false; });

  const reset = (): void => {
    roster.clear();
    rewards.reset();
    shotFrom.clear();
    h.feed.clear();
    h.numbers.clear();
    h.plates.clear();
    h.hud.reset();
    h.spectate.reset();
    h.minimap.reset();
    pause.close();
    tab = false;
  };

  const ui: GameUI = {
    onStart: null,
    onLeave: null,
    onRestart: null,
    get watchId() { return h.spectate.watchId; },
    onSettings: null,
    settings,
    get blocksInput() { return !inGame || pause.open || h.spectate.blocks || h.loading.open; },
    showMenu(message) {
      inGame = false;
      reset();
      hudRoot.hidden = true;
      h.loading.show(false);
      menu.show(message);
      cursor();
    },
    showGame() {
      inGame = true;
      reset();
      // Fokus na przycisku „Graj” łapałby Spację zamiast uniku
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      menu.hide();
      // Online pierwszy stan gry przychodzi po chwili; do tego czasu też nie widać pustej mapy
      h.loading.show(true);
      hudRoot.hidden = false;
      cursor();
    },
    update(view, dt, pingMs, project) {
      if (!inGame) return;
      roster.seed(view);
      const me = view.players.find((p) => p.id === view.selfId);
      const kills = me?.kills ?? roster.row(view.selfId)?.kills ?? 0;
      const award = rewards.update(view, kills, ...rate);
      h.spectate.update(view, dt, tab, award);
      h.loading.update(view, dt, roster);
      cursor();
      pause.canRestart(h.spectate.out);
      const self = view.self;
      if (self) {
        link.activeSlot = self.activeSlot;
        link.guns = self.slots.filter(Boolean).length;
        link.bubbleReady = self.bubbleCd <= 0;
        link.waveReady = self.waveCd <= 0;
        const held = self.slots[self.activeSlot];
        link.autoWeapon = !!held && WEAPONS[held.weapon].auto;
        link.canInteract = self.nearbyLoot !== null;
        link.medkits = self.medkits;
      }
      link.air = me?.alive ? me.air : 'ground';
      link.doorsOpen = !!view.ship && doorsOpen(view.ship);
      link.fuel = me?.fuel ?? 0;
      link.dashReady = !me || me.dashCd <= 0;
      h.hud.update(view, dt, pingMs, online, h.spectate.out);
      h.royale.update(view, me, kills, project);
      h.drop(view, me);
      h.plates.update(view, project);
      h.numbers.update(dt, project);
      if (me) { const at = project(me.x, me.y + 1.1, me.z); h.arcs.at(at.x, at.y); }
      h.cross.update(view, dt, project, h.spectate.blocks);
      h.minimap.update(view, dt);
      h.feed.update(dt);
      const ended = h.end(view, roster, award);
      h.scores(tab && !ended, view, roster);
    },
    handleEvent(ev, view) {
      switch (ev.t) {
        case 'scores': roster.set(ev.rows); break;
        case 'shot':
          shotFrom.set(ev.by, { x: ev.x, z: ev.z });
          if (ev.by === view.selfId) h.cross.kick(ev.weapon);
          break;
        case 'swing': shotFrom.set(ev.by, { x: ev.x, z: ev.z }); break;
        case 'hit': {
          if (ev.target === view.selfId) {
            const me = view.players.find((p) => p.id === view.selfId);
            const from = view.players.find((p) => p.id === ev.by) ?? shotFrom.get(ev.by);
            if (me && from && ev.by !== view.selfId) h.arcs.add(Math.atan2(from.z - me.z, from.x - me.x));
            h.hud.hurt();
          } else if (ev.by === (view.focusId ?? view.selfId)) {
            // Widz widzi liczby obrażeń oglądanego gracza
            h.numbers.add(ev.target, ev.damage, ev.x, ev.z, ev.armor);
            if (ev.by === view.selfId) h.cross.hit(false);
          }
          break;
        }
        case 'stormHit':
          // Bez łuku: burza nie ma kierunku
          if (ev.target === view.selfId) h.hud.hurt();
          else if (ev.target === view.focusId) h.numbers.add(ev.target, ev.damage, ev.x, ev.z, false);
          break;
        case 'zone':
          // Pierwsze koło pokazuje od razu duża mapa w promie
          if (view.phase === 'playing' && !view.ship) h.zoneToast(ev.shrinking ? S.royale.zoneMoves : ev.stage === (view.zone?.stages ?? 0) - 1 ? S.royale.zoneLast : S.royale.zoneNew);
          break;
        case 'kill': {
          h.spectate.kill(ev.target, ev.by, ev.weapon, view.selfId);
          const mine = ev.by === view.selfId && ev.target !== view.selfId;
          const own = ev.by === null || ev.by === ev.target;
          const victim = roster.name(ev.target, view);
          const killer = ev.by === null || own ? null : roster.name(ev.by, view);
          h.feed.add(killer, victim, ev.weapon, mine ? 'killer' : ev.target === view.selfId ? 'victim' : '');
          if (mine) { h.cross.hit(true); h.toast(S.hud.killed(victim)); }
          break;
        }
        case 'matchStart': h.feed.clear(); h.numbers.clear(); h.spectate.newMatch(); break;
        default: break;
      }
    },
  };
  return ui;
};
