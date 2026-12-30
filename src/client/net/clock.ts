import { TICK_RATE } from '../../shared/config';

/** 100 ms zapasu na nierówne przychodzenie pakietów. */
const DELAY_TICKS = 0.1 * TICK_RATE;
const RESYNC_TICKS = 0.5 * TICK_RATE;

/** Chwila świata do narysowania, liczona z numerów ticków i lokalnego zegara. */
export class RenderClock {
  private offset: number | null = null;
  private shown = -Infinity;

  onSnapshot(tick: number, nowMs: number): void {
    const o = tick - (nowMs / 1000) * TICK_RATE;
    if (this.offset === null || Math.abs(o - this.offset) > RESYNC_TICKS) { this.offset = o; this.shown = -Infinity; }
    else this.offset += (o - this.offset) * 0.08;
  }

  /** Nigdy się nie cofa, poza ponowną synchronizacją. */
  now(nowMs: number): number {
    const t = (this.offset ?? 0) + (nowMs / 1000) * TICK_RATE - DELAY_TICKS;
    this.shown = Math.max(this.shown, t);
    return this.shown;
  }
}
