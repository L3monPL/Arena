import { BOT_LEVELS, MATCH, type BotLevel } from '../../config';
import type { ShipView } from '../../types';
import { enqueue } from '../input';
import { addPlayerState } from '../players';
import { createRng } from '../rng';
import type { Player, World } from '../world';
import { botCommand } from './brain';
import { planDrops } from './landing';
import { BOT_NAMES } from './names';
import { NavGrid } from './nav';
import { createMind, type BotMind } from './state';

export interface BotManager {
  /** Uzupełnia boty do ustawionej liczby, o ile jest miejsce. */
  fill(): void;
  /** Zwalnia miejsce dla człowieka; false, gdy nie ma już botów. */
  removeOne(): boolean;
  step(): void;
}

export function createBotManager(w: World, wanted: number, seed: number, level: BotLevel = 'normal'): BotManager {
  const target = Number.isFinite(wanted) ? Math.max(0, Math.min(MATCH.maxPlayers, Math.floor(wanted))) : 0;
  const rng = createRng(seed ^ 0x5bd1e995);
  const minds = new Map<string, BotMind>();
  // Od razu, nie przy pierwszym ticku: budowa siatki trwa kilkanaście milisekund.
  const nav = target > 0 ? new NavGrid(w.map) : null;
  let counter = 0;
  /** Lot, na który boty mają już plan. */
  let planned: ShipView | null = null;

  const freeName = (): string => {
    const used = new Set([...w.players.values()].map((p) => p.name));
    const free = BOT_NAMES.filter((n) => !used.has(n));
    return free[rng.int(free.length)] ?? `Android ${counter}`;
  };

  return {
    fill() {
      while (minds.size < target && w.players.size < MATCH.maxPlayers) {
        let id: string;
        do id = `bot-${++counter}`; while (w.players.has(id));
        minds.set(id, createMind(createRng(Math.floor(rng.next() * 2 ** 32)), counter, BOT_LEVELS[level]));
        addPlayerState(w, id, freeName(), true);
      }
    },
    removeOne() {
      // Najsłabszy odchodzi, żeby nie znikał lider tabeli.
      let worst: Player | null = null;
      for (const p of w.players.values()) if (p.isBot && (!worst || p.kills < worst.kills)) worst = p;
      if (!worst) return false;
      w.players.delete(worst.id);
      minds.delete(worst.id);
      return true;
    },
    step() {
      if (!nav || minds.size === 0) return;
      nav.beginTick(w.crateBodies, w.crateVersion);
      if (w.ship && w.ship !== planned) { planned = w.ship; planDrops(w, nav, minds, rng); }
      // Kolejność rotuje, żeby budżet ścieżek nie faworyzował pierwszych botów.
      const ids = [...minds.keys()], shift = w.tick % ids.length;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[(i + shift) % ids.length], p = w.players.get(id), m = minds.get(id);
        if (p && m) enqueue(p.queue, botCommand(w, nav, p, m));
      }
    },
  };
}
