import { connect } from 'node:net';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createOnlineSession } from '../src/client/net';
import { loadConfig, type ServerConfig } from '../src/server/config';
import { originAllowed } from '../src/server/origin';
import { startServer, type RunningServer } from '../src/server/server';
import { cleanName, parseClientMsg } from '../src/server/validate';
import { canSeeEvent } from '../src/shared/visibility';
import { TICK_DT } from '../src/shared/config';
import { createSimulation } from '../src/shared/sim';
import { PLANET as MAP } from '../src/shared/mapPlanet';
import type { InputCmd } from '../src/shared/types';

const cmd = (o: Partial<InputCmd> = {}): InputCmd => ({
  seq: 1, mx: 0, mz: 0, aim: 0, aimDist: 5, fire: false, heal: false, reload: false, interact: false, dash: false,
  bubble: false, wave: false, jet: false, slot: -1, ...o,
});

let server: RunningServer | null = null;
afterEach(async () => { await server?.close(); server = null; });
async function start(over: Partial<ServerConfig> = {}): Promise<string> {
  server = await startServer({ ...loadConfig({ PORT: '0', BOTS: '2' }, '/nie/ma'), ...over });
  return `127.0.0.1:${server.port}`;
}
const closeCode = (ws: WebSocket): Promise<number> => new Promise((ok) => { ws.on('error', () => {}); ws.on('close', ok); });

describe('walidacja wiadomości', () => {
  it('odrzuca śmieci i złośliwe wartości', () => {
    const bad = ['', 'null', '[]', '{', '{"t":"x"}', '{"t":"join","v":1}', '{"t":"join","v":3,"name":7}', '{"t":"ping","at":"1"}', '{"t":"input","cmds":[]}',
      JSON.stringify({ t: 'input', cmds: Array(50).fill(cmd()) }), JSON.stringify({ t: 'input', cmds: [cmd(), null] }),
      JSON.stringify({ t: 'input', cmds: [{ ...cmd(), fire: 1 }] }), JSON.stringify({ t: 'input', cmds: [cmd({ seq: 1.5 })] }),
      JSON.stringify({ t: 'input', cmds: [cmd({ mx: NaN })] }), '{"t":"input","cmds":[{"seq":1e999}]}'];
    for (const b of bad) expect(parseClientMsg(b), b).toBeNull();
  });
  it('przepuszcza tylko istniejące postacie', () => {
    const skin = (v: unknown) => parseClientMsg(JSON.stringify({ t: 'join', v: 1, name: 'A', skin: v }));
    expect(skin(7)).toEqual({ t: 'join', v: 1, name: 'A', skin: 7 });
    for (const bad of [8, -1, 1.5, '3', null]) expect(skin(bad)).toEqual({ t: 'join', v: 1, name: 'A' });
    const style = (v: unknown) => parseClientMsg(JSON.stringify({ t: 'join', v: 1, name: 'A', style: v }));
    expect(style([5, 10, 5, 6])).toEqual({ t: 'join', v: 1, name: 'A', style: [5, 10, 5, 6] });
    for (const bad of [[6, 0, 0, 0], [0, 11, 0, 0], [0, 0, 6, 0], [0, 0, 0, 7], [0, 0, -1, 0], [0, 0.5, 0, 0], [0, 0, 0], [0, 0, 0, 0, 0], ['1', 0, 0, 0], 'x', null, { length: 3 }]) expect(style(bad)).toEqual({ t: 'join', v: 1, name: 'A' });
  });
  it('przycina zakresy, usuwa obce pola i czyści nick', () => {
    const m = parseClientMsg(JSON.stringify({ t: 'input', cmds: [{ ...cmd({ mx: 99, aimDist: 1e9 }), hp: 999 }] }));
    expect(m).toEqual({ t: 'input', cmds: [cmd({ mx: 1, aimDist: 100 })] });
    expect(cleanName('  Zły\u0000\u202e \n Bill '.padEnd(500, 'x'))).toHaveLength(16);
    expect(cleanName('Żółty\u200b  Jack')).toBe('Żółty Jack');
    expect(cleanName('\u0007 ')).toBe('Astronauta');
  });
  it('sprawdza Origin', () => {
    expect(originAllowed('https://zla.example', 'gra.example', null)).toBe(false);
    expect(originAllowed('https://gra.example', 'gra.example', null)).toBe(true);
    expect(originAllowed('null', 'gra.example', null)).toBe(false);
    expect(originAllowed('http://localhost:5180', 'x', ['https://gra.example'])).toBe(false);
  });
});

it('nie ujawnia zdarzeń gracza ukrytego w krzakach', () => {
  const sim = createSimulation({ map: MAP, seed: 1, bots: 0 });
  sim.addPlayer('a', 'A'); sim.addPlayer('b', 'B');
  const full = sim.snapshotFor('a');
  const hidden = { ...full, players: full.players.filter((p) => p.id !== 'b') };
  const dash = { t: 'dash', by: 'b', x: 1, z: 1 } as const;
  expect(canSeeEvent(dash, 'a', hidden)).toBe(false);
  expect(canSeeEvent(dash, 'a', { ...full, players: [...hidden.players, { ...hidden.players[0]!, id: 'b' }] })).toBe(true);
  expect(canSeeEvent({ ...dash, by: 'a' }, 'a', hidden)).toBe(true);
  expect(canSeeEvent({ t: 'hit', by: 'c', target: 'b', damage: 1, x: 0, z: 0, armor: false }, 'a', hidden)).toBe(false);
  expect(canSeeEvent({ t: 'crateBreak', id: 1, x: 0, z: 0 }, 'a', hidden)).toBe(true);
});

describe('serwer na prawdziwym gnieździe', () => {
  it('dwóch klientów gra w jednym pokoju, pusty pokój znika', async () => {
    const addr = await start();
    const [a, b] = await Promise.all([createOnlineSession(`ws://${addr}`, 'Ala'), createOnlineSession(`ws://${addr}`, 'Bob')]);
    let from: { x: number; z: number } | null = null;
    const end = performance.now() + 900;
    while (performance.now() < end) {
      a.update(TICK_DT / 2, () => cmd({ mx: 1, mz: 1 }));
      b.update(TICK_DT / 2, () => cmd());
      const me = a.view()?.players.find((p) => p.id === a.view()?.selfId);
      if (me && !from) from = { x: me.x, z: me.z };
      await new Promise((ok) => setTimeout(ok, 16));
    }
    const va = a.view()!, me = va.players.find((p) => p.id === va.selfId)!;
    expect(va.selfId).not.toBe(b.view()!.selfId);
    expect(va.self!.lastSeq).toBeGreaterThan(10);
    expect(Math.hypot(me.x - from!.x, me.z - from!.z)).toBeGreaterThan(1);
    const scores = b.drainEvents().filter((e) => e.t === 'scores').at(-1);
    expect(scores?.t === 'scores' && scores.rows.map((r) => r.name)).toEqual(expect.arrayContaining(['Ala', 'Bob']));
    const health = async (): Promise<unknown> => (await fetch(`http://${addr}/health`)).json();
    expect(await health()).toEqual({ status: 'ok', rooms: 1, players: 2 });
    a.close(); b.close();
    await vi.waitFor(async () => expect(await health()).toEqual({ status: 'ok', rooms: 0, players: 0 }));
  });

  it('rozłącza nadużycia, a pozostali grają dalej', async () => {
    const addr = await start({ joinTimeoutMs: 150, maxPerIp: 4 });
    const good = await createOnlineSession(`ws://${addr}`, 'Dobry');
    const url = `ws://${addr}`;
    const junk = new WebSocket(url), silent = new WebSocket(url), flood = new WebSocket(url);
    const closed = Promise.all([closeCode(junk), closeCode(silent), closeCode(flood)]);
    const evil = new WebSocket(url, { origin: 'https://zla.example' });
    const evilClosed = closeCode(evil);
    junk.on('open', () => junk.send('{"t":"input","cmds":[{"__proto__":1}]}'));
    flood.on('open', () => { for (let i = 0; i < 300; i++) flood.send('{"t":"ping","at":1}'); });
    expect(await closed).toEqual([1008, 1008, 1008]);
    expect(await evilClosed).toBe(1006);
    const big = new WebSocket(url);
    big.on('open', () => big.send('x'.repeat(100_000)));
    expect(await closeCode(big)).toBe(1009);
    good.update(TICK_DT, () => cmd());
    expect(good.view()).not.toBeNull();
    good.close();
  });

  it('klient dostaje czytelny błąd', async () => {
    await expect(createOnlineSession('ws://127.0.0.1:1', 'X')).rejects.toThrow('Nie udało się połączyć');
    await expect(createOnlineSession('ftp://x', 'X')).rejects.toThrow('ws://');
  });

  it('podaje pliki tylko z katalogu klienta', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'arena-'));
    await mkdir(join(dir, 'dist'));
    await writeFile(join(dir, 'dist/index.html'), 'GRA');
    await writeFile(join(dir, 'tajne.txt'), 'SEKRET');
    const addr = await start({ distDir: join(dir, 'dist') });
    expect(await (await fetch(`http://${addr}/`)).text()).toBe('GRA');
    // Surowe gniazdo, bo fetch sam skraca ../
    for (const path of ['/../tajne.txt', '/%2e%2e/tajne.txt', '/..%2ftajne.txt', '/%5c..%5ctajne.txt', '/%00', '/%zz']) {
      const reply = await new Promise<string>((ok) => {
        let s = '';
        const c = connect(server!.port, '127.0.0.1', () => c.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
        c.on('data', (d) => { s += d.toString(); }).on('close', () => ok(s));
      });
      expect(reply, path).toMatch(/^HTTP\/1\.1 404/);
    }
  });
});

it('serwer przyjmuje tylko znane poziomy botów', () => {
  expect(loadConfig({}, '').level).toBe('normal');
  expect(loadConfig({ BOT_LEVEL: 'expert' }, '').level).toBe('expert');
  expect(() => loadConfig({ BOT_LEVEL: 'toString' }, '')).toThrow('BOT_LEVEL');
});
