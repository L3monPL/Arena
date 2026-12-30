import type { Point } from './nav';
import { dist, type BotCtx } from './state';

const LOOKAHEAD = 7;

/** Idzie do celu; true, gdy dotarł. */
export function travel({ w, nav, p, m, cmd }: BotCtx, to: Point): boolean {
  if (dist(p, to) < 0.6) return true;
  if ((!m.pathTo || dist(m.pathTo, to) > 2 || m.path.length === 0) && w.time >= m.repathAt) {
    const r = nav.findPath(p, to);
    if (r === null) {
      m.repathAt = w.time + 1;
      m.path = [];
      if (m.goal?.loot != null) m.avoid.set(m.goal.loot, w.time + 20);
      m.goal = null;
      return false;
    }
    if (r !== 'busy') {
      m.path = r;
      m.pathI = 0;
      m.pathTo = { x: to.x, z: to.z };
      m.repathAt = w.time + 0.5;
    }
  }
  const last = m.path.length - 1;
  if (last < 0) return false;
  // Skracanie łamanej: najdalszy punkt osiągalny po prostej.
  if ((w.tick + m.phase) % 4 === 0)
    for (let i = Math.min(last, m.pathI + LOOKAHEAD); i > m.pathI; i--)
      if (nav.clearLine(p, m.path[i])) { m.pathI = i; break; }
  if (dist(p, m.path[m.pathI]) < 0.55) {
    if (m.pathI >= last) { m.path = []; m.pathTo = null; return true; }
    m.pathI++;
  }
  steer(cmd, m.path[m.pathI].x - p.x, m.path[m.pathI].z - p.z);
  return false;
}

export function steer(cmd: { mx: number; mz: number }, x: number, z: number): void {
  const l = Math.hypot(x, z);
  cmd.mx = l > 1e-6 ? x / l : 0;
  cmd.mz = l > 1e-6 ? z / l : 0;
}

/** Ruch bez ścieżki (walka, unikanie): skręca, gdy przed nosem jest przeszkoda. */
export function steerFree({ nav, p, m, cmd }: BotCtx, x: number, z: number): void {
  const base = Math.atan2(z, x);
  for (const turn of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2]) {
    const a = base + turn * m.strafe, dx = Math.cos(a), dz = Math.sin(a);
    if (!nav.walkable(p.x + dx * 1.4, p.z + dz * 1.4)) continue;
    if (Math.abs(turn) > 1) m.strafe = m.strafe === 1 ? -1 : 1;
    cmd.mx = dx;
    cmd.mz = dz;
    return;
  }
  cmd.mx = Math.cos(base);
  cmd.mz = Math.sin(base);
}

/** Gdy bot chce iść, a stoi, na chwilę rusza w losową stronę i liczy drogę od nowa. */
export function unstick({ w, p, m, cmd }: BotCtx): void {
  if (w.time < m.unstickUntil) { cmd.mx = m.unstick.x; cmd.mz = m.unstick.z; return; }
  if (Math.hypot(cmd.mx, cmd.mz) < 0.5) { m.checkAt = w.time + 0.8; m.check = { x: p.x, z: p.z }; return; }
  if (w.time < m.checkAt) return;
  if (dist(p, m.check) < 0.5) {
    const a = m.rng.range(-Math.PI, Math.PI);
    m.unstick = { x: Math.cos(a), z: Math.sin(a) };
    m.unstickUntil = w.time + 0.4;
    m.path = [];
    m.pathTo = null;
    m.repathAt = 0;
  }
  m.checkAt = w.time + 0.8;
  m.check = { x: p.x, z: p.z };
}
