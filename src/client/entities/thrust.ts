import { DROP } from '../../shared/config';
import type { PlayerView } from '../../shared/types';
import { damp, smooth } from './math';

/** Siła ciągu jetpacka 0..1 odczytana ze stanu gracza: wejścia innych graczy klient nie zna. */
export class Thrust {
  k = 0;
  private fuel = 0;
  private burn = 0;
  update(p: PlayerView, dt: number): number {
    // Paliwo ubywa co tick, a klatki bywają częstsze
    this.burn = p.fuel < this.fuel - 1e-5 ? 0.12 : this.burn - dt;
    this.fuel = p.fuel;
    const braking = p.y < DROP.brakeY ? smooth(-DROP.fallSpeed, -DROP.landSpeed, p.vy) * 0.35 + 0.5 : 0;
    this.k = damp(this.k, p.air !== 'fall' ? 0 : this.burn > 0 ? 1 : braking, 12, dt);
    return this.k;
  }
}
