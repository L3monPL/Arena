import { TICK_DT } from '../../shared/config';
import type { GameEvent, GameMap, InputCmd, PlayerView, ShipView, Snapshot, ZoneView } from '../../shared/types';
import type { RenderView } from '../contracts';
import { copyMove, Predictor } from './predictor';
import { Timeline } from './timeline';

const MAX_TICKS_PER_FRAME = 5;
const SHIP_RETURN = 1.5;
const round = (v: number): number => Math.round(v * 1000) / 1000;

/**
 * Część wspólna sesji offline i online: stały krok wejścia, predykcja i składanie widoku.
 * Widok i obiekty graczy są używane ponownie co klatkę: odbiorca kopiuje to, co chce zapamiętać.
 */
export class SessionCore {
  readonly timeline: Timeline;
  readonly predictor: Predictor;
  private acc = 0;
  private seq = 0;
  private aim: number | null = null;
  private me: PlayerView | null = null;
  private readonly zone: ZoneView = {
    x: 0, z: 0, r: 0, nextX: 0, nextZ: 0, nextR: 0, stage: 0, stages: 0, shrinking: false, timeLeft: 0, dps: 0,
  };
  private readonly ship: ShipView = { x1: 0, z1: 0, x2: 0, z2: 0, t: 0, duration: 1 };
  /** O ile sekund rysowany prom wyprzedza opóźniony świat: na pokładzie leci razem z przewidzianym graczem, po skoku wraca. */
  private shipLead = 0;
  private out: RenderView | null = null;

  constructor(readonly selfId: string, map: GameMap) {
    this.timeline = new Timeline(selfId);
    this.predictor = new Predictor(map);
  }

  /** Ułamek ticku od ostatniego kroku wejścia. */
  get alpha(): number { return this.acc / TICK_DT; }
  get view(): RenderView | null { return this.out; }

  receive(snap: Snapshot, events: GameEvent[]): void {
    this.timeline.push(snap, events);
    if (this.timeline.latest === snap) this.predictor.reconcile(snap, this.selfId, Math.min(1, this.alpha));
  }

  advance(dt: number, sample: () => InputCmd, send: (cmd: InputCmd) => void): void {
    this.acc += dt;
    // Tolerancja, żeby błąd zaokrągleń nie przesuwał kroku o klatkę
    for (let n = 0; this.acc >= TICK_DT - 1e-9 && n < MAX_TICKS_PER_FRAME; n++) {
      this.acc = Math.max(0, this.acc - TICK_DT);
      const cmd = sample();
      cmd.seq = ++this.seq;
      // Zaokrąglenie przed predykcją, żeby serwer dostał dokładnie te same liczby
      cmd.mx = round(cmd.mx); cmd.mz = round(cmd.mz); cmd.aim = round(cmd.aim); cmd.aimDist = round(cmd.aimDist);
      this.aim = cmd.aim;
      this.predictor.step(cmd);
      send(cmd);
    }
    if (this.acc >= TICK_DT) this.acc = 0;
    this.predictor.smooth(dt);
    this.shipLead *= Math.exp(-SHIP_RETURN * dt);
  }

  /** Składa widok: wrogowie z chwili renderTick, własny gracz i stan prywatny najnowsze. */
  compose(renderTick: number): void {
    const latest = this.timeline.latest;
    if (!latest) return;
    const v = this.out ??= { ...latest, players: [], selfId: this.selfId, focusId: this.selfId };
    const past = this.timeline.sample(renderTick, v.players) ?? latest;
    v.tick = latest.tick;
    v.time = latest.time - Math.max(0, latest.tick - renderTick) * TICK_DT;
    v.phase = latest.phase; v.timeLeft = latest.timeLeft; v.winnerId = latest.winnerId;
    v.zone = this.timeline.sampleZone(this.zone) ? this.zone : null; v.aliveCount = latest.aliveCount; v.startCount = latest.startCount;
    v.self = latest.self;
    v.loot = latest.loot;
    // Skrzynia znika razem z opóźnionym zdarzeniem crateBreak
    v.crates = past.crates;
    for (const p of latest.players) if (p.id === this.selfId) { v.players.push(this.composeSelf(p)); break; }
    v.ship = this.composeShip(latest, v.players);
  }

  private composeShip(latest: Snapshot, players: PlayerView[]): ShipView | null {
    const me = this.me, aboard = !!me && me.alive && me.air === 'ship', past = this.timeline.shipTime();
    const route = aboard ? latest.ship : this.timeline.seen?.ship;
    if (!route) { this.shipLead = 0; return null; }
    const s = Object.assign(this.ship, route), dx = s.x2 - s.x1, dz = s.z2 - s.z1;
    if (aboard) this.shipLead = (((me.x - s.x1) * dx + (me.z - s.z1) * dz) / (dx * dx + dz * dz)) * s.duration - (past ?? 0);
    s.t = Math.max(0, Math.min(s.duration, (past ?? 0) + this.shipLead));
    const k = s.t / s.duration;
    for (const p of players) if (p.air === 'ship' && p !== me) { p.x = s.x1 + dx * k; p.z = s.z1 + dz * k; }
    return s;
  }

  private composeSelf(p: PlayerView): PlayerView {
    const me = this.me ??= { ...p };
    Object.assign(me, p);
    if (!p.alive) return me;
    const a = Math.min(1, this.alpha);
    copyMove(me, this.predictor.state);
    me.x = this.predictor.renderX(a);
    me.z = this.predictor.renderZ(a);
    me.y = this.predictor.renderY(a);
    if (this.aim !== null) me.aim = this.aim;
    return me;
  }
}
