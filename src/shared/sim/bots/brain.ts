import { TICK_DT, WEAPONS } from '../../config';
import type { InputCmd } from '../../types';
import { idleCmd } from '../input';
import type { Player, World } from '../world';
import { ambush, carryBlade } from './blade';
import { bestLoot, coverPoint, roamPoint, weakestSlot } from './goals';
import { chooseWeapon, fightMove, pushAway, raiseBubble, shoot, turnTo } from './gunplay';
import { dropCommand } from './landing';
import type { NavGrid } from './nav';
import { heardNoise, look } from './senses';
import { dist, resetMind, type BotCtx, type BotMind, type BotMode } from './state';
import { canHeal, dashLeaves, inArea, mustRun, pointIn, safeArea, shelter } from './storm';
import { isCautious, wantsHunt } from './temper';
import { travel, unstick } from './travel';

const LOOK_EVERY = 3;
const THINK_EVERY = 6;
const FLEE_MAX = 6;
/** Tak długo opłaca się biec na spotkanie lądującego. */
const LANDER_MEMORY = 4;

function setMode(c: BotCtx, mode: BotMode): void {
  const { w, m } = c;
  if (m.mode === mode) return;
  m.mode = mode;
  m.modeSince = w.time;
  m.goal = null;
}

function wantsFlee(c: BotCtx): boolean {
  const { w, p, m } = c;
  if (w.time - m.seen.at > 3) return false;
  // Ucieczka nie może trwać w nieskończoność.
  if (m.mode === 'flee') return w.time - m.modeSince < FLEE_MAX && p.hp < 65;
  const foe = m.target ? w.players.get(m.target) : undefined;
  // Przy jednym życiu przegrywaną walkę lepiej przerwać wcześniej.
  if (isCautious(c) && p.hp < 45 + 25 * m.skill && (foe?.hp ?? 100) > p.hp - 10 && w.time - m.modeSince > 0.5) return true;
  return p.medkits > 0 && p.hp < 28 + 14 * m.skill && (foe?.hp ?? 100) > 25 && w.time - m.modeSince > 1.5;
}

function think(c: BotCtx): void {
  const { w, p, m } = c;
  const sinceSeen = w.time - m.seen.at;
  if (mustRun(c)) {
    setMode(c, 'storm');
    m.goal = shelter(c);
    return;
  }
  const area = safeArea(c);
  if (m.goal && !inArea(area, m.goal)) m.goal = null;
  if (wantsFlee(c)) {
    setMode(c, 'flee');
    m.goal ??= bestLoot(c, true) ?? coverPoint(c) ?? (area && pointIn(c, area));
    return;
  }
  if (m.visible) {
    setMode(c, 'fight');
    return;
  }
  if (sinceSeen < 4 && p.hp > 40 && inArea(area, m.seen) && (wantsHunt(c) || ambush(c))) {
    setMode(c, 'hunt');
    m.goal = { x: m.seen.x, z: m.seen.z, loot: null };
    return;
  }
  if (m.lander && w.time - m.lander.at < LANDER_MEMORY && inArea(area, m.lander) && dist(p, m.lander) > 3 && wantsHunt(c)) {
    setMode(c, 'hunt');
    m.goal = { x: m.lander.x, z: m.lander.z, loot: null };
    return;
  }
  const loot = bestLoot(c), heard = p.hp > 55 ? heardNoise(c) : null;
  // Hałas za krawędzią koła nikogo nie obchodzi.
  const noise = heard && inArea(area, heard) && wantsHunt(c) ? heard : null;
  // Uzbrojony bot woli strzelaninę od dalekiego łupu.
  if (noise && (p.slots[1] || !loot || dist(p, loot) > 14)) {
    setMode(c, 'hunt');
    m.goal = { ...noise, loot: null };
    return;
  }
  if (loot) {
    setMode(c, 'loot');
    m.goal = loot;
    return;
  }
  setMode(c, 'hunt');
  m.goal ??= roamPoint(c);
}

function walkToGoal(c: BotCtx): void {
  const { w, p, m, cmd } = c;
  if (!m.goal) return;
  const { loot } = m.goal;
  if (loot !== null && p.nearbyLoot === loot) {
    // E oddaje trzymaną broń, więc najpierw bierze do ręki najsłabszą
    cmd.slot = weakestSlot(p);
    cmd.interact = true;
  }
  if (!travel(c, m.goal)) return;
  // Doszedł, a łup nadal leży: nie jest mu potrzebny, więc nie wraca do niego od razu.
  if (loot !== null) m.avoid.set(loot, w.time + 8);
  m.goal = null;
}

function calmActions(c: BotCtx): void {
  const { w, p, m, cmd } = c;
  const s = p.slots[p.activeSlot] ?? p.slots[0];
  // Burza rani co sekundę, ale nikt tu nie strzela, więc nie przerywa leczenia.
  const calm = w.time - m.seen.at > 0.7 && (w.time - p.hurtAt > 0.8 || (w.zone !== null && p.hurtBy === null));
  if (calm && p.medkits > 0 && p.hp <= (p.healT > 0 ? 95 : 60) && canHeal(c)) { cmd.heal = true; return; }
  if (w.time - m.seen.at > 1 && p.reloadT <= 0 && s.mag <= WEAPONS[s.weapon].mag * 0.6) cmd.reload = true;
}

function act(c: BotCtx): void {
  const { w, p, m, cmd } = c;
  const foeDist = dist(p, m.seen);
  if (m.visible) chooseWeapon(c, foeDist);
  else { calmActions(c); carryBlade(c, foeDist); }

  if (m.mode === 'fight') fightMove(c);
  else walkToGoal(c);
  if (m.mode === 'flee' && m.visible && p.dashCd <= 0 && foeDist < 12 && p.dashT <= 0) cmd.dash = m.rng.chance(0.1);
  if (m.mode === 'storm' && w.zone && !inArea(w.zone, p) && p.healT <= 0 && p.dashCd <= 0) cmd.dash = m.rng.chance(0.1);
  raiseBubble(c);
  pushAway(c);
  unstick(c);
  // Na końcu, bo dopiero tu znany jest ostateczny kierunek.
  if (cmd.dash && dashLeaves(c)) cmd.dash = false;

  // Strzały uciekającego tylko podtrzymywałyby pościg.
  if (m.visible && !(m.mode === 'flee' && isCautious(c) && foeDist > 6)) shoot(c, TICK_DT);
  else if (Math.hypot(cmd.mx, cmd.mz) > 0.1) turnTo(c, Math.atan2(cmd.mz, cmd.mx), TICK_DT, 5);
  else turnTo(c, m.aim, TICK_DT, 5);
}

/** Spokojny spacer w poczekalni, żeby gracz nie zastał nieruchomych postaci. */
function stroll(c: BotCtx): void {
  const { p, m, cmd } = c;
  setMode(c, 'stroll');
  m.goal ??= pointIn(c, { x: p.x, z: p.z, r: 10 });
  walkToGoal(c);
  cmd.mx *= 0.5;
  cmd.mz *= 0.5;
  if (Math.hypot(cmd.mx, cmd.mz) > 0.1) turnTo(c, Math.atan2(cmd.mz, cmd.mx), TICK_DT, 3);
}

/** Jeden tick bota: zwraca zwykłą komendę wejścia, taką jak od człowieka. */
export function botCommand(w: World, nav: NavGrid, p: Player, m: BotMind): InputCmd {
  const cmd = idleCmd();
  cmd.seq = m.seq++;
  cmd.aim = m.aim;
  const c: BotCtx = { w, nav, p, m, cmd };
  if (p.alive && w.phase === 'waiting') { stroll(c); return cmd; }
  if (!p.alive || w.phase !== 'playing') {
    if (m.seen.at > 0 || m.goal) resetMind(m);
    return cmd;
  }
  if (m.mode === 'stroll') resetMind(m);
  if (p.air !== 'ground') { dropCommand(c); return cmd; }
  m.drop = null;
  if (m.target && !w.players.get(m.target)?.alive) { m.target = null; m.visible = false; m.seen.at = -99; }
  if ((w.tick + m.phase) % LOOK_EVERY === 0) look(c);
  if ((w.tick + m.phase) % THINK_EVERY === 0) think(c);
  act(c);
  return cmd;
}
