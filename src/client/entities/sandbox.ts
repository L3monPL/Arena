/** Strona testowa dev/entities.html. Sterowanie z konsoli: sb.scene('lineup') itd. */
import {
  ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer,
} from 'three';
import { DROP, WEAPONS } from '../../shared/config';
import { shipAt } from '../../shared/drop';
import { PLANET } from '../../shared/mapPlanet';
import { DEFAULT_STYLE } from '../../shared/style';
import type { GameEvent, LootView, GameMap, PlayerView, WeaponId, ZoneView } from '../../shared/types';
import type { Quality, RenderView } from '../contracts';
import { createWorld } from '../render/index';
import { createEntityLayer } from './index';

/** ?world = prawdziwy renderer gry z pustym środkiem mapy, inaczej prosta scena. */
const real = location.search.includes('world');
const canvas = document.querySelector<HTMLCanvasElement>('#c')!, info = document.querySelector<HTMLElement>('#i')!;
const map: GameMap = { ...PLANET, obstacles: PLANET.obstacles.filter((o) => Math.hypot(o.x, o.z) > 17) };
const world = real ? createWorld(canvas, map, 'medium') : null;
const r = world?.renderer ?? new WebGLRenderer({ canvas, antialias: true });
r.info.autoReset = false;
const scene = world?.scene ?? new Scene();
if (!world) {
r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap;
r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
scene.background = new Color(0x2a2747);
const sun = new DirectionalLight(0xb8c8ff, 2.4);
sun.position.set(-14, 20, 9); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 60 });
const sky = new HemisphereLight(0x9fb4e8, 0x5a4a86, 1.25);
scene.add(sun, sky);
const ground = new Mesh(new PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x3b3560, roughness: 1 }));
ground.receiveShadow = true;
scene.add(ground);
}
const cam = (world?.camera as PerspectiveCamera | undefined) ?? new PerspectiveCamera(35, 1, 0.1, 200);
const pose = { x: 0, y: 0, z: 0, dist: 27, pitch: 56 };
function look(x: number, y: number, z: number, dist: number, pitch: number): void {
  Object.assign(pose, { x, y, z, dist, pitch });
  const a = (pitch * Math.PI) / 180;
  cam.position.set(x, y + Math.sin(a) * dist, z + Math.cos(a) * dist);
  cam.lookAt(x, y, z);
}
const layer = createEntityLayer(scene, map, 'medium');
const GUNS: WeaponId[] = ['blaster', 'scatter', 'rifle', 'lance', 'rotary'];
const view: RenderView = { focusId: 'p0', zone: null, ship: null, aliveCount: 1, startCount: 1, tick: 0, time: 0, phase: 'playing', timeLeft: 100, winnerId: null, players: [], self: null, loot: [], crates: [], selfId: 'p0' };
let bullet = 1, time = 0, speed = 1, tickFn: ((dt: number) => void) | null = null;

function player(i: number, x: number, z: number, o: Partial<PlayerView> = {}): PlayerView {
  const p: PlayerView = {
    id: `p${i}`, name: `P${i}`, isBot: true, skin: i % 8, style: DEFAULT_STYLE, aim: Math.PI / 2, hp: 100, armor: 0, alive: true, weapon: GUNS[i % 5], reloading: false, healing: false,
    shielded: false, bubble: false, boosted: false, inBush: false, kills: 0, x, z, vx: 0, vz: 0, dashT: 0, dashCd: 0, dashDx: 0, dashDz: 0, air: 'ground', y: 0, vy: 0, fuel: 0, ...o,
  };
  view.players.push(p);
  return p;
}
const storm = (o: Partial<ZoneView>): void => { view.zone = { x: 0, z: 0, r: 34, nextX: 0, nextZ: 0, nextR: 22, stage: 0, stages: 5, shrinking: false, timeLeft: 20, dps: 2, ...o }; };
/** Ośmiu graczy po obu stronach granicy, co druga postać w ruchu; w burzy obrywają co sekundę. */
function stormCrowd(): void {
  for (let i = 0; i < 8; i++) player(i, (i % 4) * 5.5 - 8, i < 4 ? -4 : 4, { aim: i * 0.8, vx: i % 2 ? 3 : 0 });
  let t = 0;
  tickFn = (dt) => {
    const z = view.zone;
    t += dt;
    if (!z || t < 1) return;
    t = 0;
    for (const p of view.players) if (p.alive && Math.hypot(p.x - z.x, p.z - z.z) > z.r) ev({ t: 'stormHit', target: p.id, damage: z.dps, x: p.x, z: p.z });
  };
  look(0, 0, 0, 38, 56.5);
}
const ev = (e: GameEvent): void => layer.handleEvent(e, view);
function shoot(p: PlayerView): void {
  const w = WEAPONS[p.weapon], x = p.x + Math.cos(p.aim) * w.muzzle, z = p.z + Math.sin(p.aim) * w.muzzle;
  const bullets = Array.from({ length: w.pellets }, () => ({ id: bullet++, angle: p.aim + (Math.random() - 0.5) * 2 * w.spread }));
  ev({ t: 'shot', by: p.id, weapon: p.weapon, x, z, bullets });
}
const SCENES: Record<string, () => void> = {
  lineup() { for (let i = 0; i < 8; i++) player(i, (i - 3.5) * 1.5, 0); look(0, 0.95, 0, 11, 22); },
  row1() { for (let i = 0; i < 4; i++) player(i, (i - 1.5) * 1.5, 0); look(0, 1, 0, 6.2, 18); },
  row2() { for (let i = 4; i < 8; i++) player(i, (i - 5.5) * 1.5, 0); look(0, 1, 0, 6.2, 18); },
  back() { for (let i = 0; i < 8; i++) player(i, ((i % 4) - 1.5) * 1.6, i < 4 ? -1 : 1.4, { aim: -Math.PI / 2 + 0.4 }); look(0, 0.8, 0, 9, 30); },
  game() { for (let i = 0; i < 8; i++) player(i, ((i % 4) - 1.5) * 3.2, i < 4 ? -2 : 2, { aim: i * 0.8 }); look(0, 0, 0, 27, 56); },
  guns() { for (let i = 0; i < 5; i++) player(i, (i - 2) * 1.7, 0, { weapon: GUNS[i], aim: 0.6 }); look(0, 1, 0, 7.4, 35); },
  loot() {
    const L: LootView[] = [];
    (['medkit', 'ammo', 'armor', 'stim'] as const).forEach((kind, i) => L.push({ id: i + 1, kind, x: (i - 2) * 1.7, z: 0.8 }));
    GUNS.forEach((weapon, i) => L.push({ id: i + 10, kind: 'weapon', weapon, x: (i - 2) * 1.9, z: -1.6 }));
    view.loot = L; view.crates = [{ id: 50, x: -5.2, z: 0.6, hp: 40 }, { id: 51, x: 5.2, z: 0.6, hp: 40 }];
    look(0, 0.3, -0.3, 13, 50);
  },
  run() {
    const dirs = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    for (let i = 0; i < 8; i++) { const a = Math.PI / 2 + dirs[i % 4]; player(i, ((i % 4) - 1.5) * 1.9, i < 4 ? -1.2 : 1.4, { vx: Math.cos(a) * 6, vz: Math.sin(a) * 6 }); }
    look(0, 0.8, 0, 10, 35);
  },
  acts() {
    const a = player(0, -4, 0, { healing: true }), b = player(1, -2, 0, { reloading: true, weapon: 'rifle' }), d = player(4, 2, 0, { shielded: true }), e = player(6, 4, 0, { boosted: true, vx: 3 });
    player(3, 0, 0);
    void a; void d; void e;
    let t = 0;
    tickFn = (dt) => { t += dt; if (t > 1.2) { t = 0; ev({ t: 'reload', by: b.id, weapon: b.weapon }); } };
    look(0, 0.9, 0, 9, 30);
  },
  dash() { const p = player(0, 0, 0, { dashDx: 1, dashDz: 0 }), k = player(3, 2.5, 0); ev({ t: 'dash', by: p.id, x: 0, z: 0 }); void k; look(0.5, 0.8, 0, 8, 30); },
  die() { for (let i = 0; i < 4; i++) player(i, (i - 1.5) * 2, 0); look(0, 0.6, 0, 8, 40); },
  /** Granica przecina kadr. */
  stormEdge() { stormCrowd(); storm({ x: -30, r: 32, nextX: -24, nextR: 22 }); },
  /** Małe koło i następne w całości w kadrze. */
  stormIn() { stormCrowd(); storm({ x: -1, z: 1, r: 11, nextX: 2, nextR: 6 }); },
  stormOut() { stormCrowd(); storm({ x: -60, r: 22, nextX: -60, nextR: 13 }); },
  stormEnd() { stormCrowd(); storm({ r: 0, nextR: 0, stage: 4, dps: 16 }); },
  /** Koło zwęża się do zera, a oglądany jest ktoś inny niż własny, martwy gracz. */
  stormShrink() {
    stormCrowd(); storm({ r: 16, nextR: 0, shrinking: true });
    view.players[0].alive = false; view.focusId = 'p2';
    const hits = tickFn;
    tickFn = (dt) => { hits?.(dt); if (view.zone) view.zone.r = Math.max(0, view.zone.r - dt * 1.5); };
  },
  /** Każda broń strzela seriami w prawo. */
  lasers() {
    for (let i = 0; i < 5; i++) player(i, -9, (i - 2) * 2.6, { weapon: GUNS[i], aim: 0 });
    const cool = [0, 0.1, 0.2, 0.3, 0.4];
    tickFn = (dt) => view.players.forEach((p, i) => { cool[i] -= dt; if (cool[i] <= 0) { cool[i] = 1 / WEAPONS[p.weapon].rate; shoot(p); } });
    look(0, 0, 0, 30, 56);
  },
  /** Zamachy mieczem; do pierwszego gracza strzelają, a on odbija wiązki. */
  saber() {
    const a = player(0, -2, 0, { weapon: 'saber', aim: 0 }), b = player(1, 7, 0, { weapon: 'rifle', aim: Math.PI }), c = player(2, -2, 4, { weapon: 'saber', aim: 0.8, vx: 2 });
    view.focusId = view.selfId = a.id;
    let t = 0.3, fired = false;
    tickFn = (dt) => {
      t += dt;
      if (!fired && t > 0.33) { fired = true; shoot(b); }
      if (t < 0.5) return;
      t = 0; fired = false;
      for (const p of [a, c]) ev({ t: 'swing', by: p.id, x: p.x, z: p.z, angle: p.aim });
      ev({ t: 'deflect', by: a.id, bullet: bullet - 1, x: a.x + 1.3, z: a.z });
    };
    look(1, 0.5, 1, 18, 56);
  },
  /** Prom z pasażerami; co sekundę ktoś wyskakuje. */
  ship() {
    const s = view.ship = { x1: -80, z1: -10, x2: 80, z2: 10, t: 5.4, duration: 12.4 };
    for (let i = 0; i < 4; i++) player(i, 0, 0, { air: 'ship', y: DROP.shipY, fuel: 1 });
    let t = 0;
    tickFn = (dt) => {
      if (!view.ship) return;
      t += dt; s.t += dt;
      const a = shipAt(s);
      view.players.forEach((p, i) => {
        if (p.air === 'ship') Object.assign(p, a, i > 0 && t > i ? { air: 'fall' } : null);
        else { p.vy = Math.max(-DROP.fallSpeed, p.vy - 26 * dt); p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; }
      });
      look(a.x, pose.y, a.z, pose.dist, pose.pitch);
      if (s.t >= s.duration) { view.ship = null; view.players.length = 0; }
    };
    const a = shipAt(s);
    look(a.x, DROP.shipY + 1, a.z, 34, 50);
  },
  /** Od lewej: szybkie opadanie, lot w bok, ciąg, ciąg w bok, hamowanie. */
  fall() {
    const V = [[0, -7, 0], [11, -7, 0], [0, -2.2, 1], [14, -2.2, 1], [0, -3, 0]];
    V.forEach(([vx, vy, burn], i) => { const p = player(i, (i - 2) * 2.4, 0, { air: 'fall', y: i === 4 ? 4 : 12, vy, vx, fuel: 1, aim: 0.5 }); if (burn) p.kills = 1; });
    tickFn = (dt) => { for (const p of view.players) if (p.kills) p.fuel = p.fuel < 0.1 ? 1 : p.fuel - dt / DROP.fuelTime; };
    look(0, 11, 0, 13, 35);
  },
  /** Trzech opada z hamowaniem i ląduje co pół sekundy. */
  land() {
    for (let i = 0; i < 3; i++) player(i, (i - 1) * 3.2, 0, { air: 'fall', y: 4 + i * 1.5, vy: -3, vx: i * 2, fuel: 0.5 });
    tickFn = (dt) => { for (const p of view.players) if (p.air === 'fall') { p.y += p.vy * dt; p.x += p.vx * dt; if (p.y <= 0) Object.assign(p, { air: 'ground', y: 0, vy: 0, vx: 0 }); } };
    look(1, 1.5, 0, 15, 40);
  },
  boom() { player(0, -5, 2); look(0, 0, 0, 27, 56); },
  fire() { for (let i = 0; i < 5; i++) player(i, -6, (i - 2) * 2.2, { weapon: GUNS[i], aim: 0 }); look(0, 0, 0, 24, 56); },
  stress() {
    const cool: number[] = [];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; player(i, Math.cos(a) * 7, Math.sin(a) * 5); cool.push(0); }
    for (let i = 0; i < 20; i++) view.loot.push({ id: i + 1, kind: 'weapon', weapon: GUNS[i % 5], x: (i % 5) * 4 - 8, z: Math.floor(i / 5) * 4 - 6 });
    tickFn = (dt) => view.players.forEach((p, i) => {
      const a = (i / 12) * 6.283 + time * 0.6;
      p.vx = -Math.sin(a) * 4.2; p.vz = Math.cos(a) * 3; p.x = Math.cos(a) * 7; p.z = Math.sin(a) * 5; p.aim = a + 2.6 + Math.sin(time + i);
      cool[i] -= dt;
      if (cool[i] <= 0) {
        cool[i] = 1 / WEAPONS[p.weapon].rate; shoot(p);
        const h = view.players[(i + 5) % 12];
        ev({ t: 'impact', bullet: bullet - 1, x: h.x, z: h.z, surface: 'wood' }); ev({ t: 'hit', by: p.id, target: h.id, damage: 20, x: h.x, z: h.z, armor: i % 3 === 0 });
      }
    });
    look(0, 0, 0, 27, 56);
  },
};
function setScene(name: string): void {
  layer.clear(); view.players = []; view.loot = []; view.crates = []; view.zone = null; view.ship = null; view.focusId = view.selfId = 'p0'; tickFn = null; speed = 1;
  SCENES[name]();
}
function step(dt: number): void {
  time += dt;
  tickFn?.(dt);
  layer.update(view, dt);
}
function draw(): void {
  if (world) {
    // Renderer świata sam ustawia kamerę, więc podmieniamy ją tuż przed rysowaniem sceny
    r.info.reset();
    scene.onBeforeRender = () => { look(pose.x, pose.y, pose.z, pose.dist, pose.pitch); cam.updateMatrixWorld(); };
    world.setFocus(0, 0); world.render(1 / 60);
    return;
  }
  const w = canvas.clientWidth, h = canvas.clientHeight;
  r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(w, h, false);
  cam.aspect = w / h; cam.updateProjectionMatrix();
  r.info.reset(); r.render(scene, cam);
}
let last = performance.now(), cpu = 0, fps = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (speed > 0) { const t = performance.now(); step(dt * speed); cpu = cpu * 0.95 + (performance.now() - t) * 0.05; }
  draw();
  fps = fps * 0.95 + (1 / Math.max(dt, 0.001)) * 0.05;
  info.textContent = `${fps.toFixed(0)} fps  update ${cpu.toFixed(2)} ms  calls ${r.info.render.calls}  tris ${r.info.render.triangles}`;
}
const sb = {
  scene: setScene, view, look, shoot, ev, layer, r,
  /** Zatrzymuje czas i dolicza t sekund, żeby zrzut trafił w konkretną chwilę. */
  at(t: number): void { speed = 0; for (let s = t; s > 1e-6; s -= 1 / 60) step(Math.min(s, 1 / 60)); draw(); },
  play(s = 1): void { speed = s; },
  quality: (q: Quality) => layer.setQuality(q),
  /** Średni czas update+render bez vsync. */
  bench(n = 200): { update: number; render: number; calls: number; tris: number } {
    speed = 0; let u = 0, d = 0;
    for (let i = 0; i < n; i++) { const a = performance.now(); step(1 / 60); const b = performance.now(); draw(); u += b - a; d += performance.now() - b; }
    return { update: u / n, render: d / n, calls: r.info.render.calls, tris: r.info.render.triangles };
  },
};
Object.assign(window, { sb });
setScene(location.hash.slice(1) || 'lineup');
requestAnimationFrame(frame);
