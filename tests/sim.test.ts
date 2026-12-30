import { describe, expect, it } from 'vitest';
import { BUBBLE, PLAYER, WEAPONS } from '../src/shared/config';
import { createGame } from '../src/shared/sim/game';
import { addLoot } from '../src/shared/sim/loot';
import type { Player } from '../src/shared/sim/world';
import type { GameEvent, GameMap, InputCmd } from '../src/shared/types';

const map: GameMap = {
  half: 30,
  obstacles: [{ id: 1, kind: 'container', x: 0, z: 10, rot: 0, shape: { type: 'box', w: 0.4, d: 6 }, height: 3, blocksBullets: true, surface: 'wood' }],
  bushes: [{ x: 0, z: -15, r: 2 }],
  playerSpawns: [{ x: -20, z: 0 }, { x: 20, z: 0 }],
  lootSpawns: [], crateSpawns: [], roads: [],
};

/** Trwający mecz: A i B w ustalonych miejscach, bez tarczy i bez łupu. */
function duel(ax: number, az: number, bx: number, bz: number) {
  const { sim, world } = createGame({ map, seed: 7, drop: false });
  const seq = { a: 0, b: 0 };
  sim.addPlayer('a', 'Ala');
  sim.addPlayer('b', 'Bolek');
  const a = world.players.get('a') as Player, b = world.players.get('b') as Player;
  sim.step();
  Object.assign(a, { x: ax, z: az, shieldT: 0 });
  Object.assign(b, { x: bx, z: bz, shieldT: 0 });
  sim.drainEvents();
  const send = (id: 'a' | 'b', c: Partial<InputCmd> = {}): void => sim.pushInput(id, {
    seq: seq[id]++, mx: 0, mz: 0, aim: 0, aimDist: 5, fire: false, heal: false, reload: false,
    interact: false, dash: false, bubble: false, wave: false, jet: false, slot: -1, ...c,
  });
  const run = (ticks: number, c: Partial<InputCmd> = {}): GameEvent[] => {
    for (let i = 0; i < ticks; i++) { send('a', c); sim.step(); }
    return sim.drainEvents();
  };
  return { sim, world, a, b, send, run };
}

describe('walka', () => {
  it('pancerz przejmuje część obrażeń, a śmierć liczy zabójstwo i jest ostateczna', () => {
    const { b, a, run } = duel(0, 0, 5, 0);
    b.armor = 50;
    run(1, { fire: true });
    run(10);
    expect([b.hp, b.armor]).toEqual([92, 38]);
    b.hp = 1; b.armor = 0;
    const ev = [...run(1, { fire: true }), ...run(10)];
    expect(ev).toContainEqual(expect.objectContaining({ t: 'kill', by: 'a', target: 'b', weapon: 'blaster' }));
    expect([a.kills, a.place, b.place]).toEqual([1, 1, 2]);
    run(120);
    expect(b.alive).toBe(false);
  });

  it('kula nie przechodzi przez ścianę, nawet z lufą przystawioną do niej', () => {
    const { a, b, run } = duel(-0.75, 10, 0.75, 10);
    a.slots[1] = { weapon: 'lance', mag: 1, reserve: 0, cd: 0 };
    a.activeSlot = 1;
    const ev = [...run(1, { fire: true }), ...run(10)];
    expect(ev.some((e) => e.t === 'impact' && e.surface === 'wood')).toBe(true);
    expect(b.hp).toBe(PLAYER.maxHp);
  });

  it('szybka kula trafia cel na całej trasie', () => {
    const { a, b, run } = duel(-15, 0, 15, 0);
    a.slots[1] = { weapon: 'lance', mag: 1, reserve: 0, cd: 0 };
    a.activeSlot = 1;
    run(1, { fire: true });
    run(20);
    expect(b.hp).toBe(PLAYER.maxHp - WEAPONS.lance.damage);
  });
});

describe('bańka', () => {
  it('przejmuje jedno trafienie albo znika po pół sekundy i nie da się jej włączyć od razu ponownie', () => {
    const { a, b, run, send } = duel(0, 0, 3, 0);
    const shot = (): GameEvent[] => { a.slots[0].cd = 0; return [...run(1, { fire: true }), ...run(5)]; };
    send('b', { bubble: true });
    const ev = shot();
    expect(ev.filter((e) => e.t === 'deflect' || e.t === 'hit')).toMatchObject([{ t: 'deflect', by: 'b' }]);
    expect(b.hp).toBe(PLAYER.maxHp);
    send('b', { bubble: true });
    shot();
    expect(b.hp).toBe(PLAYER.maxHp - WEAPONS.blaster.damage);
    b.bubbleCd = 0;
    send('b', { bubble: true });
    run(Math.ceil(BUBBLE.time * 30) + 1);
    shot();
    expect(b.hp).toBe(PLAYER.maxHp - 2 * WEAPONS.blaster.damage);
  });
});

describe('łup', () => {
  it('trzy wolne sloty biorą broń same, czwarta wymaga E, a trzymana wypada z amunicją', () => {
    const { sim, world, a, run } = duel(0, 0, 20, 20);
    addLoot(world, 'weapon', 0, 0, { weapon: 'scatter', mag: 1, reserve: 5 });
    run(1);
    expect(a.slots[1]).toMatchObject({ weapon: 'scatter', mag: 1, reserve: 5 });
    addLoot(world, 'weapon', 0, 0, { weapon: 'rifle' });
    addLoot(world, 'weapon', 0, 0, { weapon: 'rotary' });
    run(1);
    expect(a.slots.map((s) => s?.weapon)).toEqual(['blaster', 'scatter', 'rifle', 'rotary']);
    expect(a.activeSlot).toBe(1);
    const l = addLoot(world, 'weapon', 0.5, 0, { weapon: 'lance', mag: 1, reserve: 3 });
    run(1);
    expect(a.slots[1]?.weapon).toBe('scatter');
    expect(sim.snapshotFor('a').self?.nearbyLoot).toBe(l.id);
    run(1, { interact: true });
    expect(a.slots[1]).toMatchObject({ weapon: 'lance', mag: 1, reserve: 3 });
    expect(world.loot).toMatchObject([{ weapon: 'scatter', mag: 1, reserve: 5 }]);
  });
});

describe('leczenie', () => {
  it('leczy po pełnym przytrzymaniu, a strzał, unik i puszczenie klawisza je przerywają', () => {
    const { a, run } = duel(0, 0, 20, 20);
    const full = Math.ceil(PLAYER.medkitTime * 30) + 1;
    a.hp = 30;
    for (const stop of [{ heal: false }, { heal: true, fire: true }, { heal: true, dash: true }]) {
      run(full - 10, { heal: true });
      expect(a.healT).toBeGreaterThan(0);
      run(1, stop);
      expect([a.healT, a.hp]).toEqual([0, 30]);
      run(20);
    }
    run(full, { heal: true });
    expect([a.hp, a.medkits]).toEqual([80, PLAYER.startMedkits - 1]);
  });
});

describe('widoczność', () => {
  it('wróg w krzaku znika ze snapshotu, dopóki nie strzeli lub nie podejdzie się blisko', () => {
    const { sim, a, run, send } = duel(-10, -15, 0, -15);
    const sees = (): boolean => sim.snapshotFor('a').players.some((p) => p.id === 'b');
    run(1);
    expect(sees()).toBe(false);
    expect(sim.snapshotFor('b').players).toHaveLength(2);
    a.x = -3;
    expect(sees()).toBe(true);
    a.x = -10;
    send('b', { fire: true, aim: 1 });
    run(1);
    expect(sees()).toBe(true);
    send('b');
    run(45);
    expect(sees()).toBe(false);
  });
});

describe('niezaufane wejście', () => {
  it('odrzuca śmieci i nie pozwala przyspieszyć zalewaniem komendami', () => {
    const { sim, a, send } = duel(-20, -5, 20, 20);
    const junk: unknown[] = [null, 1, {}, { seq: NaN }, { seq: 1, mx: Infinity, mz: 0, aim: 0, aimDist: 0 },
      { seq: 1, mx: 0, mz: 0, aim: NaN, aimDist: 0 }, { seq: 1, mx: '1', mz: 0, aim: 0, aimDist: 0 }];
    for (const j of junk) sim.pushInput('a', j as InputCmd);
    sim.pushInput('nieznany', {} as InputCmd);
    sim.step();
    expect([a.x, a.queue.lastSeq]).toEqual([-20, -1]);
    for (let i = 0; i < 30; i++) {
      for (let k = 0; k < 40; k++) send('a', { mx: 1e308, mz: 0 });
      sim.step();
    }
    expect(a.queue.items.length).toBeLessThanOrEqual(6);
    expect(a.x + 20).toBeLessThanOrEqual(PLAYER.speed + 0.01);
    expect(Number.isFinite(a.z)).toBe(true);
  });

  it('po sekundzie ciszy gracz staje i przestaje strzelać, ale celuje dalej w to samo miejsce', () => {
    const { sim, a, send } = duel(-20, -5, 20, 20);
    a.slots[1] = { weapon: 'rotary', mag: 60, reserve: 0, cd: 0 };
    a.activeSlot = 1;
    send('a', { mx: 1, fire: true, aim: 1 });
    for (let i = 0; i < 40; i++) sim.step();
    const { x, slots: [, gun] } = a, mag = gun?.mag;
    expect(mag).toBeLessThan(60);
    for (let i = 0; i < 30; i++) sim.step();
    expect([a.x, a.slots[1]?.mag, a.aim]).toEqual([x, mag, 1]);
  });

  it('zbocze przycisku przeżywa odrzucenie starej komendy z przepełnionej kolejki', () => {
    const { sim, a, send } = duel(0, 0, 20, 20);
    send('a', { fire: true, reload: true });
    for (let i = 0; i < 10; i++) send('a');
    sim.step();
    expect(a.slots[0].mag).toBe(WEAPONS.blaster.mag - 1);
  });
});
