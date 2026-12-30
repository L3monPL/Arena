import { MATCH, PLAYER } from '../config';
import type { ZoneView } from '../types';
import { applyStorm } from './combat';
import { freePoint } from './geometry';
import type { World, Zone } from './world';

const EPS = 1e-6;
const TRIES = 80;
const STAGES = MATCH.stages;

/** Środek następnego koła. Losujemy do skutku zamiast przesuwać punkt, bo przesunięty mógłby wyjść poza bieżące koło. */
function nextCenter(w: World, x: number, z: number, room: number): { x: number; z: number } {
  for (let i = 0; i < TRIES; i++) {
    const a = w.rng.range(0, Math.PI * 2), d = Math.sqrt(w.rng.next()) * room;
    const p = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }, free = freePoint(w.map, p.x, p.z, PLAYER.radius);
    if (free.x === p.x && free.z === p.z) return p;
  }
  return { x, z };
}

function announce(w: World, z: Zone): void {
  w.events.push({ t: 'zone', stage: z.stage, shrinking: z.shrinking });
}

/** Postój etapu wokół podanego koła; następne koło jest znane od razu. */
function beginStage(w: World, stage: number, x: number, z: number, r: number, tickT: number): void {
  const def = STAGES[stage], next = nextCenter(w, x, z, r - def.radius);
  w.zone = {
    x, z, r, fromX: x, fromZ: z, fromR: r, nextX: next.x, nextZ: next.z, nextR: def.radius,
    stage, stages: STAGES.length, shrinking: false, timeLeft: def.wait, dps: def.dps, tickT,
  };
  announce(w, w.zone);
}

export function startZone(w: World): void {
  beginStage(w, 0, 0, 0, MATCH.startRadius, 0);
}

function moveZone(w: World, z: Zone, dt: number): void {
  // Tak wygląda tylko stan po ostatnim etapie.
  if (!z.shrinking && z.timeLeft <= 0) return;
  z.timeLeft = Math.max(0, z.timeLeft - dt);
  const done = z.timeLeft <= EPS;
  if (!z.shrinking) {
    if (!done) return;
    z.shrinking = true;
    z.timeLeft = STAGES[z.stage].shrink;
    announce(w, z);
  } else if (!done) {
    const k = 1 - z.timeLeft / STAGES[z.stage].shrink;
    z.x = z.fromX + (z.nextX - z.fromX) * k;
    z.z = z.fromZ + (z.nextZ - z.fromZ) * k;
    z.r = z.fromR + (z.nextR - z.fromR) * k;
  } else if (z.stage + 1 < STAGES.length) {
    beginStage(w, z.stage + 1, z.nextX, z.nextZ, z.nextR, z.tickT);
  } else {
    Object.assign(z, { x: z.nextX, z: z.nextZ, r: z.nextR, shrinking: false, timeLeft: 0 });
  }
}

export function stepZone(w: World, dt: number): void {
  if (!w.zone || w.phase !== 'playing') return;
  // Podczas desantu koło stoi, żeby każdy zdążył wybrać miejsce
  if (w.ship) return;
  moveZone(w, w.zone, dt);
  const z = w.zone;
  z.tickT += dt;
  if (z.tickT < MATCH.stormTick - EPS) return;
  z.tickT -= MATCH.stormTick;
  const damage = Math.round(z.dps * MATCH.stormTick);
  for (const p of w.players.values())
    if (p.alive && (z.r <= 0 || Math.hypot(p.x - z.x, p.z - z.z) > z.r)) applyStorm(w, p, damage);
}

const mm = (v: number): number => Math.round(v * 1000) / 1000;

export function zoneView(z: Zone | null): ZoneView | null {
  return z && {
    x: mm(z.x), z: mm(z.z), r: mm(z.r), nextX: mm(z.nextX), nextZ: mm(z.nextZ), nextR: mm(z.nextR),
    stage: z.stage, stages: z.stages, shrinking: z.shrinking, timeLeft: mm(z.timeLeft), dps: z.dps,
  };
}
