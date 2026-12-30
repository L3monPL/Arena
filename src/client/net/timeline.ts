import { TICK_DT, TICK_RATE } from '../../shared/config';
import type { GameEvent, PlayerView, Snapshot, ZoneView } from '../../shared/types';
import { copyMove, repositioned } from './predictor';

interface TimedEvent { tick: number; ev: GameEvent }

const MAX_SNAPS = 40;
const MAX_EVENTS = 2000;
/** Zdarzenia starsze o tyle ticków (karta była uśpiona) nie są odtwarzane. */
const STALE_TICKS = TICK_RATE;
/** Szybciej nie porusza się żaden gracz; większy skok to nowy mecz. */
const MAX_SPEED = 25;
/** Koło burzy zmienia się wolniej; większy skok to nowy mecz. */
const MAX_ZONE_SPEED = 5;

export function lerpAngle(a: number, b: number, k: number): number {
  const d = b - a;
  return a + Math.atan2(Math.sin(d), Math.cos(d)) * k;
}
const lasting = (e: GameEvent): boolean => e.t === 'scores' || e.t === 'matchStart' || e.t === 'matchEnd' || e.t === 'zone';
/** Z wyników liczą się tylko ostatnie; przychodzą co sekundę i wypchnęłyby początek meczu albo etap burzy. */
function compact<T>(items: T[], event: (item: T) => GameEvent): T[] {
  const scores = items.filter((i) => event(i).t === 'scores').at(-1);
  return items.filter((i) => lasting(event(i)) && (event(i).t !== 'scores' || i === scores)).slice(-100);
}

/** Bufor snapshotów i zdarzeń; odtwarza świat w zadanej chwili (tick z ułamkiem). */
export class Timeline {
  private snaps: Snapshot[] = [];
  private queue: TimedEvent[] = [];
  private ready: GameEvent[] = [];
  /** Para snapshotów i ułamek z ostatniego sample(). */
  private from: Snapshot | null = null;
  private to: Snapshot | null = null;
  private k = 0;
  private readonly ownBullets = new Set<number>();
  private readonly pool = new Map<string, PlayerView>();

  constructor(private readonly selfId: string) {}

  /** Starszy snapshot z pary ostatniego sample(). */
  get seen(): Snapshot | null { return this.from; }
  get latest(): Snapshot | null { return this.snaps[this.snaps.length - 1] ?? null; }

  push(snap: Snapshot, events: GameEvent[]): void {
    const last = this.latest;
    if (last && snap.tick <= last.tick) return;
    this.snaps.push(snap);
    if (this.snaps.length > MAX_SNAPS) this.snaps.shift();
    for (const ev of events) {
      if (this.isOwn(ev)) this.ready.push(ev);
      else this.queue.push({ tick: snap.tick, ev });
    }
    // Uśpiona karta dostaje zdarzenia, ale ich nie rysuje
    if (this.queue.length > MAX_EVENTS) this.queue = compact(this.queue, (e) => e.ev);
    if (this.ready.length > MAX_EVENTS) this.ready = compact(this.ready, (e) => e);
    if (this.pool.size > 64) this.prune(snap);
  }

  /** Wypełnia tablice widoku stanem z chwili tick. Własnego gracza pomija. */
  sample(tick: number, players: PlayerView[]): Snapshot | null {
    while (this.snaps.length > 2 && this.snaps[1]!.tick <= tick) this.snaps.shift();
    this.release(tick);
    let a = this.snaps[0];
    if (!a) return null;
    let b = this.snaps[1] ?? a;
    if (tick >= b.tick) a = b;
    const span = b.tick - a.tick;
    const k = span > 0 ? Math.max(0, Math.min(1, (tick - a.tick) / span)) : 0;
    if (span <= 0) b = a;
    this.from = a; this.to = b; this.k = k;
    const reach = repositioned(a.phase, b.phase) ? 0 : MAX_SPEED * span * TICK_DT;

    players.length = 0;
    for (const p of a.players) {
      if (p.id === this.selfId) continue;
      const out = this.pooled(p);
      if (b !== a) this.blend(out, p, b.players, k, reach);
      players.push(out);
    }
    return a;
  }

  /** Burza z chwili ostatniego sample(), wpisana do out. false = brak burzy. */
  sampleZone(out: ZoneView): boolean {
    const a = this.from, b = this.to, p = a?.zone, n = b?.zone;
    if (!a || !b || !p) return false;
    Object.assign(out, p);
    if (!n || a === b || a.phase !== b.phase) return true;
    const reach = MAX_ZONE_SPEED * (b.tick - a.tick) * TICK_DT;
    if (Math.abs(n.r - p.r) > reach || Math.hypot(n.x - p.x, n.z - p.z) > reach) return true;
    out.x += (n.x - p.x) * this.k; out.z += (n.z - p.z) * this.k; out.r += (n.r - p.r) * this.k;
    // Między etapami licznik zaczyna od nowa, a koło jest ciągłe
    if (n.stage === p.stage && n.shrinking === p.shrinking) out.timeLeft += (n.timeLeft - p.timeLeft) * this.k;
    return true;
  }

  /** Czas lotu promu z chwili ostatniego sample(); null = nie ma promu. */
  shipTime(): number | null {
    const s = this.from?.ship, n = this.to?.ship;
    return s ? s.t + (n ? Math.max(0, n.t - s.t) * this.k : 0) : null;
  }

  drain(): GameEvent[] {
    const out = this.ready;
    if (out.length > 0) this.ready = [];
    return out;
  }

  private release(tick: number): void {
    let n = 0;
    for (const { tick: t, ev } of this.queue) {
      if (t > tick) break;
      if (tick - t < STALE_TICKS || lasting(ev)) this.ready.push(ev);
      n++;
    }
    if (n > 0) this.queue.splice(0, n);
  }

  /** Własne akcje i trafienia pokazujemy od razu, razem z końcem lotu własnych pocisków. */
  private isOwn(ev: GameEvent): boolean {
    const me = this.selfId;
    switch (ev.t) {
      case 'shot':
        if (ev.by !== me) return false;
        if (this.ownBullets.size > 500) this.ownBullets.clear();
        for (const b of ev.bullets) this.ownBullets.add(b.id);
        return true;
      case 'impact': case 'deflect': return this.ownBullets.delete(ev.bullet);
      case 'reflect':
        // Zawrócony własny pocisk: jego dalszy lot też pokazujemy bez opóźnienia
        if (!this.ownBullets.delete(ev.bullet)) return false;
        this.ownBullets.add(ev.id);
        return true;
      case 'hit': case 'kill': return ev.by === me || ev.target === me;
      case 'stormHit': return ev.target === me;
      case 'spawn': return ev.id === me;
      case 'swing': case 'wave': case 'bubble': case 'pickup': case 'reload': case 'dryFire': case 'heal': case 'dash': case 'jump': case 'land': return ev.by === me;
      default: return false;
    }
  }

  private pooled(p: PlayerView): PlayerView {
    let out = this.pool.get(p.id);
    if (out) Object.assign(out, p); else this.pool.set(p.id, out = { ...p });
    return out;
  }

  private blend(out: PlayerView, p: PlayerView, next: PlayerView[], k: number, reach: number): void {
    for (const n of next) {
      if (n.id !== p.id) continue;
      if (n.alive !== p.alive || Math.hypot(n.x - p.x, n.z - p.z) > reach) return;
      copyMove(out, p);
      out.x += (n.x - p.x) * k; out.z += (n.z - p.z) * k;
      out.y += (n.y - p.y) * k; out.vy += (n.vy - p.vy) * k; out.fuel += (n.fuel - p.fuel) * k;
      out.vx += (n.vx - p.vx) * k; out.vz += (n.vz - p.vz) * k;
      out.aim = lerpAngle(p.aim, n.aim, k);
      return;
    }
  }

  private prune(snap: Snapshot): void {
    for (const id of this.pool.keys()) if (!snap.players.some((p) => p.id === id)) this.pool.delete(id);
  }
}
