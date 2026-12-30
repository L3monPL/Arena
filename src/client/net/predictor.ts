import { PLAYER, TICK_DT } from '../../shared/config';
import { stepAir } from '../../shared/drop';
import { crateBody, stepMovement } from '../../shared/movement';
import type { CrateView, GameMap, InputCmd, MatchPhase, MoveState, Obstacle, PlayerView, SelfView, ShipView, Snapshot, WeaponId } from '../../shared/types';
import { speedMultiplier } from '../../shared/sim/speed';

interface Pending { cmd: InputCmd; after: MoveState }

const MAX_PENDING = 90;
/** Różnice poniżej tych progów pochodzą z zaokrągleń w protokole. */
const POS_EPS = 0.01, VEL_EPS = 0.05, TIME_EPS = 0.005;
/** Większy skok to nowy mecz, a nie błąd predykcji. */
const TELEPORT = 4;
const SMOOTH_RATE = 14;

/** Każda zmiana fazy poza końcem meczu ustawia graczy na nowych punktach. */
export const repositioned = (from: MatchPhase, to: MatchPhase): boolean => from !== to && to !== 'ended';
export const emptyMove = (): MoveState => ({ x: 0, z: 0, vx: 0, vz: 0, dashT: 0, dashCd: 0, dashDx: 0, dashDz: 0, air: 'ground', y: 0, vy: 0, fuel: 0 });
export function copyMove(to: MoveState, from: MoveState): void {
  to.x = from.x; to.z = from.z; to.vx = from.vx; to.vz = from.vz;
  to.dashT = from.dashT; to.dashCd = from.dashCd; to.dashDx = from.dashDx; to.dashDz = from.dashDz;
  to.air = from.air; to.y = from.y; to.vy = from.vy; to.fuel = from.fuel;
}
function close(a: MoveState, b: MoveState): boolean {
  return Math.abs(a.x - b.x) < POS_EPS && Math.abs(a.z - b.z) < POS_EPS
    && Math.abs(a.vx - b.vx) < VEL_EPS && Math.abs(a.vz - b.vz) < VEL_EPS
    && Math.abs(a.dashT - b.dashT) < TIME_EPS && Math.abs(a.dashCd - b.dashCd) < TIME_EPS
    && a.air === b.air && Math.abs(a.y - b.y) < POS_EPS && Math.abs(a.vy - b.vy) < VEL_EPS && Math.abs(a.fuel - b.fuel) < TIME_EPS;
}

/** Natychmiastowy ruch własnej postaci, uzgadniany z serwerem po lastSeq. */
export class Predictor {
  readonly state = emptyMove();
  private readonly prev = emptyMove();
  private pending: Pending[] = [];
  private spare: Pending[] = [];
  private crates: Obstacle[] = [];
  private crateIds = '';
  private player: PlayerView | null = null;
  private self: SelfView | null = null;
  private frozen = true;
  private phase: MatchPhase | null = null;
  private weapon: WeaponId = 'blaster';
  private healing = false;
  /** Pozostała korekta obrazu po uzgodnieniu. */
  private offX = 0;
  private offZ = 0;
  private offY = 0;
  /** Prom przesunięty do chwili ostatniej lokalnej komendy; null poza lotem. */
  private ship: ShipView | null = null;

  constructor(private readonly map: GameMap) {}

  get pendingCount(): number { return this.pending.length; }

  /** Jeden tick lokalnego ruchu. Komenda nie może być potem zmieniana. */
  step(cmd: InputCmd): void {
    copyMove(this.prev, this.state);
    // Martwy nie idzie, ale komendy pamiętamy: część z nich serwer zużyje już w nowym meczu
    if (!this.frozen) this.apply(cmd);
    const p = this.pending.length >= MAX_PENDING ? this.pending.shift()! : this.spare.pop() ?? { cmd, after: emptyMove() };
    p.cmd = cmd;
    copyMove(p.after, this.state);
    this.pending.push(p);
  }

  /** alpha: ułamek ticku od ostatniego kroku, do odczytu bieżącej pozycji na ekranie. */
  reconcile(snap: Snapshot, selfId: string, alpha: number): void {
    const me = snap.players.find((p) => p.id === selfId) ?? null;
    this.self = snap.self;
    this.player = me;
    if (!me || !snap.self) { this.frozen = true; return; }
    this.setCrates(snap.crates);
    // Nowy punkt startu bywa blisko starego, więc sama odległość nie odróżni go od błędu predykcji
    const moved = this.phase !== null && repositioned(this.phase, snap.phase);
    this.phase = snap.phase;
    const wasFrozen = this.frozen;
    this.frozen = !me.alive;

    const lastSeq = snap.self.lastSeq;
    let acked: Pending | null = null;
    while (this.pending.length > 0 && this.pending[0]!.cmd.seq <= lastSeq) {
      acked = this.pending.shift()!;
      this.spare.push(acked);
    }
    this.weapon = me.weapon;
    this.healing = me.healing;
    if (this.frozen) { this.snapTo(me); return; }
    if (!wasFrozen && acked && acked.cmd.seq === lastSeq && close(acked.after, me)) {
      // Broń i leczenie po niepotwierdzonych komendach, bez ponownego liczenia ruchu
      for (const p of this.pending) if (p.after.air === 'ground') this.applyActions(p.cmd, p.after.dashT > 0);
      return;
    }

    const beforeX = this.renderX(alpha), beforeZ = this.renderZ(alpha), beforeY = this.renderY(alpha);
    this.ship = snap.ship && { ...snap.ship };
    copyMove(this.state, me);
    copyMove(this.prev, me);
    for (const p of this.pending) {
      copyMove(this.prev, this.state);
      this.apply(p.cmd);
      copyMove(p.after, this.state);
    }
    this.offX = 0; this.offZ = 0; this.offY = 0;
    const dx = beforeX - this.renderX(alpha), dy = beforeY - this.renderY(alpha), dz = beforeZ - this.renderZ(alpha);
    // Z wysokością: w uśpionej karcie korekta spadania zbierałaby się aż do wysokości promu
    if (!wasFrozen && !moved && dx * dx + dy * dy + dz * dz < TELEPORT * TELEPORT) { this.offX = dx; this.offZ = dz; this.offY = dy; }
  }

  /** Wygaszanie korekty, co klatkę. */
  smooth(dt: number): void {
    const k = Math.exp(-SMOOTH_RATE * dt);
    this.offX *= k; this.offZ *= k; this.offY *= k;
  }

  renderX(alpha: number): number { return this.prev.x + (this.state.x - this.prev.x) * alpha + this.offX; }
  renderZ(alpha: number): number { return this.prev.z + (this.state.z - this.prev.z) * alpha + this.offZ; }

  renderY(alpha: number): number { return Math.max(0, this.prev.y + (this.state.y - this.prev.y) * alpha + this.offY); }

  private snapTo(m: MoveState): void {
    copyMove(this.state, m);
    copyMove(this.prev, m);
    this.offX = 0; this.offZ = 0; this.offY = 0;
  }

  /** Kolejność jak w symulacji: ruch liczy się ze stanem sprzed akcji z tej samej komendy. */
  private apply(cmd: InputCmd): void {
    if (this.ship) this.ship.t = Math.min(this.ship.duration, this.ship.t + TICK_DT);
    if (this.state.air !== 'ground') { stepAir(this.state, cmd, TICK_DT, this.map, this.ship, this.crates); return; }
    const mul = speedMultiplier({ weapon: this.weapon, healing: this.healing, boosted: this.player?.boosted ?? false });
    stepMovement(this.state, cmd, mul, TICK_DT, this.map, this.crates);
    this.applyActions(cmd, this.state.dashT > 0);
  }

  private applyActions(cmd: InputCmd, dashing: boolean): void {
    const slot = cmd.slot === -1 ? null : this.self?.slots[cmd.slot];
    if (slot) this.weapon = slot.weapon;
    this.healing = cmd.heal && !cmd.fire && !dashing
      && (this.self?.medkits ?? 0) > 0 && (this.player?.hp ?? 0) < PLAYER.maxHp;
  }

  private setCrates(crates: CrateView[]): void {
    let ids = '';
    for (const c of crates) ids += `${c.id},`;
    if (ids === this.crateIds) return;
    this.crateIds = ids;
    this.crates = crates.map((c) => crateBody(c.id, c.x, c.z));
  }
}
