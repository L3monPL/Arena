import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createOnlineSession } from '../src/client/net';
import { SessionCore } from '../src/client/net/core';
import type { Session } from '../src/client/contracts';
import { loadConfig, type ServerConfig } from '../src/server/config';
import type { SimFactory } from '../src/server/room';
import { startServer, type RunningServer } from '../src/server/server';
import { TICK_DT } from '../src/shared/config';
import { PLANET as MAP } from '../src/shared/mapPlanet';
import { createSimulation } from '../src/shared/sim';
import type { InputCmd, MatchPhase, Snapshot, ZoneView } from '../src/shared/types';

const idle = (): InputCmd => ({
  seq: 1, mx: 0, mz: 0, aim: 0, aimDist: 5, fire: false, heal: false, reload: false, interact: false, dash: false,
  bubble: false, wave: false, jet: false, slot: -1,
});

/** Pokój z fazą i śmiercią sterowanymi z testu; reszta to zwykła symulacja. */
interface Fake { phase: MatchPhase; dead: Set<string>; ids: Set<string> }
function fakeSims(): { made: Fake[]; factory: SimFactory } {
  const made: Fake[] = [];
  const factory: SimFactory = (opts) => {
    const sim = createSimulation({ ...opts, bots: 0 });
    const f: Fake = { phase: 'waiting', dead: new Set(), ids: new Set() };
    made.push(f);
    return {
      addPlayer(id, name) { f.ids.add(id); sim.addPlayer(id, name); },
      removePlayer(id) { f.ids.delete(id); sim.removePlayer(id); },
      pushInput: (id, c) => sim.pushInput(id, c),
      step: () => sim.step(),
      drainEvents: () => sim.drainEvents(),
      snapshotFor(id) {
        const s = sim.snapshotFor(id);
        return { ...s, phase: f.phase, players: s.players.map((p) => (f.dead.has(p.id) ? { ...p, alive: false } : p)) };
      },
      get playerCount() { return sim.playerCount; },
      get joinable() { return f.phase === 'waiting'; },
    };
  };
  return { made, factory };
}

let server: RunningServer | null = null;
const sessions: Session[] = [];
afterEach(async () => {
  for (const s of sessions.splice(0)) s.close();
  await server?.close();
  server = null;
});
async function start(factory: SimFactory, over: Partial<ServerConfig> = {}): Promise<void> {
  server = await startServer({ ...loadConfig({ PORT: '0', BOTS: '0' }, '/nie/ma'), ...over }, factory);
}
async function play(name: string): Promise<Session> {
  const s = await createOnlineSession(`ws://127.0.0.1:${server!.port}`, name);
  sessions.push(s);
  return s;
}

describe('pokoje', () => {
  it('zbierający się gracze trafiają do jednego pokoju', async () => {
    const { made, factory } = fakeSims();
    await start(factory);
    await play('A'); await play('B'); await play('C');
    expect(made.map((f) => f.ids.size)).toEqual([3]);
  });

  it('odpadły ogląda dalej, a „Nowa gra” omija trwający mecz mimo limitu połączeń z adresu', async () => {
    const { made, factory } = fakeSims();
    await start(factory, { maxPerIp: 2 });
    const a = await play('A');
    await play('B');
    const first = made[0]!;
    first.phase = 'playing';
    first.dead.add([...first.ids][0]!);
    const tick = async (): Promise<number> => {
      await new Promise((ok) => setTimeout(ok, 20));
      a.update(TICK_DT, idle);
      return a.view()?.tick ?? 0;
    };
    let seen = 0;
    await vi.waitFor(async () => { seen = await tick(); expect(a.view()!.players.find((p) => p.id === a.view()!.selfId)?.alive).toBe(false); });
    await vi.waitFor(async () => expect(await tick()).toBeGreaterThan(seen + 10));

    a.close();
    await play('A');
    expect(made).toHaveLength(2);
    expect([first.ids.size, made[1]!.ids.size]).toEqual([1, 1]);
  });

  it('gdy wszystkie pokoje grają, odmawia zamiast wpuścić do meczu', async () => {
    const { made, factory } = fakeSims();
    await start(factory, { maxRooms: 1 });
    await play('A');
    made[0]!.phase = 'playing';
    await expect(play('B')).rejects.toThrow('pełny');
    expect(made).toHaveLength(1);
  });

  it('odrzuca starą wersję protokołu', async () => {
    await start(fakeSims().factory);
    const ws = new WebSocket(`ws://127.0.0.1:${server!.port}`);
    ws.on('open', () => ws.send(JSON.stringify({ t: 'join', v: 1, name: 'X' })));
    const reply = await new Promise<string>((ok) => ws.on('message', (d) => ok(d.toString())));
    expect(JSON.parse(reply)).toEqual({ t: 'error', code: 'version' });
  });
});

describe('widok burzy', () => {
  const sim = createSimulation({ map: MAP, seed: 1, bots: 1 });
  sim.addPlayer('me', 'Ja');
  const base = sim.snapshotFor('me');
  const zone = (o: Partial<ZoneView>): ZoneView =>
    ({ x: 0, z: 0, r: 40, nextX: 5, nextZ: 0, nextR: 20, stage: 1, stages: 5, shrinking: true, timeLeft: 9, dps: 4, ...o });
  const at = (tick: number, z: ZoneView, phase: MatchPhase = 'playing', dx = 0): Snapshot =>
    ({ ...base, tick, phase, zone: z, players: base.players.map((p) => ({ ...p, x: p.x + dx })) });

  it('zwęża się płynnie, nie zmienia snapshotu i nie przenika do nowego meczu', () => {
    const core = new SessionCore('me', MAP);
    const a = at(1, zone({ r: 40 }));
    core.receive(a, []);
    core.receive(at(2, zone({ r: 39.96 })), []);
    core.receive(at(3, zone({ r: 62, stage: 0, shrinking: false }), 'waiting'), []);
    core.compose(1.5);
    const v = core.view!, shown = v.zone;
    expect(shown!.r).toBeCloseTo(39.98, 5);
    expect(a.zone!.r).toBe(40);
    core.compose(2.5);
    expect(v.zone).toBe(shown);
    expect(shown!.r).toBe(39.96);
  });

  it('start meczu przenosi graczy bez ślizgania, nawet na bliski punkt', () => {
    const core = new SessionCore('me', MAP);
    core.receive(at(1, zone({}), 'waiting'), []);
    core.receive(at(2, zone({}), 'playing', 0.5), []);
    core.compose(1.5);
    const x = (id: string, from: { players: Snapshot['players'] }): number => from.players.find((p) => p.id === id)!.x;
    const bot = base.players.find((p) => p.id !== 'me')!.id;
    expect(x('me', core.view!)).toBeCloseTo(x('me', base) + 0.5, 5);
    expect(x(bot, core.view!)).toBeCloseTo(x(bot, base), 5);
  });

  it('po uśpieniu karty nie gubi startu meczu i etapów burzy, a własne obrażenia pokazuje od razu', () => {
    const core = new SessionCore('me', MAP);
    core.receive(at(1, zone({})), [{ t: 'matchStart' }, { t: 'zone', stage: 0, shrinking: false }]);
    for (let i = 2; i < 3000; i++) core.receive(at(i, zone({})), [{ t: 'scores', rows: [] }]);
    core.compose(3000);
    expect(core.timeline.drain().map((e) => e.t)).toEqual(expect.arrayContaining(['matchStart', 'zone', 'scores']));
    core.receive(at(3001, zone({})), [{ t: 'stormHit', target: 'me', damage: 4, x: 0, z: 0 }, { t: 'stormHit', target: 'x', damage: 4, x: 0, z: 0 }]);
    expect(core.timeline.drain()).toHaveLength(1);
  });
});
