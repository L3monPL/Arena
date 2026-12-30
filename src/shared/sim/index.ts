import type { BotLevel } from '../config';
import type { Look } from '../style';
import type { GameEvent, GameMap, InputCmd, Snapshot } from '../types';
import { createGame } from './game';

export { speedMultiplier } from './speed';

export interface SimulationOptions { map: GameMap; seed?: number; bots?: number; level?: BotLevel; /** Sekundy fazy waiting. */ lobby?: number; /** false = bez promu: mecz zaczyna się na punktach startu. */ drop?: boolean }
/** Autorytatywna symulacja. Czysty TypeScript: bez DOM, Node, three i bez Math.random/Date. */
export interface Simulation {
  /** Bez look.skin symulacja dobiera najrzadszą postać. */
  addPlayer(id: string, name: string, look?: Look): void;
  removePlayer(id: string): void;
  /** Kolejkuje komendę; symulacja zużywa jedną na tick, przy braku powtarza ostatnią bez zboczy. */
  pushInput(id: string, cmd: InputCmd): void;
  /** Dokładnie jeden tick (TICK_DT). */
  step(): void;
  /** Pomija wrogów ukrytych w krzakach przed tym widzem. */
  snapshotFor(viewerId: string | null): Snapshot;
  /** Zdarzenia od ostatniego wywołania; opróżnia bufor. */
  drainEvents(): GameEvent[];
  readonly playerCount: number;
  /** Czy nowy gracz może jeszcze wejść do gry (tylko w waiting). */
  readonly joinable: boolean;
}
export function createSimulation(opts: SimulationOptions): Simulation {
  return createGame(opts).sim;
}
