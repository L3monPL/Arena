import { PLAYER, SKIN_COUNT, WEAPONS } from '../config';
import { DEFAULT_STYLE, type Look } from '../style';
import { bushAt } from './geometry';
import { createQueue } from './input';
import type { Player, SlotState, World } from './world';

const NAME_MAX = 16;

const newBlaster = (): SlotState => ({ weapon: 'blaster', mag: WEAPONS.blaster.mag, reserve: Infinity, cd: 0 });

function cleanName(name: unknown): string {
  const s = typeof name === 'string' ? name.replace(/[\p{C}\s]+/gu, ' ').trim() : '';
  return [...s].slice(0, NAME_MAX).join('') || 'Astronauta';
}

function freeSkin(w: World): number {
  const used = new Array<number>(SKIN_COUNT).fill(0);
  // Człowiek liczy się podwójnie, żeby boty nie powtarzały jego postaci
  for (const p of w.players.values()) used[p.skin] += p.isBot ? 1 : 2;
  return used.indexOf(Math.min(...used));
}

export function addPlayerState(w: World, id: string, name: string, isBot: boolean, { skin = freeSkin(w), style = DEFAULT_STYLE }: Look = {}): Player {
  const p: Player = {
    id, name: cleanName(name), isBot, skin, style, queue: createQueue(),
    x: 0, z: 0, vx: 0, vz: 0, dashT: 0, dashCd: 0, dashDx: 0, dashDz: 0, air: 'ground', y: 0, vy: 0, fuel: 0,
    aim: 0, hp: 0, armor: 0, alive: false, slots: [newBlaster(), null, null, null], activeSlot: 0, medkits: 0,
    kills: 0, reloadT: 0, shieldT: 0, bubbleT: 0, bubbleCd: 0, waveT: 0, waveCd: 0, waveHits: false, boostT: 0, revealT: 0, equipT: 0,
    fireBuffer: 0, swingT: 0, swingHits: false, healT: 0, bush: -1, wantInteract: false, nearbyLoot: null, lastShotAt: -99, lastShotX: 0, lastShotZ: 0, hurtAt: -99, hurtBy: null, place: 0,
  };
  w.players.set(id, p);
  if (!isBot && w.phase === 'waiting') for (const b of w.players.values()) if (b.isBot && b.skin === skin) b.skin = freeSkin(w);
  // Spóźniony zostaje martwym widzem bez miejsca.
  if (w.phase === 'waiting') spawnPlayer(w, p);
  w.scoresDirty = true;
  return p;
}

function chooseSpawn(w: World, p: Player): { x: number; z: number } {
  let best = w.map.playerSpawns[0] ?? { x: 0, z: 0 }, bestScore = -Infinity;
  for (const s of w.map.playerSpawns) {
    let near = 60;
    for (const e of w.players.values())
      if (e !== p && e.alive) near = Math.min(near, Math.hypot(e.x - s.x, e.z - s.z));
    const score = near + w.rng.range(0, 6);
    if (score > bestScore) { best = s; bestScore = score; }
  }
  return best;
}

export function spawnPlayer(w: World, p: Player): void {
  const s = chooseSpawn(w, p);
  Object.assign(p, {
    x: s.x, z: s.z, vx: 0, vz: 0, dashT: 0, dashCd: 0, air: 'ground', y: 0, vy: 0, fuel: 0, hp: PLAYER.maxHp, armor: 0, alive: true,
    slots: [newBlaster(), null, null, null], activeSlot: 0, medkits: PLAYER.startMedkits,
    reloadT: 0, shieldT: PLAYER.spawnShield, bubbleT: 0, bubbleCd: 0, waveT: 0, waveCd: 0, waveHits: false, boostT: 0, revealT: 0, equipT: 0,
    fireBuffer: 0, swingT: 0, swingHits: false, healT: 0, bush: bushAt(w.map, s.x, s.z), wantInteract: false, nearbyLoot: null, hurtBy: null,
  } satisfies Partial<Player>);
  w.events.push({ t: 'spawn', id: p.id, x: p.x, z: p.z });
}
