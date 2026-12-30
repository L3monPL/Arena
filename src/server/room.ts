import { MATCH, SNAPSHOT_EVERY, type BotLevel } from '../shared/config';
import { PLANET } from '../shared/mapPlanet';
import type { createSimulation, Simulation } from '../shared/sim';
import type { Look } from '../shared/style';
import type { GameEvent, InputCmd, Snapshot } from '../shared/types';
import { canSeeEvent } from '../shared/visibility';

export type SimFactory = typeof createSimulation;
export interface RoomClient {
  readonly id: string;
  deliver(snap: Snapshot, events: GameEvent[]): void;
  /** Pokój przestał działać. */
  roomClosed(): void;
}

/** Po tylu tickach ciszy postać przestaje biec i strzelać (uśpiona karta, zerwane łącze). */
const IDLE_TICKS = 15;

interface Member { client: RoomClient; last: InputCmd | null; idle: number }

export class Room {
  private readonly sim: Simulation;
  private readonly members = new Map<string, Member>();
  private events: GameEvent[] = [];
  private tick = 0;

  constructor(createSim: SimFactory, bots: number, level: BotLevel, lobby: number, seed: number) {
    this.sim = createSim({ map: PLANET, seed, bots, level, lobby });
  }

  get humans(): number { return this.members.size; }
  get open(): boolean { return this.members.size < MATCH.maxPlayers && this.sim.joinable; }

  join(client: RoomClient, name: string, look?: Look): void {
    this.sim.addPlayer(client.id, name, look);
    this.members.set(client.id, { client, last: null, idle: 0 });
  }

  leave(id: string): void {
    if (this.members.delete(id)) this.sim.removePlayer(id);
  }

  input(id: string, cmds: InputCmd[]): void {
    const m = this.members.get(id);
    if (!m) return;
    // Kolejkę, duplikaty i zatory obsługuje symulacja: zużywa jedną komendę na tick
    for (const c of cmds) this.sim.pushInput(id, c);
    m.last = cmds[cmds.length - 1] ?? m.last;
    m.idle = 0;
  }

  step(): void {
    for (const [id, m] of this.members) {
      if (!m.last || ++m.idle !== IDLE_TICKS) continue;
      this.sim.pushInput(id, {
        seq: m.last.seq + 1, mx: 0, mz: 0, aim: m.last.aim, aimDist: m.last.aimDist, fire: false, heal: false,
        reload: false, interact: false, dash: false, bubble: false, wave: false, jet: false, slot: -1,
      });
    }
    this.sim.step();
    this.events.push(...this.sim.drainEvents());
    if (++this.tick % SNAPSHOT_EVERY !== 0) return;
    const events = this.events;
    this.events = [];
    for (const { client } of [...this.members.values()]) {
      try {
        const snap = this.sim.snapshotFor(client.id);
        client.deliver(snap, events.filter((e) => canSeeEvent(e, client.id, snap)));
      } catch (e) {
        console.error(`[${client.id}] rozłączony po błędzie wysyłki`, e);
        client.roomClosed();
        this.leave(client.id);
      }
    }
  }

  close(): void {
    const all = [...this.members.values()];
    this.members.clear();
    for (const { client } of all) client.roomClosed();
  }
}
