import { WEAPONS } from '../../config';
import type { SlotIndex, WeaponId } from '../../types';
import { GUN_SLOTS } from '../loot';
import { bladeDash, bladeDistance, bladeFits, canSlash, holdsBlade, isMelee, wantsParry } from './blade';
import { WEAPON_RANK } from './goals';
import { angleDiff, dist, type BotCtx } from './state';
import { pullInside } from './storm';
import { engageRange, isCautious, nerves } from './temper';
import { steerFree } from './travel';

/** Dystans, który bot stara się utrzymać. */
const PREFERRED: Record<WeaponId, number> = { blaster: 8.5, scatter: 4, rifle: 13, lance: 16, rotary: 9.5, saber: 1.6 };

export function chooseWeapon({ w, p, m, cmd }: BotCtx, d: number): void {
  if (w.time < m.swapAt) return;
  let want: SlotIndex = 0, best = 0;
  for (const i of GUN_SLOTS) {
    const s = p.slots[i];
    if (!s || (!isMelee(s.weapon) && s.mag + s.reserve <= 0)) continue;
    const fits = isMelee(s.weapon) ? bladeFits(p, d) : s.weapon === 'scatter' ? d < 9.5 : s.weapon === 'lance' ? d > 4 : true;
    // Długie przeładowanie pod ogniem: lepiej dokończyć inną bronią.
    const caught = m.visible && !isMelee(s.weapon) && s.mag === 0 && d < 9 && p.slots[0].mag > 1;
    if (!fits || caught) continue;
    // Miecz i rozpraszacz wygrywają tylko z bliska, a trzymana broń ma pierwszeństwo, żeby bot nie żonglował
    const score = WEAPON_RANK[s.weapon] + (isMelee(s.weapon) || (s.weapon === 'scatter' && d < 6) ? 3 : 0) + (i === p.activeSlot ? 0.5 : 0);
    if (score > best) { best = score; want = i; }
  }
  if (want === p.activeSlot) return;
  cmd.slot = want;
  m.swapAt = w.time + 1.2;
}

/** Bańka po pierwszym trafieniu od widocznego wroga, zanim dolecą następne. */
export function raiseBubble({ w, p, m, cmd }: BotCtx): void {
  if (p.bubbleCd <= 0 && m.visible && p.hurtBy !== null && w.time - p.hurtAt < 0.3) cmd.bubble = m.rng.chance(0.03 + 0.12 * m.skill);
}

/** Fala na wroga, który podszedł za blisko: najchętniej na miecz, a z mieczem w ręku tylko w opałach. */
export function pushAway({ w, p, m, cmd }: BotCtx): void {
  const d = dist(p, m.seen);
  if (p.waveCd > 0 || !m.visible || d > 4 || Math.abs(angleDiff(Math.atan2(m.seen.z - p.z, m.seen.x - p.x), p.aim)) > 0.5) return;
  const foe = m.target ? w.players.get(m.target) : undefined, armed = foe?.slots[foe.activeSlot]?.weapon === 'saber';
  if (holdsBlade(p) ? p.hp > 40 : !armed && w.time - p.hurtAt > 0.5) return;
  cmd.wave = m.rng.chance(0.02 + 0.1 * m.skill);
}

/** Obraca broń w stronę punktu z ograniczoną prędkością, jak ręka na myszce. */
export function turnTo({ m, cmd }: BotCtx, angle: number, dt: number, speed: number): number {
  const diff = angleDiff(angle, m.aim), max = speed * dt;
  m.aim = angleDiff(m.aim + Math.max(-max, Math.min(max, diff)), 0);
  cmd.aim = m.aim;
  return Math.abs(angleDiff(angle, m.aim));
}

/** Celowanie z wyprzedzeniem i ludzkim błędem oraz spust. */
export function shoot(c: BotCtx, dt: number): void {
  const { w, p, m, cmd } = c;
  const s = p.slots[p.activeSlot] ?? p.slots[0], def = WEAPONS[s.weapon];
  if (w.time >= m.errorUntil) {
    m.aimError = m.rng.gauss() * (0.13 - 0.085 * m.skill) * nerves(c);
    m.errorUntil = w.time + m.rng.range(0.25, 0.6);
  }
  const d = dist(p, m.seen), age = w.time - m.seen.at;
  // Ostrze trafia od razu, więc nie ma czasu lotu do wyprzedzenia.
  const lead = (def.speed > 0 ? (d / def.speed) * Math.min(1, 0.55 + 0.45 * m.skill) : 0) + age;
  const x = m.seen.x + m.seen.vx * lead, z = m.seen.z + m.seen.vz * lead;
  // Tuż po zauważeniu celu ręka drży bardziej.
  const settle = 1 + Math.max(0, 0.8 - (w.time - m.visibleSince));
  const off = turnTo(c, Math.atan2(z - p.z, x - p.x) + m.aimError * settle, dt, 7 + 5 * m.skill);
  cmd.aimDist = d;

  const reacted = w.time - m.visibleSince > 0.42 - 0.22 * m.skill;
  if (def.melee) {
    m.firing = false;
    if (w.time >= m.nextShotAt && m.visible && reacted && canSlash(p, d, off)) {
      cmd.fire = true;
      // Człowiek poprawia ustawienie między cięciami; ciągły młynek byłby nie do przeżycia.
      m.nextShotAt = w.time + 1 / def.rate + m.rng.range(0.2, 0.65 - 0.3 * m.skill) * nerves(c);
    } else cmd.fire = wantsParry(c);
    return;
  }
  const ready = m.visible && reacted && off < 0.1 && d < def.range && s.mag > 0 && p.reloadT <= 0 && w.time >= m.nextShotAt;
  if (!ready) { m.firing = false; return; }
  if (def.auto) { cmd.fire = true; m.firing = true; return; }
  // Półautomat: naciśnięcie w jednym ticku, puszczenie w następnym.
  if (m.firing) { m.firing = false; return; }
  cmd.fire = m.firing = true;
  m.nextShotAt = w.time + 1 / def.rate + m.rng.range(0.02, 0.4 - 0.25 * m.skill);
}

export function fightMove(c: BotCtx): void {
  const { w, p, m, cmd } = c;
  const s = p.slots[p.activeSlot] ?? p.slots[0], d = Math.max(0.1, dist(p, m.seen));
  if (w.time >= m.strafeUntil) {
    m.strafe = m.rng.chance(0.5) ? 1 : -1;
    m.strafeUntil = w.time + m.rng.range(0.5, 1.6);
  }
  const blade = holdsBlade(p);
  const want = blade ? PREFERRED.saber : Math.max(bladeDistance(c), PREFERRED[s.weapon] + (p.reloadT > 0 ? 3 : 0));
  const ux = (m.seen.x - p.x) / d, uz = (m.seen.z - p.z) / d;
  // Odchodzącego bot nie goni, dopóki mecz jest młody: dobijanie w tłumie kończy się strzałem w plecy.
  const leaving = d > 3 && m.seen.vx * ux + m.seen.vz * uz > 3;
  const chase = isCautious(c) && (leaving || d > engageRange(c) * (blade ? 1.3 : 1)) ? 0 : 1.2;
  const pull = Math.max(-1.2, Math.min(chase, (d - want) / (blade ? 1 : 3)));
  const side = m.strafe * (blade ? 0.5 : 0.9);
  const to = pullInside(c, ux * pull - uz * side, uz * pull + ux * side);
  steerFree(c, to.x, to.z);
  if (bladeDash(c, d)) cmd.dash = true;
  const hurt = w.time - p.hurtAt < 0.25;
  if (hurt && p.dashCd <= 0 && w.time >= m.dodgeAt) {
    m.dodgeAt = w.time + 0.6;
    cmd.dash ||= m.rng.chance(0.25 + 0.5 * m.skill);
  }
}
