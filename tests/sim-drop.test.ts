import { expect, it } from 'vitest';
import { SessionCore } from '../src/client/net/core';
import { PLAYER, TICK_DT, TICK_RATE } from '../src/shared/config';
import { shipAt, stepAir } from '../src/shared/drop';
import { PLANET } from '../src/shared/mapPlanet';
import { pushOut } from '../src/shared/movement';
import { createGame } from '../src/shared/sim/game';
import { idleCmd } from '../src/shared/sim/input';
import type { Player } from '../src/shared/sim/world';
import type { GameMap, InputCmd, MoveState, Obstacle } from '../src/shared/types';
import { OPEN } from './sim-helpers';

const cmd = (o: Partial<InputCmd> = {}): InputCmd => ({ ...idleCmd(), ...o });
const falling = (o: Partial<MoveState>): MoveState => {
  const m: MoveState = { x: 0, z: 0, vx: 0, vz: 0, dashT: 0, dashCd: 0, dashDx: 0, dashDz: 0, air: 'fall', y: 0, vy: 0, fuel: 1 };
  return Object.assign(m, o);
};

it('boty skaczą po kolei i lądują w wolnych miejscach, rozproszone po mapie', () => {
  const nearest: number[] = [];
  for (let seed = 1; seed <= 12; seed++) {
    const { sim, world: w } = createGame({ map: PLANET, seed, bots: 12, lobby: 0 });
    const jumps: number[] = [], lands: { x: number; z: number }[] = [];
    for (let i = 0; i < TICK_RATE * 40 && lands.length < 12; i++) {
      sim.step();
      for (const e of sim.drainEvents()) {
        if (e.t === 'jump') jumps.push(w.time);
        if (e.t === 'land') { lands.push(e); expect(PLANET.obstacles.some((o) => pushOut(e.x, e.z, PLAYER.radius - 0.05, o))).toBe(false); }
      }
    }
    expect(lands).toHaveLength(12);
    expect(Math.max(...jumps) - Math.min(...jumps)).toBeGreaterThan(4);
    for (const a of lands) nearest.push(Math.min(...lands.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.z - b.z))));
  }
  nearest.sort((a, b) => a - b);
  // Pojedyncze spotkania przy lądowaniu są w porządku, tłok nie
  expect(nearest[Math.floor(nearest.length / 2)]).toBeGreaterThan(20);
  expect(nearest[Math.floor(nearest.length / 10)]).toBeGreaterThan(8);
});

it('opadającego nikt nie widzi, nie rani i nie strzela do niego; po wylądowaniu już tak', () => {
  const { sim, world: w } = createGame({ map: { ...OPEN, bushes: [], lootSpawns: [] }, seed: 4, bots: 1, lobby: 0, drop: false });
  sim.addPlayer('ja', 'Ja');
  sim.step();
  const me = w.players.get('ja') as Player, bot = [...w.players.values()].find((p) => p.isBot) as Player;
  Object.assign(w.zone as object, { stage: 4, timeLeft: 60 });
  Object.assign(bot, { x: 0, z: 0, shieldT: 0 });
  Object.assign(me, falling({ x: 8, y: 20 }));
  const shotsUntil = (end: () => boolean): number => {
    let n = 0;
    for (let i = 0; i < TICK_RATE * 10 && !end(); i++) { sim.step(); n += sim.drainEvents().filter((e) => e.t === 'shot' && e.by === bot.id).length; }
    return n;
  };
  sim.drainEvents();
  expect(shotsUntil(() => me.air === 'ground')).toBe(0);
  expect([me.air, me.hp]).toEqual(['ground', PLAYER.maxHp]);
  expect(shotsUntil(() => me.hp < PLAYER.maxHp)).toBeGreaterThan(0);
});

it('z dachu stykających się budynków gracz zawsze schodzi na wolną ziemię, nawet gdy pcha się z powrotem', () => {
  const box = (id: number, x: number, z: number, height: number): Obstacle =>
    ({ id, kind: 'habitat', x, z, rot: 0, shape: { type: 'box', w: 9, d: 6 }, height, blocksBullets: true, surface: 'stone' });
  // Dwa równe dachy obok siebie, a za nimi wyższa ściana
  const map: GameMap = { ...OPEN, obstacles: [box(1, 0, 0, 3.6), box(2, 9, 0, 3.6), box(3, 4, 6, 7)] };
  for (let x = -4; x <= 13; x += 0.5) for (const z of [-2.5, 0, 2.5, 5]) {
    const m = falling({ x, z, y: 9 });
    let t = 0;
    while (t < TICK_RATE * 12 && !stepAir(m, cmd({ mx: 4.5 - m.x, mz: 1 - m.z }), TICK_DT, map, null)) t++;
    expect(m.air, `start ${x}, ${z}`).toBe('ground');
    expect(map.obstacles.some((o) => pushOut(m.x, m.z, PLAYER.radius - 0.05, o))).toBe(false);
  }
});

it('wyjście w locie kończy mecz bez łupu z powietrza, a zwycięzca bezpiecznie ląduje', () => {
  const g = createGame({ map: PLANET, seed: 2, lobby: 0 }), { sim, world: w } = g;
  sim.addPlayer('a', 'a'); sim.addPlayer('b', 'b');
  sim.step();
  const a = w.players.get('a') as Player, loot = w.loot.length;
  expect(a.air).toBe('ship');
  sim.removePlayer('b');
  expect(sim.drainEvents()).toContainEqual({ t: 'matchEnd', winnerId: 'a' });
  expect(w.loot).toHaveLength(loot);
  while (w.phase === 'ended') sim.step();
  expect([a.air, a.y, a.hp, w.ship, w.zone]).toEqual(['ground', 0, PLAYER.maxHp, null, null]);
});

it('na pokładzie prom, własny gracz i pasażerowie są rysowani razem mimo opóźnienia świata', () => {
  const { sim, world: w } = createGame({ map: PLANET, seed: 5, lobby: 0 });
  sim.addPlayer('a', 'a'); sim.addPlayer('b', 'b');
  sim.step();
  const core = new SessionCore('a', PLANET);
  for (let i = 0; i < 40; i++) {
    core.advance(TICK_DT, () => cmd(), (c) => sim.pushInput('a', { ...c }));
    sim.step();
    core.receive(structuredClone(sim.snapshotFor('a')), []);
    if (i < 10) continue;
    core.compose(w.tick - 6);
    const v = core.view!, s = shipAt(v.ship!);
    for (const p of v.players) expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeLessThan(0.02);
  }
});

it('uśpiona karta: korekta obrazu ze spadania nie zbiera się aż do wysokości promu', () => {
  const { sim, world: w } = createGame({ map: PLANET, seed: 5, lobby: 0 });
  sim.addPlayer('a', 'a'); sim.addPlayer('b', 'b');
  sim.step();
  const core = new SessionCore('a', PLANET), a = w.players.get('a') as Player;
  // Snapshoty przychodzą, ale nie ma klatek, które wygaszałyby korektę
  while (a.air !== 'ground') { sim.step(); core.receive(structuredClone(sim.snapshotFor('a')), []); }
  core.compose(w.tick);
  const me = core.view!.players.find((p) => p.id === 'a')!;
  expect(Math.hypot(me.x - a.x, me.y, me.z - a.z)).toBeLessThan(4);
});
