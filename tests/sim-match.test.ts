import { describe, expect, it } from 'vitest';
import { MATCH } from '../src/shared/config';
import { PLANET } from '../src/shared/mapPlanet';
import { createGame } from '../src/shared/sim/game';
import { addLoot } from '../src/shared/sim/loot';
import { doom, lobby, LOBBY, match, shrink } from './sim-helpers';

describe('zbieranie graczy', () => {
  it('wolno chodzić, ale nie strzelać, rzucać ani zbierać; start stawia wszystkich od nowa', () => {
    const { sim, world, run, get } = lobby(['a', 'b']);
    const a = get('a'), x = a.x;
    a.kills = 5;
    addLoot(world, 'medkit', a.x, a.z);
    const ev = run(10, { fire: true, mx: 1 });
    expect(ev.some((e) => e.t === 'shot' || e.t === 'pickup')).toBe(false);
    expect(a.x).toBeGreaterThan(x);
    expect(sim.joinable).toBe(true);
    expect(run(LOBBY * 30)).toContainEqual({ t: 'matchStart' });
    expect(sim.snapshotFor('a')).toMatchObject({ phase: 'playing', timeLeft: 0, startCount: 2, aliveCount: 2 });
    expect([a.kills, sim.joinable, world.loot.length]).toEqual([0, false, 1]);
    expect(new Set([`${a.x},${a.z}`, `${get('b').x},${get('b').z}`]).size).toBe(2);
  });

  it('jeden gracz czeka dalej', () => {
    const { sim, run } = lobby(['a']);
    run(LOBBY * 90);
    expect(sim.snapshotFor('a')).toMatchObject({ phase: 'waiting', zone: null });
  });
});

describe('miejsca i koniec meczu', () => {
  it('odpadły nie wraca, widzi wszystkich i ma miejsce; ostatni żywy wygrywa, a potem wraca zbieranie graczy', () => {
    const g = match(['a', 'b', 'c']), { sim, run, get } = g;
    shrink(g);
    get('b').x = 10; get('b').z = 0;
    Object.assign(get('a'), { slots: [get('a').slots[0], { weapon: 'lance', mag: 1, reserve: 3, cd: 0 }, null, null] });
    doom(get('a'));
    run(30 * 30);
    const snap = sim.snapshotFor('a');
    expect(snap).toMatchObject({ phase: 'playing', aliveCount: 2, startCount: 3, self: { place: 3 } });
    expect(snap.players).toHaveLength(3);
    expect(snap.loot.some((l) => l.weapon === 'lance')).toBe(true);
    doom(get('b'));
    expect(run(30)).toContainEqual({ t: 'matchEnd', winnerId: 'c' });
    expect([get('b').place, get('c').place]).toEqual([2, 1]);
    run(MATCH.endPause * 30);
    expect(sim.snapshotFor('a')).toMatchObject({ phase: 'waiting', winnerId: null, zone: null, aliveCount: 3, self: { place: 0 } });
  });

  it('gdy ostatni giną w tym samym ticku, wygrywa ten z większą liczbą zabójstw', () => {
    const g = match(['a', 'b']);
    shrink(g);
    doom(g.get('a')); doom(g.get('b'));
    g.get('a').kills = 1;
    expect(g.run(30)).toContainEqual({ t: 'matchEnd', winnerId: 'a' });
    expect([g.get('a').place, g.get('b').place]).toEqual([1, 2]);
  });

  it('wyjście to odpadnięcie, a spóźniony gracz tylko ogląda', () => {
    const { sim, run, get } = match(['a', 'b', 'c']);
    sim.removePlayer('b');
    sim.addPlayer('d', 'd');
    run(1);
    expect(sim.snapshotFor('d')).toMatchObject({ phase: 'playing', aliveCount: 2, startCount: 3 });
    expect(get('d').alive).toBe(false);
    sim.removePlayer('c');
    expect(sim.drainEvents()).toContainEqual({ t: 'matchEnd', winnerId: 'a' });
  });
});

it('boty nie są uzupełniane w trakcie meczu, a wracają do kompletu przed następnym', () => {
  const { sim, world } = createGame({ map: PLANET, seed: 3, lobby: LOBBY, drop: false, bots: 12 });
  sim.addPlayer('ja', 'Ja');
  expect(sim.playerCount).toBe(12);
  const phase = (): string => world.phase;
  while (phase() === 'waiting') sim.step();
  sim.removePlayer('ja');
  expect(sim.playerCount).toBe(11);
  for (let i = 0; i < 30 * 300 && phase() !== 'waiting'; i++) sim.step();
  expect([phase(), sim.playerCount]).toEqual(['waiting', 12]);
}, 30_000);
