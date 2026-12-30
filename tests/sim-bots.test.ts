import { expect, it } from 'vitest';
import { CRATE, MATCH, PLAYER } from '../src/shared/config';
import { PLANET as MAP } from '../src/shared/mapPlanet';
import { pushOut } from '../src/shared/movement';
import { createSimulation } from '../src/shared/sim';

it('ten sam seed daje identyczny przebieg', () => {
  const play = (seed: number): string => {
    const sim = createSimulation({ map: MAP, seed, bots: 8 });
    for (let i = 0; i < 30 * 40; i++) sim.step();
    return JSON.stringify([sim.snapshotFor(null), sim.drainEvents()]);
  };
  const first = play(5);
  expect(play(5)).toBe(first);
  expect(play(6)).not.toBe(first);
});

it('człowiek zajmuje miejsce bota przy pełnym serwerze', () => {
  const sim = createSimulation({ map: MAP, seed: 1, bots: MATCH.maxPlayers });
  sim.addPlayer('ja', 'Ja');
  expect(sim.playerCount).toBe(MATCH.maxPlayers);
  expect(sim.snapshotFor('ja').self).not.toBeNull();
  sim.removePlayer('ja');
  expect(sim.playerCount).toBe(MATCH.maxPlayers);
});

it('kilka minut z 12 botami: poprawny stan, nikt w ścianie, większość ginie w walce, nie od burzy', () => {
  const sim = createSimulation({ map: MAP, seed: 42, bots: 12, lobby: 1 });
  let kills = 0;
  for (let i = 0; i < 30 * 240; i++) {
    sim.step();
    for (const e of sim.drainEvents()) if (e.t === 'kill' && e.weapon !== 'storm') kills++;
    const s = sim.snapshotFor('bot-1');
    for (const p of s.players) {
      if (![p.x, p.z, p.vx, p.vz, p.aim, p.hp, p.armor].every(Number.isFinite)) throw new Error(`NaN: ${JSON.stringify(p)}`);
      if (p.air !== 'ground') continue;
      const wall = MAP.obstacles.find((o) => pushOut(p.x, p.z, PLAYER.radius - 0.05, o));
      if (wall) throw new Error(`${p.name} w ścianie ${wall.kind} (${p.x}, ${p.z}), tick ${s.tick}`);
    }
    expect(s.crates.every((c) => c.hp > 0 && c.hp <= CRATE.hp)).toBe(true);
  }
  expect(kills).toBeGreaterThan(8);
}, 30_000);
