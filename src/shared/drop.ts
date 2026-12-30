import { DROP, PLAYER } from './config';
import type { GameMap, InputCmd, MoveState, Obstacle, ShipView } from './types';
import { pushOut } from './movement';
import { obstaclesNear } from './nearby';

/** Tolerancja wysokości i czasu: protokół zaokrągla liczby do trzech miejsc. */
const EPS = 1e-3;

/** Pozycja i prędkość promu. */
export function shipAt(s: ShipView): { x: number; z: number; vx: number; vz: number } {
  const k = Math.max(0, Math.min(1, s.t / s.duration));
  const vx = (s.x2 - s.x1) / s.duration, vz = (s.z2 - s.z1) / s.duration;
  return { x: s.x1 + (s.x2 - s.x1) * k, z: s.z1 + (s.z2 - s.z1) * k, vx, vz };
}
export const doorsOpen = (s: ShipView): boolean => s.t >= DROP.doorsAfter - EPS;
export const flightOver = (s: ShipView): boolean => s.t >= s.duration - EPS;

/** Wsiada do promu. */
export function board(m: MoveState, s: ShipView): void {
  Object.assign(m, shipAt(s), { air: 'ship', y: DROP.shipY, vy: 0, fuel: 1, dashT: 0, dashCd: 0 } satisfies Partial<MoveState>);
}
/** Skok zachowuje pęd promu. */
export function leaveShip(m: MoveState): void { m.air = 'fall'; m.vy = 0; }

const approach = (v: number, to: number, by: number): number => v < to ? Math.min(to, v + by) : Math.max(to, v - by);

/** Najdalsze zejście z dachu i gęstość jego szukania. */
const EXIT_MAX = 20, EXIT_STEP = 0.4, EXIT_DIRS = 16;

/** Najwyższy dach dotykany z góry w punkcie (x, z), między wysokościami lo i hi; -1 = brak. */
function roofAt(x: number, z: number, lo: number, hi: number, map: GameMap, extra: readonly Obstacle[]): number {
  let top = -1;
  for (const list of [obstaclesNear(map, x, z), extra]) for (const o of list)
    if (o.height > top && o.height >= lo && o.height <= hi && pushOut(x, z, PLAYER.radius, o)) top = o.height;
  return top;
}

/**
 * Najkrótsza prosta z dachu na wolną ziemię, bez wchodzenia na wyższe bryły. Sam kierunek do krawędzi nie wystarcza:
 * między stykającymi się budynkami gracz krążyłby w powietrzu bez końca.
 */
function roofExit(m: MoveState, top: number, map: GameMap, extra: readonly Obstacle[]): { dx: number; dz: number } {
  const lim = map.half - PLAYER.radius, blocked = new Set<number>();
  for (let d = EXIT_STEP; d < EXIT_MAX && blocked.size < EXIT_DIRS; d += EXIT_STEP)
    for (let i = 0; i < EXIT_DIRS; i++) {
      if (blocked.has(i)) continue;
      const a = (i / EXIT_DIRS) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), x = m.x + dx * d, z = m.z + dz * d;
      if (Math.max(Math.abs(x), Math.abs(z)) > lim || roofAt(x, z, top + EPS, Infinity, map, extra) >= 0) blocked.add(i);
      else if (roofAt(x, z, 0, top + EPS, map, extra) < 0) return { dx, dz };
    }
  const l = Math.hypot(m.x, m.z) || 1;
  return { dx: -m.x / l, dz: -m.z / l };
}

/**
 * Krok w powietrzu, deterministyczny; wspólny dla symulacji i predykcji klienta. ship = stan promu w tym ticku.
 * Zwraca true w ticku, w którym gracz dotknął ziemi.
 */
export function stepAir(m: MoveState, input: InputCmd, dt: number, map: GameMap, ship: ShipView | null, extra: readonly Obstacle[] = []): boolean {
  if (m.air === 'ship') {
    if (ship) { const s = shipAt(ship); m.x = s.x; m.z = s.z; m.vx = s.vx; m.vz = s.vz; }
    if (!ship || (input.dash && doorsOpen(ship)) || flightOver(ship)) leaveShip(m);
    return false;
  }
  const lim = map.half - PLAYER.radius, clamp = (v: number): number => Math.max(-lim, Math.min(lim, v));
  // Zjazd z dachu: vy = 0, a (vx, vz) to kierunek wybrany przy zetknięciu. Bez sterowania, bo inaczej dałoby się tu przeczekać mecz.
  if (m.vy === 0 && roofAt(m.x, m.z, m.y - EPS, m.y + EPS, map, extra) >= 0) {
    m.x = clamp(m.x + m.vx * dt); m.z = clamp(m.z + m.vz * dt);
    if (roofAt(m.x, m.z, m.y - EPS, m.y + EPS, map, extra) >= 0) return false;
    // Od razu poniżej krawędzi, żeby ściana nie wpuściła gracza z powrotem
    m.vy = -DROP.landSpeed; m.y += m.vy * dt;
    return touchDown(m);
  }
  let ix = Number.isFinite(input.mx) ? input.mx : 0, iz = Number.isFinite(input.mz) ? input.mz : 0;
  const len = Math.hypot(ix, iz);
  if (len > 1) { ix /= len; iz /= len; }
  const jet = input.jet && m.fuel > 0;
  if (jet) m.fuel = Math.max(0, m.fuel - dt / DROP.fuelTime);
  const sp = jet ? DROP.jetSteerSpeed : DROP.steerSpeed, tx = ix * sp - m.vx, tz = iz * sp - m.vz;
  const dv = Math.hypot(tx, tz), max = DROP.steerAccel * dt, k = dv > max ? max / dv : 1;
  m.vx += tx * k; m.vz += tz * k;
  const free = jet ? DROP.jetFallSpeed : DROP.fallSpeed;
  m.vy = approach(m.vy, -(m.y < DROP.brakeY ? Math.min(DROP.landSpeed, free) : free), DROP.jetAccel * dt);
  m.x = clamp(m.x + m.vx * dt); m.z = clamp(m.z + m.vz * dt);
  // Poniżej dachu bryła jest ścianą
  const near = [obstaclesNear(map, m.x, m.z), extra];
  for (let pass = 0; pass < 2; pass++) for (const list of near) for (const o of list) {
    const p = m.y < o.height - EPS ? pushOut(m.x, m.z, PLAYER.radius, o) : null;
    if (p) { m.x = clamp(p.x); m.z = clamp(p.z); }
  }
  const y = m.y + m.vy * dt, top = roofAt(m.x, m.z, y, m.y + EPS, map, extra);
  if (top > 0) {
    const e = roofExit(m, top, map, extra);
    m.y = top; m.vy = 0; m.vx = e.dx * DROP.roofSlide; m.vz = e.dz * DROP.roofSlide;
    return false;
  }
  m.y = y;
  return touchDown(m);
}

function touchDown(m: MoveState): boolean {
  if (m.y > 0) return false;
  m.air = 'ground'; m.y = 0; m.vy = 0; m.dashT = 0; m.dashCd = 0;
  return true;
}
