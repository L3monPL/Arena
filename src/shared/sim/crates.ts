import { CRATE } from '../config';
import { crateBody } from '../movement';
import { dropFromCrate } from './loot';
import type { Crate, World } from './world';

function refresh(w: World): void {
  w.crateBodies = w.crates.filter((c) => c.alive).map((c) => c.body);
  w.crateVersion++;
}

export function resetCrates(w: World): void {
  w.crates = w.map.crateSpawns.map(({ x, z }): Crate => {
    const id = w.nextId++;
    return { id, x, z, hp: CRATE.hp, alive: true, body: crateBody(id, x, z) };
  });
  refresh(w);
}

export function damageCrate(w: World, c: Crate, amount: number): void {
  if (!c.alive || w.phase !== 'playing') return;
  c.hp = Math.max(0, c.hp - amount);
  if (c.hp > 0) return;
  c.alive = false;
  w.events.push({ t: 'crateBreak', id: c.id, x: c.x, z: c.z });
  dropFromCrate(w, c.x, c.z);
  refresh(w);
}
