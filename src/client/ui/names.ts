import type { RenderView } from '../contracts';
import type { ScoreRow } from '../../shared/types';

/** Ostatnia tabela wyników (kolejność podaje symulacja: żywi, potem według miejsca) i nicki; gracze w krzakach znikają z view.players, a tu zostają. */
export class Roster {
  rows: ScoreRow[] = [];
  version = 0;
  private names = new Map<string, string>();

  set(rows: ScoreRow[]): void {
    // Kopie: view.players to obiekty zmieniane w miejscu co klatkę
    this.rows = rows.map(({ id, name, isBot, kills, place }) => ({ id, name, isBot, kills, place }));
    this.version++;
    this.names.clear();
    for (const r of rows) this.names.set(r.id, r.name);
  }
  /** Zanim przyjdzie pierwsze zdarzenie `scores`. */
  seed(view: RenderView): void {
    if (this.rows.length === 0 && view.players.length > 0) this.set(view.players.map((p) => ({ ...p, place: 0 })));
  }
  name(id: string, view: RenderView): string {
    return this.names.get(id) ?? view.players.find((p) => p.id === id)?.name ?? '?';
  }
  row(id: string | null): ScoreRow | undefined { return this.rows.find((r) => r.id === id); }
  clear(): void { this.rows = []; this.names.clear(); this.version++; }
}
