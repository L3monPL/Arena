import { randomInt, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';
import { WebSocketServer } from 'ws';
import { TICK_RATE } from '../shared/config';
import { createSimulation } from '../shared/sim';
import type { ServerConfig } from './config';
import { Connection } from './connection';
import { startLoop } from './loop';
import { originAllowed } from './origin';
import { Room, type SimFactory } from './room';
import { CSP, readStatic } from './static';

export interface RunningServer { readonly port: number; close(): Promise<void> }

const MAX_PAYLOAD = 8 * 1024;
const MAX_CATCH_UP = 5;

export async function startServer(cfg: ServerConfig, createSim: SimFactory = createSimulation): Promise<RunningServer> {
  const rooms = new Set<Room>();
  const connections = new Set<Connection>();
  let closing = false;

  const dropRoom = (room: Room): void => { rooms.delete(room); room.close(); };
  const findRoom = (): Room | null => {
    for (const c of connections) c.releaseIfClosing();
    let best: Room | null = null;
    for (const r of rooms) {
      if (r.open && (!best || r.humans > best.humans)) best = r;
    }
    if (best) return best;
    if (rooms.size >= cfg.maxRooms) return null;
    const room = new Room(createSim, cfg.bots, cfg.level, cfg.lobby, randomInt(2 ** 31));
    rooms.add(room);
    return room;
  };

  /** Zamykane połączenia mają osobny, równy limit: nie blokują „Nowej gry”, a nie da się ich mnożyć bez końca. */
  const ipFull = (ip: string): boolean => {
    let open = 0, all = 0;
    for (const c of connections) if (c.ip === ip) { all++; if (c.open) open++; }
    return open >= cfg.maxPerIp || all >= cfg.maxPerIp * 2;
  };

  const http = createServer((req, res) => {
    handleHttp(req, res).catch(() => { if (!res.headersSent) res.writeHead(500); res.end(); });
  });
  http.requestTimeout = 10_000;
  http.headersTimeout = 8_000;

  async function handleHttp(req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
    const path = (req.url ?? '/').split(/[?#]/, 1)[0] ?? '/';
    if (path === '/health') {
      let players = 0;
      for (const r of rooms) players += r.humans;
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ status: 'ok', rooms: rooms.size, players }));
      return;
    }
    const file = await readStatic(cfg.distDir, path);
    if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Nie znaleziono'); return; }
    res.writeHead(200, {
      'Content-Type': file.type, 'Content-Length': file.body.length, 'Content-Security-Policy': CSP,
      'Referrer-Policy': 'no-referrer', 'Cache-Control': file.immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : file.body);
  }

  const wss = new WebSocketServer({
    noServer: true, maxPayload: MAX_PAYLOAD,
    // Kolejne snapshoty są bardzo podobne, więc wspólny kontekst kompresji daje najwięcej
    perMessageDeflate: { zlibDeflateOptions: { level: 1, memLevel: 7 }, threshold: 512, concurrencyLimit: 8 },
  });

  const refuse = (socket: Duplex, status: string): void => {
    socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  };

  http.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    const ip = req.socket.remoteAddress ?? '?';
    if (closing || wss.clients.size >= cfg.maxConnections) { refuse(socket, '503 Service Unavailable'); return; }
    if (ipFull(ip)) { refuse(socket, '429 Too Many Requests'); return; }
    if (!originAllowed(req.headers.origin, req.headers.host, cfg.allowedOrigins)) { refuse(socket, '403 Forbidden'); return; }
    wss.handleUpgrade(req, socket, head, (ws) => {
      const conn = new Connection(`p-${randomUUID().slice(0, 13)}`, ip, ws, cfg, findRoom, (room) => {
        if (room.humans === 0) rooms.delete(room);
      });
      connections.add(conn);
      ws.on('close', () => connections.delete(conn));
    });
  });

  await new Promise<void>((ok, fail) => {
    http.once('error', fail);
    http.listen(cfg.port, cfg.host, () => { http.off('error', fail); ok(); });
  });

  const stopLoop = startLoop(1000 / TICK_RATE, MAX_CATCH_UP, () => {
    for (const room of [...rooms]) {
      if (room.humans === 0) { rooms.delete(room); continue; }
      try {
        room.step();
      } catch (e) {
        console.error('Pokój zamknięty po błędzie symulacji', e);
        dropRoom(room);
      }
    }
  });
  const heartbeat = setInterval(() => { for (const c of connections) c.heartbeat(); }, cfg.heartbeatMs);

  return {
    port: (http.address() as AddressInfo).port,
    async close() {
      if (closing) return;
      closing = true;
      stopLoop();
      clearInterval(heartbeat);
      const closed = new Promise<void>((ok) => http.close(() => ok()));
      for (const ws of wss.clients) ws.close(1001, 'server shutdown');
      const force = setTimeout(() => { for (const ws of wss.clients) ws.terminate(); http.closeAllConnections(); }, 1500);
      http.closeIdleConnections();
      await closed;
      clearTimeout(force);
      wss.close();
    },
  };
}
