import { createGame } from '../src/shared/sim/game';
import type { Player } from '../src/shared/sim/world';
import type { GameEvent, GameMap, InputCmd } from '../src/shared/types';

export const OPEN: GameMap = {
  half: 42, obstacles: [], bushes: [{ x: 10, z: 0, r: 2 }],
  playerSpawns: [{ x: -20, z: 0 }, { x: 20, z: 0 }, { x: 0, z: -20 }, { x: 0, z: 20 }],
  lootSpawns: [{ x: 0, z: 0, tier: 'common' }], crateSpawns: [], roads: [],
};
export const LOBBY = 1;

export function lobby(ids: string[], map = OPEN, seed = 7) {
  const { sim, world } = createGame({ map, seed, lobby: LOBBY, drop: false });
  ids.forEach((id) => sim.addPlayer(id, id));
  let seq = 0;
  const run = (ticks: number, c?: Partial<InputCmd>): GameEvent[] => {
    for (let i = 0; i < ticks; i++) {
      if (c) sim.pushInput('a', { seq: seq++, mx: 0, mz: 0, aim: 0, aimDist: 5, fire: false, heal: false, reload: false,
        interact: false, dash: false, bubble: false, wave: false, jet: false, slot: -1, ...c });
      sim.step();
    }
    return sim.drainEvents();
  };
  return { sim, world, run, get: (id: string) => world.players.get(id) as Player };
}

/** Mecz tuż po starcie. */
export function match(ids: string[], map = OPEN, seed = 7) {
  const g = lobby(ids, map, seed);
  while (g.world.phase === 'waiting') g.sim.step();
  g.sim.drainEvents();
  return g;
}

/** Zostawia gracza poza kołem z resztką życia, więc zabije go najbliższe uderzenie burzy. */
export function doom(p: Player): void { Object.assign(p, { x: 41, z: 41, hp: 1 }); }
/** Małe koło, które się nie rusza, także gdy etap zacznie się zwężać. */
export function shrink(g: ReturnType<typeof match>): void {
  Object.assign(g.world.zone as object, { r: 30, fromR: 30, nextR: 30, nextX: 0, nextZ: 0 });
}
