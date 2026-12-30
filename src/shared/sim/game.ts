import { MATCH, TICK_DT } from '../config';
import type { GameEvent } from '../types';
import { stepPlayer } from './actions';
import { createBotManager } from './bots/manager';
import { stepBullets } from './bullets';
import type { Simulation, SimulationOptions } from './index';
import { enqueue } from './input';
import { dropOnDeath, stepLoot } from './loot';
import { checkLastAlive, openLobby, stepMatch, stepScores, stepShip } from './match';
import { addPlayerState } from './players';
import { stepSwings } from './saber';
import { buildSnapshot } from './snapshot';
import { stepWaves } from './wave';
import { createWorld, onGround, type World } from './world';
import { stepZone } from './zone';

/** Symulacja razem ze stanem wewnętrznym; stan jest potrzebny tylko testom. */
export function createGame(opts: SimulationOptions): { sim: Simulation; world: World } {
  const seed = Number.isFinite(opts.seed) ? Number(opts.seed) : 1;
  const w = createWorld(opts.map, seed, opts.lobby, opts.drop);
  const bots = createBotManager(w, opts.bots ?? 0, seed, opts.level);
  const joinable = (): boolean => w.phase === 'waiting';
  openLobby(w);
  bots.fill();

  const sim: Simulation = {
    addPlayer(id, name, look) {
      if (w.players.has(id)) return;
      if (w.players.size >= MATCH.maxPlayers && !(joinable() && bots.removeOne())) return;
      addPlayerState(w, id, name, false, look);
    },
    removePlayer(id) {
      const p = w.players.get(id);
      if (!p || p.isBot) return;
      w.players.delete(id);
      w.scoresDirty = true;
      if (joinable()) { bots.fill(); return; }
      // Wyjście to odpadnięcie, więc łup zostaje na mapie jak po śmierci.
      if (w.phase === 'playing' && onGround(p)) dropOnDeath(w, p);
      checkLastAlive(w);
    },
    pushInput(id, cmd) {
      const p = w.players.get(id);
      if (p && !p.isBot) enqueue(p.queue, cmd);
    },
    step() {
      w.tick++;
      w.time = w.tick * TICK_DT;
      w.tickEvents = w.events.length;
      const before = w.phase;
      stepMatch(w, TICK_DT);
      if (before === 'ended' && w.phase === 'waiting') bots.fill();
      stepShip(w, TICK_DT);
      bots.step();
      for (const p of w.players.values()) stepPlayer(w, p, TICK_DT);
      stepSwings(w);
      stepWaves(w);
      stepBullets(w, TICK_DT);
      stepZone(w, TICK_DT);
      checkLastAlive(w);
      stepLoot(w);
      stepScores(w, TICK_DT);
    },
    snapshotFor: (viewerId) => buildSnapshot(w, viewerId),
    drainEvents(): GameEvent[] {
      const out = w.events;
      w.events = [];
      w.tickEvents = 0;
      return out;
    },
    get joinable() { return joinable(); },
    get playerCount() { return w.players.size; },
  };
  return { sim, world: w };
}
