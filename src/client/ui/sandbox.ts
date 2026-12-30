/** Piaskownica: UI, sterowanie i dźwięk na udawanym świecie. Stan z adresu:
 * ?s=menu|error|pause|scores|low|wait|hud|storm|next|out|watch|tab|end|win|saber|ship|jump|fall|map.
 * match: prawdziwy mecz offline bez grafiki 3D; ?v=8 przyspiesza symulację. */
import { PLAYER, TICK_DT, WEAPONS } from '../../shared/config';
import { shipAt } from '../../shared/drop';
import { PLANET as MAP } from '../../shared/mapPlanet';
import { DEFAULT_STYLE } from '../../shared/style';
import type { GameEvent, InputCmd, KillCause, PlayerView, WeaponId } from '../../shared/types';
import { createAudio } from '../audio';
import type { RenderView, Session } from '../contracts';
import { createInput } from '../input';
import { createOfflineSession } from '../net';
import { createUI } from '.';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const root = document.querySelector<HTMLElement>('#ui')!;
const state = new URLSearchParams(location.search).get('s') ?? 'menu';
const ui = createUI(root, MAP);
const input = createInput(canvas, root);
const audio = createAudio();
const g = canvas.getContext('2d')!;

const NAMES = ['Mikołaj', 'Kapitan Pulsar', 'Mgławica', '<b>Haker</b>', 'Doktor Kwant', 'WWWWWWWWWWWWWWWW', 'Neutrino', 'Kometa', 'Orion', 'Iks', 'Zorza', 'Meteor'];
const player = (i: number): PlayerView => ({
  id: `p${i}`, name: NAMES[i]!, isBot: i > 2, skin: i % 8, style: DEFAULT_STYLE, x: i ? Math.cos(i * 2.1) * (4 + i) : -2, z: i ? Math.sin(i * 2.1) * (3 + i * 0.7) : 1,
  vx: 0, vz: 0, dashT: 0, dashCd: 0, dashDx: 0, dashDz: 0, air: 'ground', y: 0, vy: 0, fuel: 0, aim: 0, hp: Math.max(12, 100 - i * 9), armor: i % 3 === 0 ? 30 : 0, alive: true,
  weapon: 'blaster', reloading: false, healing: false, shielded: i === 4, bubble: false, boosted: false, inBush: false, kills: 14 - i,
});
const view: RenderView = {
  selfId: 'p0', focusId: 'p0', zone: null, ship: null, aliveCount: 12, startCount: 12, tick: 0, time: 0, phase: 'playing', timeLeft: 0, winnerId: null, players: NAMES.map((_, i) => player(i)),
  self: { slots: [{ weapon: 'blaster', mag: 6, reserve: -1 }, { weapon: 'rifle', mag: 7, reserve: 32 }, { weapon: 'rotary', mag: 60, reserve: 120 }, null], bubbleCd: 3, waveCd: 0, activeSlot: 1, medkits: 2, reloadProgress: 0, healProgress: 0, nearbyLoot: null, lastSeq: 0, place: 0 },
  loot: [{ id: 1, kind: 'weapon', weapon: 'lance', x: 1, z: 3 }], crates: [],
};
const me = view.players[0]!;
const self = view.self!;
/** Środek widoku. */
let eye = { x: me.x, z: me.z };
const K = 30;
const project = (x: number, y: number, z: number) => ({ x: innerWidth / 2 + (x - eye.x) * K, y: innerHeight / 2 + (z - eye.z) * K * 0.8 - y * K * 0.6, visible: true });
const toGround = (px: number, py: number, h = 0) => ({ x: eye.x + (px - innerWidth / 2) / K, z: eye.z + (py - innerHeight / 2 + h * K * 0.6) / (K * 0.8) });
const emit = (ev: GameEvent): void => { ui.handleEvent(ev, view); audio.handleEvent(ev, view); };
const scores = (): void => emit({ t: 'scores', rows: view.players.map(({ id, name, isBot, kills }) => ({ id, name, isBot, kills, place: 0 })) });

/** Prawdziwa symulacja zamiast udawanej. */
let live: Session | null = null;
const speed = Number(new URLSearchParams(location.search).get('v') ?? 1);
function liveFrame(s: Session, dt: number): void {
  input.setEnabled(!ui.blocksInput);
  for (let i = 0; i < speed; i++) s.update(dt, () => input.sample(eye, toGround));
  const v = s.view();
  if (!v) return;
  const focus = v.players.find((p) => p.id === (ui.watchId ?? v.selfId));
  v.focusId = focus?.id ?? v.selfId;
  if (focus) { eye.x = focus.x; eye.z = focus.z; }
  draw(v.players);
  for (const ev of s.drainEvents()) ui.handleEvent(ev, v);
  ui.update(v, dt, 0, project);
}
function startLive(): void {
  live?.close();
  live = createOfflineSession('Mikołaj', 11);
  ui.showGame();
}

let running = false;
let cool = 0;
let bullet = 0;
/** Ostatnie polecenia, do sprawdzania sterowania z konsoli. */
const log: InputCmd[] = [];
function tick(): void {
  const c = input.sample(me, toGround);
  if (c.fire || c.heal || c.reload || c.interact || c.dash || c.slot !== -1 || c.mx || c.mz) { log.push(c); if (log.length > 200) log.shift(); }
  if (!me.alive) return;
  me.aim = c.aim;
  me.x += c.mx * PLAYER.speed * TICK_DT;
  me.z += c.mz * PLAYER.speed * TICK_DT;
  if (c.slot !== -1 && self.slots[c.slot]) { self.activeSlot = c.slot; self.reloadProgress = 0; }
  const s = self.slots[self.activeSlot]!;
  const def = WEAPONS[s.weapon];
  me.dashCd = Math.max(0, me.dashCd - TICK_DT);
  if (c.dash && me.dashCd === 0) { me.dashCd = PLAYER.dashCooldown; emit({ t: 'dash', by: 'p0', x: me.x, z: me.z }); }
  if (c.reload && !self.reloadProgress) { self.reloadProgress = 0.01; emit({ t: 'reload', by: 'p0', weapon: s.weapon }); }
  if (self.reloadProgress) { self.reloadProgress += TICK_DT / def.reload; if (self.reloadProgress >= 1) { self.reloadProgress = 0; s.mag = def.mag; } }
  self.healProgress = c.heal && self.medkits ? self.healProgress + TICK_DT / PLAYER.medkitTime : 0;
  me.healing = self.healProgress > 0;
  if (self.healProgress >= 1) { self.healProgress = 0; self.medkits--; me.hp = Math.min(100, me.hp + PLAYER.medkitHeal); emit({ t: 'heal', by: 'p0' }); }
  if (c.interact && self.nearbyLoot) { self.slots[self.activeSlot] = { weapon: 'lance', mag: 1, reserve: 9 }; self.nearbyLoot = null; emit({ t: 'pickup', by: 'p0', kind: 'weapon', weapon: 'lance', x: me.x, z: me.z }); }
  cool -= TICK_DT;
  if (c.fire && cool <= 0 && !self.reloadProgress) {
    cool = 1 / def.rate;
    if (s.mag === 0) emit({ t: 'dryFire', by: 'p0' });
    else {
      s.mag--;
      emit({ t: 'shot', by: 'p0', weapon: s.weapon, x: me.x, z: me.z, bullets: [{ id: ++bullet, angle: c.aim }] });
      const q = view.players[1 + (bullet % 5)]!;
      emit({ t: 'hit', by: 'p0', target: q.id, damage: def.damage, x: q.x, z: q.z, armor: bullet % 3 === 0 });
    }
  }
}

function draw(players: PlayerView[]): void {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  g.fillStyle = '#3b3560';
  g.fillRect(0, 0, innerWidth, innerHeight);
  for (const o of MAP.obstacles) {
    const p = project(o.x, 0, o.z);
    const w = (o.shape.type === 'box' ? o.shape.w : o.shape.r * 2) * K;
    const d = (o.shape.type === 'box' ? o.shape.d : o.shape.r * 2) * K * 0.8;
    g.fillStyle = o.surface === 'stone' ? '#262344' : '#8b93b8';
    g.fillRect(p.x - w / 2, p.y - d / 2, w, d);
  }
  for (const q of players) {
    if (!q.alive) continue;
    const p = project(q.x, 0.8, q.z);
    g.fillStyle = q === me ? '#35e0ff' : '#ff4f7b';
    g.beginPath();
    g.ellipse(p.x, p.y, 13, 22, 0, 0, 7);
    g.fill();
  }
}

let last = performance.now();
let acc = 0;
const cost: number[] = [];
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (live) return liveFrame(live, dt);
  eye = me;
  draw(view.players);
  if (running) {
    input.setEnabled(!ui.blocksInput);
    for (acc += dt; acc >= TICK_DT; acc -= TICK_DT) tick();
    const a = performance.now();
    view.focusId = ui.watchId ?? view.selfId;
    if (view.zone) view.zone.timeLeft = Math.max(0, view.zone.timeLeft - dt);
    ui.update(view, dt, 48, project);
    cost.push(performance.now() - a);
    if (cost.length > 300) cost.shift();
  }
  audio.update(running ? view : null, dt);
}

function enter(): void {
  running = true;
  ui.showGame();
  emit({ t: 'matchStart' });
  scores();
  emit({ t: 'kill', by: 'p2', target: 'p7', weapon: 'scatter', x: 0, z: 0 });
  emit({ t: 'kill', by: 'p5', target: 'p3', weapon: 'lance', x: 0, z: 0 });
}
ui.onStart = (o) => {
  if (o.mode === 'online' && o.serverUrl.includes('blad')) { setTimeout(() => ui.showMenu('Nie udało się połączyć z serwerem.'), 400); return; }
  enter();
};
ui.onRestart = () => { if (live) startLive(); else location.reload(); };
ui.onLeave = () => { running = false; live?.close(); live = null; input.setEnabled(false); ui.showMenu(); };
ui.onSettings = (s) => audio.setVolume(s.volume);
ui.showMenu(state === 'error' ? 'Utracono połączenie z serwerem.' : undefined);
if (!['menu', 'error'].includes(state)) enter();
const key = (type: string, code: string): boolean => dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }));
if (state === 'low') { me.hp = 14; }
if (state === 'scores') key('keydown', 'Tab');
if (state === 'pause') key('keydown', 'Escape');

if (state === 'match') startLive();
else if (!['menu', 'error', 'pause', 'scores', 'low'].includes(state)) scene(state);
function scene(s: string): void {
  const places = (...out: number[]): void => {
    emit({ t: 'scores', rows: view.players.map(({ id, name, isBot, kills }, i) => ({ id, name, isBot, kills, place: out[i] ?? 0 })).sort((a, b) => a.place - b.place) });
  };
  const fall = (i: number, by: string | null, weapon: KillCause): void => {
    Object.assign(view.players[i]!, { alive: false, hp: 0 });
    emit({ t: 'kill', by, target: `p${i}`, weapon, x: 0, z: 0 });
  };
  Object.assign(view, { phase: s === 'wait' ? 'waiting' : 'playing', timeLeft: s === 'wait' ? 3 : 0 });
  if (s === 'wait') return;
  view.zone = { x: 4, z: -3, r: 22, nextX: 9, nextZ: 2, nextR: 13, stage: 2, stages: 5, shrinking: false, timeLeft: 24, dps: 7 };
  if (['ship', 'jump', 'fall'].includes(s)) {
    view.zone = { x: 0, z: 0, r: 113, nextX: 14, nextZ: -10, nextR: 52, stage: 0, stages: 6, shrinking: false, timeLeft: 45, dps: 1 };
    view.ship = { x1: -80, z1: -34, x2: 80, z2: 22, t: s === 'ship' ? 0.4 : 5, duration: 13 };
    for (const q of view.players) Object.assign(q, { air: 'ship', y: 45, fuel: 1, ...shipAt(view.ship) });
    if (s === 'fall') for (const [i, y] of [22, 30, 9].entries()) Object.assign(view.players[i]!, { air: 'fall', y, fuel: 0.6, x: me.x + i * 5, z: me.z + i * 3 });
    return;
  }
  if (s === 'map') setTimeout(() => key('keydown', 'KeyM'));
  fall(9, null, 'storm');
  fall(10, 'p2', 'scatter');
  view.aliveCount = 10;
  if (s === 'saber') { setWeapon('saber'); me.boosted = true; }
  if (s === 'hud') { self.nearbyLoot = 1; me.boosted = true; me.armor = 25; }
  if (s === 'hud') emit({ t: 'zone', stage: 2, shrinking: false });
  if (s === 'storm') { me.x = -30; view.zone.shrinking = true; view.zone.timeLeft = 12; emit({ t: 'zone', stage: 2, shrinking: true }); emit({ t: 'stormHit', target: 'p0', damage: 7, x: me.x, z: me.z }); }
  if (s === 'next') { me.x = -14; view.zone.timeLeft = 6; }
  if (['out', 'watch', 'tab'].includes(s)) {
    fall(0, 'p5', 'lance');
    self.place = 10;
    view.aliveCount = 9;
    places(10, 0, 0, 0, 0, 0, 0, 0, 0, 12, 11);
  }
  if (s === 'watch') setTimeout(() => document.querySelector<HTMLElement>('.da-out .da-btn')?.click(), 1800);
  if (s === 'watch') view.players[5]!.weapon = 'saber';
  if (s === 'tab') key('keydown', 'Tab');
  if (s === 'end' || s === 'win') {
    self.place = s === 'win' ? 1 : 10;
    Object.assign(view, { phase: 'ended', winnerId: s === 'win' ? 'p0' : 'p5', timeLeft: 12, aliveCount: 1 });
    me.alive = s === 'win';
    places(...(s === 'win' ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 11, 10] : [10, 2, 3, 4, 5, 1, 6, 7, 8, 12, 11, 9]));
  }
}

function setWeapon(w: WeaponId): void { self.slots[1] = { weapon: w, mag: WEAPONS[w].mag, reserve: 20 }; self.activeSlot = 1; }
declare global { interface Window { sandbox: unknown } }
window.sandbox = { view, emit, log, cost, setWeapon, ui, input };
requestAnimationFrame(frame);
