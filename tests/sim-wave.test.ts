import { expect, it } from 'vitest';
import { PLAYER, WAVE, WEAPONS } from '../src/shared/config';
import type { GameMap } from '../src/shared/types';
import { match, OPEN } from './sim-helpers';

const WALL: GameMap = { ...OPEN, obstacles: [{ id: 1, kind: 'container', x: 1.5, z: 0, rot: 0, shape: { type: 'box', w: 0.4, d: 6 }, height: 3, blocksBullets: true, surface: 'stone' }] };
function duel(bx: number, map = OPEN) {
  const g = match(['a', 'b'], map), a = g.get('a'), b = g.get('b');
  Object.assign(a, { x: 0, z: 0, shieldT: 0 });
  Object.assign(b, { x: bx, z: 0, shieldT: 0 });
  return { ...g, a, b };
}

it('fala odpycha tylko wrogów z przodu, bez ściany po drodze, i musi się odnowić', () => {
  const near = duel(2.5);
  expect(near.run(1, { wave: true }).filter((e) => e.t === 'wave')).toHaveLength(1);
  near.run(30);
  expect(near.b.x).toBeGreaterThan(5);
  expect(near.b.hp).toBe(PLAYER.maxHp);
  const was = near.b.x;
  expect(near.run(1, { wave: true }).some((e) => e.t === 'wave')).toBe(false);
  near.run(Math.ceil(WAVE.cooldown * 30));
  expect(near.b.x).toBe(was);
  expect(near.run(1, { wave: true }).some((e) => e.t === 'wave')).toBe(true);
  for (const [x, map] of [[-2.5, OPEN], [8, OPEN], [2.6, WALL]] as const) {
    const g = duel(x, map);
    g.run(1, { wave: true });
    g.run(30);
    expect(g.b.x).toBe(x);
  }
});

it('fala zawraca pocisk, który rani strzelca na konto odbijającego', () => {
  const g = duel(9);
  g.sim.pushInput('b', { seq: 1, mx: 0, mz: 0, aim: Math.PI, aimDist: 5, fire: true, heal: false, reload: false, interact: false, dash: false, bubble: false, wave: false, jet: false, slot: -1 });
  const ev = [...g.run(4), ...g.run(1, { wave: true }), ...g.run(25)];
  expect(ev.filter((e) => e.t === 'reflect')).toHaveLength(1);
  expect(ev.find((e) => e.t === 'hit')).toMatchObject({ by: 'a', target: 'b' });
  expect([g.a.hp, g.b.hp]).toEqual([PLAYER.maxHp, PLAYER.maxHp - WEAPONS.blaster.damage]);
});
