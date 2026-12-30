import { BUBBLE, DROP, PLAYER, WEAPONS } from '../config';
import { stepAir } from '../drop';
import { stepMovement } from '../movement';
import type { InputCmd } from '../types';
import { spawnShot } from './bullets';
import { bushAt } from './geometry';
import { dequeue } from './input';
import { beginSwing } from './saber';
import { speedMultiplier } from './speed';
import { beginWave } from './wave';
import type { Player, World } from './world';

const FIRE_BUFFER = 0.15;
const EQUIP_TIME = 0.2;
const EPS = 1e-6;

function speedMul(p: Player): number {
  const { weapon } = p.slots[p.activeSlot] ?? p.slots[0];
  return speedMultiplier({ weapon, healing: p.healT > 0, boosted: p.boostT > 0 });
}

function tickTimers(p: Player, dt: number): void {
  p.shieldT = Math.max(0, p.shieldT - dt);
  p.bubbleT = Math.max(0, p.bubbleT - dt);
  p.bubbleCd = Math.max(0, p.bubbleCd - dt);
  p.waveT = Math.max(0, p.waveT - dt);
  p.waveCd = Math.max(0, p.waveCd - dt);
  p.boostT = Math.max(0, p.boostT - dt);
  p.revealT = Math.max(0, p.revealT - dt);
  p.equipT = Math.max(0, p.equipT - dt);
  p.fireBuffer = Math.max(0, p.fireBuffer - dt);
  p.swingT = Math.max(0, p.swingT - dt);
  // Ujemna reszta (do jednego ticku) utrzymuje dokładną średnią szybkostrzelność.
  for (const s of p.slots) if (s) s.cd = Math.max(-dt, s.cd - dt);
}

function stepReload(w: World, p: Player, manual: boolean, dt: number): void {
  const s = p.slots[p.activeSlot];
  if (!s) return;
  const def = WEAPONS[s.weapon];
  if (p.reloadT > 0) {
    p.reloadT -= dt;
    if (p.reloadT > EPS) return;
    p.reloadT = 0;
    const n = Math.min(def.mag - s.mag, s.reserve);
    s.mag += n;
    s.reserve -= n;
    return;
  }
  if (s.reserve <= 0 || s.mag >= def.mag || p.healT > 0 || p.equipT > 0) return;
  if (!manual && s.mag > 0) return;
  p.reloadT = def.reload;
  w.events.push({ t: 'reload', by: p.id, weapon: s.weapon });
}

/** Zwraca true, gdy padł strzał albo zaczął się zamach. */
function stepFire(w: World, p: Player, cmd: InputCmd, press: boolean): boolean {
  const s = p.slots[p.activeSlot];
  if (!s || w.phase !== 'playing') { p.fireBuffer = 0; return false; }
  const def = WEAPONS[s.weapon];
  if (press) p.fireBuffer = FIRE_BUFFER;
  if (press && s.mag <= 0 && s.reserve <= 0) w.events.push({ t: 'dryFire', by: p.id });
  const wants = p.fireBuffer > 0 || (def.auto && cmd.fire);
  if (!wants || s.mag <= 0 || s.cd > EPS || p.reloadT > 0 || p.equipT > 0) return false;
  if (!def.melee) s.mag--;
  s.cd = Math.min(s.cd, 0) + 1 / def.rate;
  p.fireBuffer = 0;
  p.shieldT = 0;
  p.revealT = PLAYER.bushRevealAfterShot;
  p.lastShotAt = w.time;
  p.lastShotX = p.x;
  p.lastShotZ = p.z;
  if (def.melee) beginSwing(w, p);
  else spawnShot(w, p, s.weapon);
  return true;
}

function stepHeal(w: World, p: Player, cmd: InputCmd, interrupted: boolean, dt: number): void {
  if (interrupted || !cmd.heal || p.medkits <= 0 || p.hp >= PLAYER.maxHp || p.dashT > 0) { p.healT = 0; return; }
  p.reloadT = 0;
  p.healT += dt;
  if (p.healT < PLAYER.medkitTime - EPS) return;
  p.healT = 0;
  p.medkits--;
  p.hp = Math.min(PLAYER.maxHp, p.hp + PLAYER.medkitHeal);
  w.events.push({ t: 'heal', by: p.id });
}

function stepBubble(w: World, p: Player, cmd: InputCmd): void {
  if (!cmd.bubble || p.bubbleCd > 0 || w.phase !== 'playing') return;
  p.bubbleT = BUBBLE.time;
  p.bubbleCd = BUBBLE.cooldown;
  w.events.push({ t: 'bubble', by: p.id, x: p.x, z: p.z });
}

function stepDrop(w: World, p: Player, cmd: InputCmd, dt: number): void {
  const before = p.air, landed = stepAir(p, cmd, dt, w.map, w.ship, w.crateBodies);
  if (before === 'ship' && p.air !== 'ship') w.events.push({ t: 'jump', by: p.id, x: p.x, z: p.z });
  if (!landed) return;
  p.shieldT = DROP.landShield;
  p.bush = bushAt(w.map, p.x, p.z);
  w.events.push({ t: 'land', by: p.id, x: p.x, z: p.z });
}

export function stepPlayer(w: World, p: Player, dt: number): void {
  // Martwy też zużywa komendy, by w następnym meczu nie odtwarzać zaległych.
  const { cmd, press } = dequeue(p.queue);
  p.aim = cmd.aim;
  if (!p.alive) return;
  if (p.air !== 'ground') { stepDrop(w, p, cmd, dt); return; }
  // Ruch przed akcjami: mnożnik wynika ze stanu z ostatniego snapshotu, więc predykcja klienta się zgadza.
  const { dashed } = stepMovement(p, cmd, speedMul(p), dt, w.map, w.crateBodies);
  if (dashed) w.events.push({ t: 'dash', by: p.id, x: p.x, z: p.z });
  p.bush = bushAt(w.map, p.x, p.z);
  tickTimers(p, dt);
  if (cmd.slot !== -1 && cmd.slot !== p.activeSlot && p.slots[cmd.slot]) {
    p.activeSlot = cmd.slot;
    p.reloadT = 0;
    p.equipT = EQUIP_TIME;
  }
  stepBubble(w, p, cmd);
  beginWave(w, p, cmd);
  if (cmd.interact) p.wantInteract = true;
  const shot = stepFire(w, p, cmd, press);
  stepHeal(w, p, cmd, shot || dashed, dt);
  stepReload(w, p, cmd.reload, dt);
}
