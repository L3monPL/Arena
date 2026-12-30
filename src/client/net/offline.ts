import { PLANET } from '../../shared/mapPlanet';
import { MATCH, type BotLevel } from '../../shared/config';
import { createSimulation } from '../../shared/sim';
import type { Look } from '../../shared/style';
import type { GameEvent } from '../../shared/types';
import { canSeeEvent } from '../../shared/visibility';
import type { Session } from '../contracts';
import { SessionCore } from './core';

const SELF = 'local';

export function createOfflineSession(name: string, bots: number, look?: Look, level?: BotLevel, makeSim = createSimulation): Session {
  const sim = makeSim({ map: PLANET, bots, level, lobby: MATCH.lobbyOffline, seed: Math.floor(Math.random() * 2 ** 31) });
  sim.addPlayer(SELF, name.trim().slice(0, 16) || 'Astronauta', look);
  const core = new SessionCore(SELF, PLANET);
  let closed = false;

  const receive = (): void => {
    const snap = sim.snapshotFor(SELF);
    core.receive(snap, sim.drainEvents().filter((e) => canSeeEvent(e, SELF, snap)));
  };
  receive();

  return {
    mode: 'offline',
    pingMs: 0,
    onClose: null,
    update(dt, sample) {
      if (closed) return;
      core.advance(dt, sample, (cmd) => { sim.pushInput(SELF, cmd); sim.step(); receive(); });
      // Świat rysujemy między dwoma ostatnimi tickami, tak samo jak własną postać
      core.compose(core.timeline.latest!.tick - 1 + core.alpha);
    },
    view: () => core.view,
    drainEvents: (): GameEvent[] => core.timeline.drain(),
    close() { closed = true; },
  };
}
