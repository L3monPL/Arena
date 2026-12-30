import { TICK_RATE } from '../config';
import type { InputCmd } from '../types';

const MAX_QUEUE = 6;
const MAX_AIM_DIST = 100;
/** Okno, w którym sprawdzamy, czy kolejka stale zalega (zator po zacięciu sieci). */
const BACKLOG_WINDOW = 45;
/** Po tylu tickach bez komend (ok. 1 s) gracz staje: karta w tle nie może biec i strzelać bez końca. */
const SILENCE_LIMIT = TICK_RATE;

/** press = nowe naciśnięcie spustu; osobno, bo scalanie komend nie może go zgubić. */
export interface QueuedCmd { cmd: InputCmd; press: boolean }
export interface CommandQueue {
  items: QueuedCmd[];
  last: InputCmd;
  /** Ostatnia zużyta i ostatnia przyjęta komenda. */
  lastSeq: number;
  pushedSeq: number;
  pushedFire: boolean;
  minDepth: number;
  window: number;
  /** Kolejne ticki bez nowej komendy. */
  silent: number;
}

export const idleCmd = (): InputCmd => ({
  seq: -1, mx: 0, mz: 0, aim: 0, aimDist: 0, fire: false, heal: false, reload: false,
  interact: false, dash: false, bubble: false, wave: false, jet: false, slot: -1,
});

export const createQueue = (): CommandQueue =>
  ({ items: [], last: idleCmd(), lastSeq: -1, pushedSeq: -1, pushedFire: false, minDepth: MAX_QUEUE, window: 0, silent: 0 });

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Komenda pochodzi z sieci, więc typ wejścia to unknown. null = odrzucona. */
export function sanitizeCmd(raw: unknown): InputCmd | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const c = raw as Partial<Record<keyof InputCmd, unknown>>;
  if (!Number.isSafeInteger(c.seq) || !finite(c.seq) || c.seq < 0) return null;
  if (!finite(c.mx) || !finite(c.mz) || !finite(c.aim) || !finite(c.aimDist)) return null;
  // Najpierw przycięcie osi: hypot z ogromnych liczb dałby Infinity.
  let mx = Math.max(-1, Math.min(1, c.mx)), mz = Math.max(-1, Math.min(1, c.mz));
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  return {
    seq: c.seq, mx, mz,
    aim: Math.abs(c.aim) <= Math.PI ? c.aim : Math.atan2(Math.sin(c.aim), Math.cos(c.aim)),
    aimDist: Math.max(0, Math.min(MAX_AIM_DIST, c.aimDist)),
    fire: c.fire === true, heal: c.heal === true, reload: c.reload === true, interact: c.interact === true,
    dash: c.dash === true, bubble: c.bubble === true, wave: c.wave === true, jet: c.jet === true,
    slot: c.slot === 0 || c.slot === 1 || c.slot === 2 || c.slot === 3 ? c.slot : -1,
  };
}

function dropOldest(q: CommandQueue): void {
  const old = q.items.shift(), next = q.items[0];
  if (!old || !next) return;
  next.press ||= old.press;
  const a = old.cmd, b = next.cmd;
  b.reload ||= a.reload; b.interact ||= a.interact; b.dash ||= a.dash; b.bubble ||= a.bubble; b.wave ||= a.wave;
  if (b.slot === -1) b.slot = a.slot;
}

export function enqueue(q: CommandQueue, raw: unknown): void {
  const cmd = sanitizeCmd(raw);
  // Powtórzone lub cofnięte seq to duplikat albo próba odtworzenia.
  if (!cmd || cmd.seq <= q.pushedSeq) return;
  q.items.push({ cmd, press: cmd.fire && !q.pushedFire });
  q.pushedSeq = cmd.seq;
  q.pushedFire = cmd.fire;
  if (q.items.length > MAX_QUEUE) dropOldest(q);
}

/** Dokładnie jedna komenda na tick, więc zalewanie nie przyspiesza gracza. */
export function dequeue(q: CommandQueue): QueuedCmd {
  const item = q.items.shift();
  q.minDepth = Math.min(q.minDepth, q.items.length);
  if (++q.window >= BACKLOG_WINDOW) {
    // Stały zapas >= 2 komend to czyste opóźnienie; skracamy je po jednej.
    if (q.minDepth >= 2) dropOldest(q);
    q.window = 0;
    q.minDepth = MAX_QUEUE;
  }
  if (!item) {
    if (++q.silent === SILENCE_LIMIT) q.last = { ...q.last, mx: 0, mz: 0, fire: false, heal: false, jet: false };
    return { cmd: q.last, press: false };
  }
  q.silent = 0;
  q.lastSeq = item.cmd.seq;
  q.last = { ...item.cmd, reload: false, interact: false, dash: false, bubble: false, wave: false, jet: false, slot: -1 };
  return item;
}
