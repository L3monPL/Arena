import type { WebSocket } from 'ws';
import { TICK_RATE } from '../shared/config';
import { PROTOCOL_VERSION, type ClientMsg, type ServerMsg } from '../shared/protocol';
import type { GameEvent, Snapshot } from '../shared/types';
import type { ServerConfig } from './config';
import type { Room, RoomClient } from './room';
import { parseClientMsg } from './validate';

/** Powyżej: pomijamy snapshoty. Powyżej HARD lub zbyt długo: rozłączamy. */
const SOFT_BUFFER = 96 * 1024;
const HARD_BUFFER = 2 * 1024 * 1024;
const MAX_PENDING_EVENTS = 4000;

/** Trzy miejsca po przecinku: milimetry wystarczą, a JSON jest ok. dwa razy krótszy. */
export function encodeSnap(s: Snapshot, e: GameEvent[]): string {
  return JSON.stringify({ t: 'snap', s, e } satisfies ServerMsg,
    (_k, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v));
}

export class Connection implements RoomClient {
  private room: Room | null = null;
  private pending: GameEvent[] = [];
  private alive = true;
  private tokens: number;
  private refilled = performance.now();
  private readonly joinTimer: NodeJS.Timeout;

  constructor(readonly id: string, readonly ip: string, private readonly ws: WebSocket, private readonly cfg: ServerConfig,
    private readonly findRoom: () => Room | null, private readonly onLeave: (room: Room) => void) {
    this.tokens = cfg.messagesPerSecond;
    this.joinTimer = setTimeout(() => ws.close(1008, 'join timeout'), cfg.joinTimeoutMs);
    ws.on('pong', () => { this.alive = true; });
    ws.on('error', () => ws.terminate());
    ws.on('close', () => this.dispose());
    ws.on('message', (data, binary) => {
      if (ws.readyState !== ws.OPEN) return;
      if (!this.takeToken()) { this.reject('rate limit'); return; }
      const msg = binary ? null : parseClientMsg(data.toString());
      if (!msg) { this.reject('bad message'); return; }
      try {
        this.handle(msg);
      } catch (e) {
        console.error(`[${this.id}] błąd obsługi wiadomości`, e);
        ws.terminate();
      }
    });
  }

  get open(): boolean { return this.ws.readyState === this.ws.OPEN; }

  /** „Nowa gra” łączy się, zanim stare gniazdo zamknie się do końca; miejsce w pokoju zwalniamy już po pożegnaniu. */
  releaseIfClosing(): void {
    if (!this.open) this.dispose();
  }

  /** Wywoływane co heartbeatMs. */
  heartbeat(): void {
    if (!this.alive) { this.ws.terminate(); return; }
    this.alive = false;
    this.ws.ping();
  }

  deliver(snap: Snapshot, events: GameEvent[]): void {
    if (this.ws.readyState !== this.ws.OPEN) return;
    for (const e of events) this.pending.push(e);
    const buffered = this.ws.bufferedAmount;
    if (buffered > HARD_BUFFER || this.pending.length > MAX_PENDING_EVENTS) { this.ws.terminate(); return; }
    if (buffered > SOFT_BUFFER) return;
    const out = this.pending;
    this.pending = [];
    this.ws.send(encodeSnap(snap, out));
  }

  roomClosed(): void {
    this.room = null;
    this.ws.close(1011, 'room closed');
  }

  private handle(msg: ClientMsg): void {
    if (msg.t === 'ping') { this.send({ t: 'pong', at: msg.at }); return; }
    if (msg.t === 'input') {
      if (this.room) this.room.input(this.id, msg.cmds);
      else this.reject('input before join');
      return;
    }
    if (this.room) { this.reject('double join'); return; }
    if (msg.v !== PROTOCOL_VERSION) { this.fail('version'); return; }
    const room = this.findRoom();
    if (!room) { this.fail('full'); return; }
    clearTimeout(this.joinTimer);
    room.join(this, msg.name, msg);
    this.room = room;
    this.send({ t: 'welcome', id: this.id, tickRate: TICK_RATE });
  }

  private takeToken(): boolean {
    const now = performance.now(), max = this.cfg.messagesPerSecond;
    this.tokens = Math.min(max, this.tokens + ((now - this.refilled) / 1000) * max);
    this.refilled = now;
    return --this.tokens >= 0;
  }

  private reject(reason: string): void {
    this.send({ t: 'error', code: 'bad_message' });
    this.ws.close(1008, reason);
  }

  private fail(code: 'full' | 'version'): void {
    this.send({ t: 'error', code });
    this.ws.close(1008, code);
  }

  private send(msg: ServerMsg): void {
    if (this.ws.readyState === this.ws.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private dispose(): void {
    clearTimeout(this.joinTimer);
    const room = this.room;
    this.room = null;
    if (!room) return;
    try { room.leave(this.id); } finally { this.onLeave(room); }
  }
}
