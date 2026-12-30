import { expect, it } from 'vitest';
import { SessionCore } from '../src/client/net/core';
import { encodeSnap } from '../src/server/connection';
import { DROP, PLAYER, TICK_DT } from '../src/shared/config';
import { PLANET } from '../src/shared/mapPlanet';
import { pushOut } from '../src/shared/movement';
import { createGame } from '../src/shared/sim/game';
import type { InputCmd, Snapshot } from '../src/shared/types';

const cmd = (o: Partial<InputCmd> = {}): InputCmd => ({
  seq: 0, mx: 0, mz: 0, aim: 0, aimDist: 5, fire: false, heal: false, reload: false, interact: false, dash: false,
  bubble: false, wave: false, jet: false, slot: -1, ...o,
});
function flight(seed: number) {
  const g = createGame({ map: PLANET, seed, lobby: 0 });
  g.sim.addPlayer('a', 'a'); g.sim.addPlayer('b', 'b');
  while (g.world.phase === 'waiting') g.sim.step();
  return { ...g, a: g.world.players.get('a')!, b: g.world.players.get('b')! };
}

it('prom leci przez mapę, a na końcu wyrzuca maruderów; każdy ląduje w wolnym miejscu, burza czeka', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { sim, world, a, b } = flight(seed);
    expect([a.air, b.air, a.y]).toEqual(['ship', 'ship', DROP.shipY]);
    const wait = world.zone!.timeLeft;
    let landed = 0;
    for (let i = 1; i < 30 * 60 && landed < 2; i++) {
      // „a” skacze od razu, „b” nie robi nic
      sim.pushInput('a', cmd({ seq: i, dash: true, mx: Math.cos(seed), mz: Math.sin(seed), jet: seed % 2 === 0 }));
      sim.step();
      if (world.ship) expect(world.zone!.timeLeft).toBe(wait);
      landed += sim.drainEvents().filter((e) => e.t === 'land').length;
    }
    expect([a.air, b.air, world.ship]).toEqual(['ground', 'ground', null]);
    for (const p of [a, b]) {
      expect(PLANET.obstacles.some((o) => pushOut(p.x, p.z, PLAYER.radius - 0.05, o))).toBe(false);
      expect(p.hp).toBe(PLAYER.maxHp);
    }
  }
});

it('klient przewiduje lot, skok i lądowanie co do centymetra mimo opóźnienia', () => {
  const { sim, a } = flight(5);
  const core = new SessionCore('a', PLANET), up: InputCmd[] = [], down: Snapshot[] = [];
  const guess = new Map<number, [number, number, number]>();
  core.receive(structuredClone(sim.snapshotFor('a')), []);
  let worst = 0;
  for (let i = 0; i < 700; i++) {
    const s = core.predictor.state;
    core.advance(TICK_DT, () => cmd({ mx: 0.6, mz: -0.8, dash: i === 100, jet: i > 160 && i < 200 }), (c) => { up.push({ ...c }); guess.set(c.seq, [s.x, s.y, s.z]); });
    if (up.length <= 4) continue;
    sim.pushInput('a', up.shift()!);
    sim.step();
    // Przez prawdziwy zapis sieciowy: zaokrąglenia nie mogą rozjechać predykcji
    down.push((JSON.parse(encodeSnap(sim.snapshotFor('a'), [])) as { s: Snapshot }).s);
    if (down.length <= 4) continue;
    const snap = down.shift()!, me = snap.players.find((p) => p.id === 'a')!, g = guess.get(snap.self!.lastSeq)!;
    // Pierwsze ticki to wyrównanie zapasu komend
    if (i > 20) worst = Math.max(worst, Math.hypot(me.x - g[0], me.y - g[1], me.z - g[2]));
    core.receive(snap, []);
  }
  expect(a.air).toBe('ground');
  expect(worst).toBeLessThan(0.01);
});
