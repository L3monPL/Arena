import { expect, it } from 'vitest';
import { MATCH, TICK_RATE } from '../src/shared/config';
import { PLANET } from '../src/shared/mapPlanet';
import { createGame } from '../src/shared/sim/game';
import type { Player, Zone } from '../src/shared/sim/world';

const map = PLANET;
const start = (seed: number, bots = 12) => createGame({ map, seed, bots, lobby: 0, drop: false });

it('boty spoza następnego koła zdążą do niego przed burzą', () => {
  const { sim, world: w } = start(3);
  sim.step();
  const z = w.zone as Zone;
  // Daleki róg i dużo życia: sprawdzamy sam marsz, bez wyniku strzelanin po drodze.
  Object.assign(z, { nextX: 18, nextZ: 18, nextR: 14, timeLeft: 5 });
  for (const p of w.players.values()) p.hp = 1e6;
  sim.drainEvents();
  let burned = 0;
  while (w.zone?.stage === 0) {
    sim.step();
    for (const e of sim.drainEvents()) if (e.t === 'stormHit') burned++;
  }
  const outside = [...w.players.values()].filter((p) => Math.hypot(p.x - 18, p.z - 18) > 14);
  expect(outside.map((p) => p.name)).toEqual([]);
  expect(burned).toBeLessThanOrEqual(6);
});

it('mecz 12 botów ma zwycięzcę, dożywa burzy i rozstrzygają go strzały', () => {
  const seeds = [1, 2, 3, 4];
  const last = MATCH.stages.length - 1;
  let storm = 0, fights = 0, atFirstShrunk = 0;
  for (const seed of seeds) {
    const { sim, world: w } = start(seed);
    let counted = false;
    for (let i = 0; i < TICK_RATE * 300 && w.phase !== 'ended'; i++) {
      sim.step();
      for (const e of sim.drainEvents())
        if (e.t === 'kill' && w.zone && w.zone.stage < last) { if (e.weapon === 'storm') storm++; else fights++; }
      if (counted || w.zone?.stage !== 1) continue;
      counted = true;
      atFirstShrunk += [...w.players.values()].filter((p) => p.alive).length;
    }
    expect(w.players.get(w.winnerId ?? '')?.place).toBe(1);
  }
  expect(storm).toBeLessThan(fights * 0.1);
  // Zbyt śmiałe boty wybijały się, zanim burza zaczynała się liczyć.
  expect(atFirstShrunk / seeds.length).toBeGreaterThan(4);
}, 30_000);

it('bot z mieczem dobiega do bliskiego celu i tnie, a daleki ostrzeliwuje blasterem', () => {
  const weaponsUsed = (distance: number): string[] => {
    const { sim, world: w } = createGame({ map: { ...map, obstacles: [], bushes: [], lootSpawns: [], crateSpawns: [] }, seed: 4, bots: 1, lobby: 0, drop: false });
    sim.addPlayer('ja', 'Ja');
    sim.step();
    const me = w.players.get('ja') as Player, bot = [...w.players.values()].find((p) => p.isBot) as Player;
    // Późny etap: bot zaczepia z każdej odległości.
    Object.assign(w.zone as Zone, { stage: 4, timeLeft: 60 });
    Object.assign(me, { x: distance, z: 0, hp: 1e6 });
    Object.assign(bot, { x: 0, z: 0, hp: 1e6, activeSlot: 1 });
    bot.slots[1] = { weapon: 'saber', mag: 1, reserve: Infinity, cd: 0 };
    const used = new Set<string>();
    for (let i = 0; i < TICK_RATE * 3; i++) {
      sim.step();
      for (const e of sim.drainEvents()) if (e.t === 'hit' && e.by === bot.id) used.add(w.players.get(bot.id)?.slots[bot.activeSlot]?.weapon ?? '');
    }
    return [...used];
  };
  expect(weaponsUsed(6)).toEqual(['saber']);
  expect(weaponsUsed(18)[0]).toBe('blaster');
});

it('gracz dostaje wybraną postać i efekty, a boty ich nie powtarzają', () => {
  const { sim, world: w } = createGame({ map, seed: 4, bots: 12, lobby: 1 });
  sim.addPlayer('ja', 'Ja', { skin: 5, style: [2, 3, 1, 6] });
  expect(w.players.get('ja')!.skin).toBe(5);
  expect(sim.snapshotFor(null).players.filter((p) => p.style.join() !== '0,0,0,0').map((p) => [p.id, p.style])).toEqual([['ja', [2, 3, 1, 6]]]);
  expect([...w.players.values()].filter((p) => p.skin === 5)).toHaveLength(1);
});
