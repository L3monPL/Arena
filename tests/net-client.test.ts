import { describe, expect, it } from 'vitest';
import { createOfflineSession } from '../src/client/net';
import { SessionCore } from '../src/client/net/core';
import { lerpAngle, Timeline } from '../src/client/net/timeline';
import { encodeSnap } from '../src/server/connection';
import { TICK_DT } from '../src/shared/config';
import { PLANET as MAP } from '../src/shared/mapPlanet';
import { createSimulation } from '../src/shared/sim';
import type { InputCmd, PlayerView, Snapshot } from '../src/shared/types';

const cmd = (o: Partial<InputCmd> = {}): InputCmd => ({
  seq: 0, mx: 0, mz: 0, aim: 0, aimDist: 5, fire: false, heal: false, reload: false, interact: false, dash: false,
  bubble: false, wave: false, jet: false, slot: -1, ...o,
});
const overWire = (s: Snapshot): Snapshot => (JSON.parse(encodeSnap(s, [])) as { s: Snapshot }).s;

describe('predykcja', () => {
  it('przy opóźnieniu 5 ticków trafia w stan serwera, także z unikiem i przy ścianach', () => {
    const sim = createSimulation({ map: MAP, seed: 3, bots: 0 });
    sim.addPlayer('me', 'Ja');
    const core = new SessionCore('me', MAP);
    core.receive(overWire(sim.snapshotFor('me')), []);
    const up: InputCmd[] = [];
    const down: Snapshot[] = [];
    const predicted = new Map<number, { x: number; z: number }>();
    let worst = 0;
    for (let i = 0; i < 400; i++) {
      const a = Math.floor(i / 25) * 1.3;
      core.advance(TICK_DT, () => cmd({ mx: Math.cos(a), mz: Math.sin(a), aim: a, dash: i % 100 === 50 }), (c) => {
        up.push({ ...c });
        predicted.set(c.seq, { x: core.predictor.state.x, z: core.predictor.state.z });
      });
      if (up.length > 5) sim.pushInput('me', up.shift()!);
      else continue;
      sim.step();
      down.push(overWire(sim.snapshotFor('me')));
      if (down.length <= 5) continue;
      const s = down.shift()!, p = predicted.get(s.self!.lastSeq)!;
      worst = Math.max(worst, Math.hypot(s.players[0]!.x - p.x, s.players[0]!.z - p.z));
      core.receive(s, []);
    }
    expect(worst).toBeLessThan(0.02);
  });

  it('po błędzie wraca do stanu serwera bez skoku obrazu', () => {
    const sim = createSimulation({ map: MAP, seed: 3, bots: 0 });
    sim.addPlayer('me', 'Ja');
    const core = new SessionCore('me', MAP);
    const s0 = sim.snapshotFor('me');
    core.receive(s0, []);
    for (let i = 0; i < 3; i++) core.advance(TICK_DT, () => cmd(), () => {});
    const me = s0.players[0]!, before = core.predictor.renderX(1);
    core.receive({ ...s0, tick: s0.tick + 1, players: [{ ...me, x: me.x + 1 }], self: { ...s0.self!, lastSeq: 1 } }, []);
    expect(core.predictor.renderX(1)).toBeCloseTo(before, 5);
    expect(core.predictor.state.x).toBeCloseTo(me.x + 1, 5);
    for (let i = 0; i < 60; i++) core.predictor.smooth(1 / 60);
    expect(core.predictor.renderX(1)).toBeCloseTo(me.x + 1, 3);
  });
});

it('interpolacja: krótszy łuk, brak przeciągania po teleporcie, zdarzenia w swoim czasie', () => {
  expect(lerpAngle(3, -3, 0.5)).toBeCloseTo(Math.PI, 5);
  const sim = createSimulation({ map: MAP, seed: 1, bots: 0 });
  sim.addPlayer('e', 'E');
  const base = sim.snapshotFor(null), e = { ...base.players[0]!, x: 0, z: 0 };
  const at = (tick: number, x: number): Snapshot => ({ ...base, tick, players: [{ ...e, x }] });
  const t = new Timeline('me'), out: PlayerView[] = [];
  t.push(at(1, 0), []);
  t.push(at(2, 0.4), [{ t: 'dash', by: 'e', x: 0, z: 0 }, { t: 'dash', by: 'me', x: 0, z: 0 }]);
  t.push(at(3, 30), []);
  t.sample(1.5, out);
  expect(out[0]!.x).toBeCloseTo(0.2, 5);
  expect(t.drain()).toEqual([{ t: 'dash', by: 'me', x: 0, z: 0 }]);
  t.sample(2.5, out);
  expect(out[0]!.x).toBeCloseTo(0.4, 5);
  expect(t.drain()).toHaveLength(1);
});

it('sesja offline próbkuje wejście raz na tick niezależnie od liczby klatek', () => {
  for (const fps of [20, 60, 144]) {
    const s = createOfflineSession('Ja', 3);
    let n = 0;
    for (let i = 0; i < fps * 2; i++) s.update(1 / fps, () => { n++; return cmd({ mx: 1 }); });
    expect(Math.abs(n - 60)).toBeLessThanOrEqual(1);
    const v = s.view()!;
    expect(v.self!.lastSeq).toBe(n);
    expect(v.players.some((p) => p.id === v.selfId)).toBe(true);
    s.close();
  }
});

it('gra z botami przekazuje symulacji poziom i wygląd', () => {
  let level: unknown, look: unknown;
  const s = createOfflineSession('Ja', 3, { skin: 6, style: [1, 2, 3, 4] }, 'hard', (o) => {
    level = o.level;
    const sim = createSimulation(o);
    return { ...sim, addPlayer(id, name, v) { look = v; sim.addPlayer(id, name, v); } };
  });
  s.close();
  expect([level, look]).toEqual(['hard', { skin: 6, style: [1, 2, 3, 4] }]);
});
