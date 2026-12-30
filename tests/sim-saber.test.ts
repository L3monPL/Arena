import { describe, expect, it } from 'vitest';
import { PLAYER, WEAPONS } from '../src/shared/config';
import { PLANET } from '../src/shared/mapPlanet';
import { createGame } from '../src/shared/sim/game';
import { addLoot } from '../src/shared/sim/loot';
import type { Player, SlotState } from '../src/shared/sim/world';
import type { GameEvent, GameMap, InputCmd, WeaponId } from '../src/shared/types';

const map: GameMap = {
  half: 30, bushes: [], lootSpawns: [], crateSpawns: [{ x: 0, z: -20 }], roads: [],
  obstacles: [{ id: 1, kind: 'container', x: 0, z: 10, rot: 0, shape: { type: 'box', w: 0.4, d: 6 }, height: 3, blocksBullets: true, surface: 'stone' }],
  playerSpawns: [{ x: -20, z: 0 }, { x: 20, z: 0 }],
};
const slot = (weapon: WeaponId): SlotState => ({ weapon, mag: WEAPONS[weapon].mag, reserve: weapon === 'saber' ? Infinity : 0, cd: 0 });

/** A z mieczem w ręku stoi w (ax, az) i celuje w +X; B stoi obok bez tarczy. */
function duel(ax: number, az: number, bx: number, bz: number) {
  const { sim, world } = createGame({ map, seed: 7, drop: false });
  sim.addPlayer('a', 'a');
  sim.addPlayer('b', 'b');
  const a = world.players.get('a') as Player, b = world.players.get('b') as Player, seq = { a: 0, b: 0 };
  sim.step();
  Object.assign(a, { x: ax, z: az, shieldT: 0, slots: [a.slots[0], slot('saber'), null, null], activeSlot: 1 });
  Object.assign(b, { x: bx, z: bz, shieldT: 0 });
  sim.drainEvents();
  const send = (id: 'a' | 'b', c: Partial<InputCmd>): void => sim.pushInput(id, { seq: seq[id]++, mx: 0, mz: 0, aim: 0, aimDist: 5,
    fire: false, heal: false, reload: false, interact: false, dash: false, bubble: false, wave: false, jet: false, slot: -1, ...c });
  const run = (ticks: number, c: Partial<InputCmd> = {}): GameEvent[] => {
    for (let i = 0; i < ticks; i++) { send('a', c); sim.step(); }
    return sim.drainEvents();
  };
  return { sim, world, a, b, send, run };
}
const count = (ev: GameEvent[], t: GameEvent['t']): number => ev.filter((e) => e.t === t).length;

describe('zamach', () => {
  it('trzymany ogień powtarza zamachy w tempie broni, każdy trafia raz i nic nie zużywa', () => {
    const { a, b, run } = duel(0, 0, 2.5, 0);
    const ev = run(20, { fire: true });
    expect([count(ev, 'swing'), count(ev, 'hit'), count(ev, 'shot'), count(ev, 'reload')]).toEqual([2, 2, 0, 0]);
    expect(b.hp).toBe(PLAYER.maxHp - 2 * WEAPONS.saber.damage);
    expect([a.slots[1]?.mag, a.slots[1]?.reserve]).toEqual([1, Infinity]);
    expect(a.revealT).toBeGreaterThan(0);
  });

  it('nie trafia za plecami, poza zasięgiem ani przez ścianę, ale rozbija skrzynię', () => {
    for (const [ax, az, bx, bz] of [[0, 0, -1.5, 0], [0, 0, 3.5, 0], [-1, 10, 1, 10]]) {
      const { b, run } = duel(ax, az, bx, bz);
      expect(count(run(1, { fire: true }), 'swing')).toBe(1);
      expect(b.hp).toBe(PLAYER.maxHp);
    }
    expect(count(duel(-2, -20, 20, 20).run(1, { fire: true }), 'crateBreak')).toBe(1);
  });

  it('równoczesne zamachy zabijają obu', () => {
    const { a, b, send, run } = duel(0, 0, 2, 0);
    b.slots[1] = slot('saber');
    b.activeSlot = 1;
    a.hp = b.hp = 1;
    send('b', { fire: true, aim: Math.PI });
    run(1, { fire: true });
    expect([a.alive, b.alive, a.kills, b.kills]).toEqual([false, false, 1, 1]);
  });
});

describe('odbijanie', () => {
  /** B strzela z najszybszej broni; zwraca zdarzenia i życie A. */
  const shoot = (bx: number, swing: boolean): { ev: GameEvent[]; hp: number } => {
    const { a, b, send, run } = duel(0, 0, bx, 0);
    b.slots[1] = slot('lance');
    b.activeSlot = 1;
    send('b', { fire: true, aim: bx > 0 ? Math.PI : 0 });
    return { ev: run(5, { fire: swing }), hp: a.hp };
  };

  it('zamach niszczy szybki pocisk z przodu, a z tyłu i bez zamachu pocisk trafia', () => {
    for (const bx of [4, 5, 6, 7]) {
      const front = shoot(bx, true);
      expect([count(front.ev, 'deflect'), count(front.ev, 'impact'), front.hp]).toEqual([1, 0, PLAYER.maxHp]);
    }
    for (const r of [shoot(-6, true), shoot(6, false)]) {
      expect(count(r.ev, 'deflect')).toBe(0);
      expect(r.hp).toBe(PLAYER.maxHp - WEAPONS.lance.damage);
    }
  });
});

describe('miecz jako łup', () => {
  it('daje się podmienić przez E w obie strony, wypada po śmierci i nie marnuje amunicji', () => {
    const { sim, world, a, run } = duel(0, 0, 20, 20);
    a.slots[2] = slot('scatter');
    a.slots[3] = slot('rotary');
    for (const s of a.slots) if (s) s.reserve = Infinity;
    addLoot(world, 'ammo', 0, 0);
    addLoot(world, 'weapon', 0, 0, { weapon: 'saber' });
    run(1);
    expect(world.loot).toHaveLength(2);
    world.loot = [];
    addLoot(world, 'weapon', 0, 0, { weapon: 'lance' });
    run(1, { interact: true });
    expect([a.slots[1]?.weapon, world.loot[0]?.weapon]).toEqual(['lance', 'saber']);
    run(1, { interact: true });
    expect(a.slots[1]).toMatchObject({ weapon: 'saber', reserve: Infinity });
    expect(sim.snapshotFor('a').self?.slots[1]?.reserve).toBe(-1);
    world.loot = [];
    Object.assign(a, { hp: 1, x: 12, z: 20 });
    sim.pushInput('b', { seq: 0, mx: 0, mz: 0, aim: Math.PI, aimDist: 5, fire: true, heal: false, reload: false, interact: false,
      dash: false, bubble: false, wave: false, jet: false, slot: -1 });
    run(10);
    expect(a.alive).toBe(false);
    expect(world.loot.some((l) => l.weapon === 'saber')).toBe(true);
  });

  it('trafia się wśród łupu na mapie', () => {
    const found = Array.from({ length: 10 }, (_, seed) => {
      const { sim, world } = createGame({ map: PLANET, seed, drop: false });
      sim.addPlayer('a', 'a');
      sim.addPlayer('b', 'b');
      sim.step();
      return world.loot.some((l) => l.weapon === 'saber');
    });
    expect(found).toContain(true);
  });
});
