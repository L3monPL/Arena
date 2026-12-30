import { DROP, MATCH, TICK_RATE } from '../config';
import { board, flightOver } from '../drop';
import type { ScoreRow, ShipView } from '../types';
import { resetCrates } from './crates';
import { resetLoot } from './loot';
import { spawnPlayer } from './players';
import { aliveCount, type Player, type World } from './world';
import { startZone } from './zone';

const SCORES_EVERY = 1;

/** Najpierw żywi, potem według miejsca; spóźniony widz (martwy bez miejsca) na końcu. */
const placeOrder = (p: Player): number => (p.alive ? 0 : p.place || Infinity);

function ranking(w: World): ScoreRow[] {
  return [...w.players.values()].sort((a, b) => {
    const x = placeOrder(a), y = placeOrder(b);
    return x === y ? b.kills - a.kills : x - y;
  }).map(({ id, name, isBot, kills, place }) => ({ id, name, isBot, kills, place }));
}

function clearShots(w: World): void {
  w.bullets = [];
}

function placeAll(w: World): void {
  // Najpierw wszyscy znikają, żeby stare pozycje nie wpływały na wybór punktów.
  for (const p of w.players.values()) { p.alive = false; p.kills = p.place = 0; }
  for (const p of w.players.values()) spawnPlayer(w, p);
  w.scoresDirty = true;
}

/** Zbieranie graczy, także pierwsza faza gry. Łupu jeszcze nie ma, więc nikt nie pozna go przed startem. */
export function openLobby(w: World): void {
  w.phase = 'waiting';
  w.timeLeft = w.lobby;
  w.winnerId = null;
  w.zone = null;
  w.ship = null;
  w.startCount = 0;
  clearShots(w);
  resetCrates(w);
  w.loot = [];
  placeAll(w);
}

/** Prosta przez całą mapę, w losowym kierunku, blisko środka. */
function planFlight(w: World): ShipView {
  const { half } = w.map, a = w.rng.range(0, Math.PI * 2), off = w.rng.range(-1, 1) * DROP.offCenter * half;
  const dx = Math.cos(a), dz = Math.sin(a), px = -dz * off, pz = dx * off;
  /** Odległość od punktu (px, pz) do brzegu mapy w kierunku znaku s. */
  const edge = (s: number): number => Math.min(...([[px, dx * s], [pz, dz * s]] as const).map(([p, d]) => Math.abs(d) < 1e-6 ? Infinity : (Math.sign(d) * half - p) / d));
  const back = edge(-1), ahead = edge(1), mm = (v: number): number => Math.round(v * 1000) / 1000;
  // Liczby bez zaokrągleń w protokole: krok co 3 ticki to pełne dziesiąte sekundy
  const duration = (Math.round(((back + ahead) / DROP.shipSpeed) * TICK_RATE / 3) * 3) / TICK_RATE;
  return { x1: mm(px - dx * back), z1: mm(pz - dz * back), x2: mm(px + dx * ahead), z2: mm(pz + dz * ahead), t: 0, duration };
}

/** Przesuwa prom przed ruchem graczy; tick po końcu trasy, gdy wszyscy już wyskoczyli, prom znika. */
export function stepShip(w: World, dt: number): void {
  if (!w.ship) return;
  if (flightOver(w.ship)) { w.ship = null; return; }
  w.ship.t = Math.min(w.ship.duration, w.ship.t + dt);
}

function startMatch(w: World): void {
  w.phase = 'playing';
  w.timeLeft = 0;
  w.winnerId = null;
  clearShots(w);
  resetCrates(w);
  resetLoot(w);
  w.events.push({ t: 'matchStart' });
  placeAll(w);
  w.startCount = w.players.size;
  if (w.drop) {
    w.ship = planFlight(w);
    for (const p of w.players.values()) { board(p, w.ship); p.bush = -1; }
  }
  startZone(w);
}

function endMatch(w: World, winnerId: string | null): void {
  w.phase = 'ended';
  w.timeLeft = MATCH.endPause;
  w.winnerId = winnerId;
  clearShots(w);
  w.scoresDirty = true;
  w.events.push({ t: 'matchEnd', winnerId });
}

export function stepMatch(w: World, dt: number): void {
  w.timeLeft = Math.max(0, w.timeLeft - dt);
  if (w.phase === 'ended') {
    if (w.timeLeft <= 0) openLobby(w);
    return;
  }
  if (w.phase !== 'waiting' || w.timeLeft > 0) return;
  if (w.players.size >= 2) startMatch(w);
  else w.timeLeft = w.lobby;
}

/** Gdy nikt nie przeżył, o miejscach poległych w tym ticku decydują zabójstwa, a potem kolejność śmierci. */
function settleTie(w: World): Player | undefined {
  const fallen: Player[] = [];
  for (const e of w.events.slice(w.tickEvents)) {
    const p = e.t === 'kill' ? w.players.get(e.target) : undefined;
    if (p) fallen.push(p);
  }
  fallen.sort((a, b) => b.kills - a.kills || a.place - b.place);
  fallen.forEach((p, i) => { p.place = i + 1; });
  return fallen[0];
}

/** Koniec, gdy żyje najwyżej jeden. Sprawdzane po rozliczeniu całego ticku i po wyjściu gracza. */
export function checkLastAlive(w: World): void {
  if (w.phase !== 'playing' || aliveCount(w) > 1) return;
  const last = [...w.players.values()].find((p) => p.alive) ?? settleTie(w);
  if (last) last.place = 1;
  endMatch(w, last?.id ?? null);
}

export function stepScores(w: World, dt: number): void {
  w.scoresT += dt;
  if (!w.scoresDirty && w.scoresT < SCORES_EVERY) return;
  w.scoresT = 0;
  w.scoresDirty = false;
  w.events.push({ t: 'scores', rows: ranking(w) });
}
