import type {
  CrateView, GameEvent, GameMap, ItemKind, LootView, MatchPhase, MoveState, Obstacle, ShipView, SlotIndex, WeaponId, WeaponSlot, ZoneView,
} from '../types';
import type { Style } from '../style';
import { createSolids, type Solid } from './geometry';
import type { CommandQueue } from './input';
import { createRng, type Rng } from './rng';

/** Własny czas gotowości slotu: zamiana broni nie skraca przerwy między strzałami. */
export interface SlotState extends WeaponSlot { cd: number }

export interface Player extends MoveState {
  id: string;
  name: string;
  isBot: boolean;
  skin: number;
  style: Style;
  queue: CommandQueue;
  aim: number;
  hp: number;
  armor: number;
  alive: boolean;
  slots: [SlotState, SlotState | null, SlotState | null, SlotState | null];
  activeSlot: SlotIndex;
  medkits: number;
  kills: number;
  /** Pozostałe czasy w sekundach; 0 = nieaktywne. */
  reloadT: number;
  shieldT: number;
  bubbleT: number;
  bubbleCd: number;
  /** waveT: fala zawraca pociski; waveHits: odepchnięcia jeszcze nierozliczone. */
  waveT: number;
  waveCd: number;
  waveHits: boolean;
  boostT: number;
  revealT: number;
  equipT: number;
  fireBuffer: number;
  /** Pozostały czas zamachu (miecz niszczy wtedy pociski); swingHits = trafienia jeszcze nierozliczone. */
  swingT: number;
  swingHits: boolean;
  /** Czas już spędzony na leczeniu. */
  healT: number;
  /** Indeks krzaka albo -1. */
  bush: number;
  wantInteract: boolean;
  nearbyLoot: number | null;
  lastShotAt: number;
  /** Skąd padł ostatni strzał: tyle słyszą boty, bez podglądu dalszego ruchu. */
  lastShotX: number;
  lastShotZ: number;
  hurtAt: number;
  hurtBy: string | null;
  /** Miejsce po odpadnięciu, 0 = w grze. */
  place: number;
}

export interface Bullet {
  id: number;
  by: string;
  weapon: WeaponId;
  x: number;
  z: number;
  dx: number;
  dz: number;
  /** Droga do przebycia w pierwszym ticku powiększona o odcinek środek -> lufa. */
  lead: number;
  left: number;
}
export interface Loot extends LootView {
  kind: ItemKind;
  /** Amunicja w leżącej broni. */
  mag: number;
  reserve: number;
}
export interface Crate extends CrateView { alive: boolean; body: Obstacle }

/** Koło burzy; od from* do next* w trakcie zwężania. */
export interface Zone extends ZoneView { fromX: number; fromZ: number; fromR: number; tickT: number }

export interface World {
  /** Sekundy fazy waiting. */
  lobby: number;
  /** false = mecz zaczyna się od razu na punktach startu, bez promu. */
  drop: boolean;
  /** null przed startem meczu. */
  zone: Zone | null;
  /** null poza lotem promu. */
  ship: ShipView | null;
  startCount: number;
  map: GameMap;
  rng: Rng;
  tick: number;
  time: number;
  phase: MatchPhase;
  timeLeft: number;
  winnerId: string | null;
  players: Map<string, Player>;
  bullets: Bullet[];
  loot: Loot[];
  crates: Crate[];
  /** Bryły całych skrzyń (do ruchu) i licznik zmian (do nawigacji botów). */
  crateBodies: Obstacle[];
  crateVersion: number;
  /** Przeszkody zatrzymujące kule i wzrok. */
  walls: Solid[];
  events: GameEvent[];
  /** Początek zdarzeń bieżącego ticku, do scalania trafień śrutu. */
  tickEvents: number;
  scoresDirty: boolean;
  scoresT: number;
  nextId: number;
}

/** W promie i podczas opadania nikt nie walczy, nie obrywa i nie zbiera. */
export const onGround = (p: Player): boolean => p.alive && p.air === 'ground';
export const aliveCount = (w: World): number => [...w.players.values()].filter((p) => p.alive).length;

export function createWorld(map: GameMap, seed: number, lobby = 0, drop = true): World {
  return {
    lobby, drop, zone: null, ship: null, startCount: 0, map, rng: createRng(seed), tick: 0, time: 0, phase: 'waiting', timeLeft: lobby, winnerId: null,
    players: new Map(), bullets: [], loot: [],
    crates: [], crateBodies: [], crateVersion: 0,
    walls: createSolids(map.obstacles.filter((o) => o.blocksBullets)),
    events: [], tickEvents: 0, scoresDirty: true, scoresT: 0, nextId: 1,
  };
}
