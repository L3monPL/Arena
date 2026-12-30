import { PLAYER, WAVE, WEAPONS } from '../config';
import type { InputCmd } from '../types';
import { firstHit } from './geometry';
import { mirrors, reaches } from './saber';
import { onGround, type Bullet, type Player, type World } from './world';

export function beginWave(w: World, p: Player, cmd: InputCmd): void {
  if (!cmd.wave || p.waveCd > 0 || w.phase !== 'playing') return;
  p.waveT = WAVE.time;
  p.waveCd = WAVE.cooldown;
  p.waveHits = true;
  p.shieldT = 0;
  p.revealT = PLAYER.bushRevealAfterShot;
  w.events.push({ t: 'wave', by: p.id, x: p.x, z: p.z, angle: p.aim });
}

/** Odepchnięcia po ruchu wszystkich graczy. Korzystają ze stanu uniku, więc klient przewiduje je tak samo jak unik. */
export function stepWaves(w: World): void {
  for (const p of w.players.values()) {
    if (!p.waveHits) continue;
    p.waveHits = false;
    for (const e of w.players.values()) {
      if (e === p || !onGround(e) || e.shieldT > 0 || !reaches(w, p, e.x, e.z, PLAYER.radius, WAVE.range, WAVE.arc)) continue;
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
      e.dashDx = d > 1e-3 ? dx / d : Math.cos(p.aim);
      e.dashDz = d > 1e-3 ? dz / d : Math.sin(p.aim);
      e.dashT = WAVE.push * (1 - 0.5 * Math.min(1, d / WAVE.range));
      e.healT = 0;
    }
  }
}

/** Parametr t, w którym fala zawraca pocisk, albo null. */
export const waveHit = (w: World, p: Player, b: Bullet, dx: number, dz: number): number | null => {
  const t = p.waveT > 0 ? mirrors(p, b, dx, dz, WAVE.mirrorRange, WAVE.arc) : null;
  return t !== null && !firstHit(w.walls, p.x, p.z, b.x + dx * t, b.z + dz * t) ? t : null;
};

/** Pocisk zawraca i od tej chwili należy do odbijającego, więc może trafić strzelca. */
export function reflect(w: World, b: Bullet, p: Player): void {
  const old = b.id;
  Object.assign(b, { id: w.nextId++, by: p.id, dx: -b.dx, dz: -b.dz, lead: 0, left: WEAPONS[b.weapon].range });
  w.events.push({ t: 'reflect', by: p.id, weapon: b.weapon, bullet: old, id: b.id, x: b.x, z: b.z, angle: Math.atan2(b.dz, b.dx) });
}
