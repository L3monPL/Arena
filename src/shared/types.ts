/**
 * KONTRAKT wspólny dla symulacji, serwera i klienta.
 *
 * Układ: metry, płaszczyzna XZ, Y w górę. +X = prawo ekranu, +Z = dół ekranu (do kamery).
 * Kąt: a = atan2(dz, dx); kierunek = (cos a, sin a) w XZ.
 * Three.js: model zwrócony przodem do +Z ma rotation.y = PI/2 - a.
 *           obiekt mapy z polem rot ma rotation.y = -rot.
 * Czas w symulacji: sekundy (float). Tick: liczba całkowita.
 */
import type { Style } from './style';

export type WeaponId = 'blaster' | 'scatter' | 'rifle' | 'lance' | 'rotary' | 'saber';
export type KillCause = WeaponId | 'storm';
export type ItemKind = 'weapon' | 'medkit' | 'ammo' | 'armor' | 'stim';

/** 0 = blaster, 1-3 = znalezione bronie; zajmowane po kolei. */
export type SlotIndex = 0 | 1 | 2 | 3;

/** Stan przycisków w jednym ticku. Pola „trzymane”: fire, heal. Pozostałe to zbocza (true przez jeden tick). */
export interface InputCmd {
  seq: number;
  /** Kierunek ruchu, długość <= 1. */
  mx: number;
  mz: number;
  /** Kąt celowania. */
  aim: number;
  /** Odległość kursora od gracza w metrach. */
  aimDist: number;
  fire: boolean;
  heal: boolean;
  reload: boolean;
  interact: boolean;
  dash: boolean;
  /** Włączenie bańki ochronnej. */
  bubble: boolean;
  /** Fala uderzeniowa. */
  wave: boolean;
  /** Trzymane: ciąg jetpacka przy opadaniu. Na ziemi bez znaczenia; z promu skacze zbocze dash. */
  jet: boolean;
  /** Wybór slotu, -1 = bez zmiany. */
  slot: -1 | SlotIndex;
}

/** ground: na ziemi; ship: w promie, jeszcze przed skokiem; fall: opada z jetpackiem. */
export type AirState = 'ground' | 'ship' | 'fall';

/** Część stanu potrzebna do ruchu; używana też przez predykcję klienta. */
export interface MoveState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Pozostały czas uniku, > 0 = w trakcie. */
  dashT: number;
  dashCd: number;
  dashDx: number;
  dashDz: number;
  air: AirState;
  /** Wysokość stóp nad ziemią, 0 na ziemi. */
  y: number;
  /** Prędkość pionowa, ujemna w dół. */
  vy: number;
  /** Paliwo jetpacka 0..1. */
  fuel: number;
}

export interface WeaponSlot { weapon: WeaponId; mag: number; reserve: number }

/** Publiczny stan gracza (widoczny dla innych). */
export interface PlayerView extends MoveState {
  id: string;
  name: string;
  isBot: boolean;
  /** Indeks wyglądu 0..7 (kolory i hełm). */
  skin: number;
  /** Smuga strzałów i wygląd miecza. */
  style: Style;
  aim: number;
  hp: number;
  armor: number;
  alive: boolean;
  weapon: WeaponId;
  reloading: boolean;
  healing: boolean;
  /** Nietykalność na początku meczu. */
  shielded: boolean;
  /** Bańka ochronna: znika po trafieniu. */
  bubble: boolean;
  boosted: boolean;
  inBush: boolean;
  kills: number;
}

/** Prywatny stan gracza, tylko dla niego samego. */
export interface SelfView {
  slots: [WeaponSlot, WeaponSlot | null, WeaponSlot | null, WeaponSlot | null];
  activeSlot: SlotIndex;
  medkits: number;
  /** Sekundy do ponownego użycia bańki, 0 = gotowa. */
  bubbleCd: number;
  waveCd: number;
  /** Postęp 0..1, 0 = nieaktywne. */
  reloadProgress: number;
  healProgress: number;
  /** Id łupu w zasięgu, który wymaga E. */
  nearbyLoot: number | null;
  lastSeq: number;
  /** Zajęte miejsce po odpadnięciu (1 = zwycięzca); 0 = nadal w grze. */
  place: number;
}

export interface LootView {
  id: number;
  kind: ItemKind;
  weapon?: WeaponId;
  x: number;
  z: number;
}

export interface CrateView { id: number; x: number; z: number; hp: number }
/** waiting: zbieranie graczy przed startem; wolno chodzić, nie da się strzelać ani zbierać łupu. */
export type MatchPhase = 'waiting' | 'playing' | 'ended';

/** Prom leci prosto z (x1, z1) do (x2, z2) ze stałą prędkością; pozycja: shipAt() z shared/drop. */
export interface ShipView {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  /** Sekundy od startu i czas całego lotu. Po przelocie prom znika ze snapshotu. */
  t: number;
  duration: number;
}

/** Burza: bezpiecznie jest wewnątrz koła (x, z, r). Koło zwęża się do (nextX, nextZ, nextR). */
export interface ZoneView {
  x: number;
  z: number;
  r: number;
  nextX: number;
  nextZ: number;
  nextR: number;
  /** Numer etapu od 0; stages = liczba etapów. */
  stage: number;
  stages: number;
  /** false = postój przed zwężaniem, true = koło właśnie się zwęża. */
  shrinking: boolean;
  /** Sekundy do końca postoju albo zwężania; 0 po ostatnim etapie. */
  timeLeft: number;
  /** Obrażenia na sekundę poza kołem. */
  dps: number;
}

export interface Snapshot {
  tick: number;
  time: number;
  phase: MatchPhase;
  /** Sekundy do końca fazy; podczas playing zawsze 0 (liczy się zone.timeLeft). */
  timeLeft: number;
  winnerId: string | null;
  players: PlayerView[];
  /** null dla widza. */
  self: SelfView | null;
  loot: LootView[];
  crates: CrateView[];
  /** null przed startem meczu. Podczas lotu promu koło już jest, ale jego licznik stoi. */
  zone: ZoneView | null;
  /** null poza lotem. */
  ship: ShipView | null;
  /** Ilu graczy jeszcze żyje i ilu zaczęło mecz (w waiting: ilu jest w pokoju). */
  aliveCount: number;
  startCount: number;
}

/** Zawsze komplet wyników, także graczy ukrytych w krzakach. */
export interface ScoreRow { id: string; name: string; isBot: boolean; kills: number; /** Jak SelfView.place. */ place: number }

export type GameEvent =
  /** Pocisków nie ma w snapshotach: klient rysuje je sam z tego zdarzenia. */
  | { t: 'shot'; by: string; weapon: WeaponId; x: number; z: number; bullets: { id: number; angle: number }[] }
  /** Zamach mieczem świetlnym; trafienia przychodzą jako hit/kill. */
  | { t: 'swing'; by: string; x: number; z: number; angle: number }
  | { t: 'wave'; by: string; x: number; z: number; angle: number }
  /** Fala zawróciła pocisk: bullet znika, a id leci dalej jako strzał odbijającego. */
  | { t: 'reflect'; by: string; weapon: WeaponId; bullet: number; id: number; x: number; z: number; angle: number }
  | { t: 'bubble'; by: string; x: number; z: number }
  /** Miecz odbił pocisk albo bańka przejęła trafienie; bullet = -1, gdy to nie był pocisk. */
  | { t: 'deflect'; by: string; bullet: number; x: number; z: number }
  | { t: 'impact'; bullet: number; x: number; z: number; surface: 'flesh' | 'wood' | 'stone' | 'dirt' }
  | { t: 'hit'; by: string; target: string; damage: number; x: number; z: number; armor: boolean }
  | { t: 'kill'; by: string | null; target: string; weapon: KillCause; x: number; z: number }
  /** Burza zadała obrażenia (raz na sekundę); pomija pancerz. */
  | { t: 'stormHit'; target: string; damage: number; x: number; z: number }
  /** Nowy etap burzy: shrinking=false ogłasza następne koło, true = koło rusza. */
  | { t: 'zone'; stage: number; shrinking: boolean }
  | { t: 'spawn'; id: string; x: number; z: number }
  /** Skok z promu i dotknięcie ziemi. */
  | { t: 'jump'; by: string; x: number; z: number }
  | { t: 'land'; by: string; x: number; z: number }
  | { t: 'crateBreak'; id: number; x: number; z: number }
  | { t: 'pickup'; by: string; kind: ItemKind; weapon?: WeaponId; x: number; z: number }
  | { t: 'reload'; by: string; weapon: WeaponId }
  | { t: 'dryFire'; by: string }
  | { t: 'heal'; by: string }
  | { t: 'dash'; by: string; x: number; z: number }
  | { t: 'scores'; rows: ScoreRow[] }
  | { t: 'matchStart' }
  | { t: 'matchEnd'; winnerId: string | null };

// ---------- Mapa ----------
/** Obiekty bazy na obcej planecie; bryły prostokątne, chyba że w opisie koło. */
export type PropKind =
  | 'habitat' | 'hangar' | 'lab' | 'reactor' | 'shipWreck' | 'rover' | 'container' | 'barrier' | 'pipes'
  /** Koła: */
  | 'antenna' | 'crystal' | 'alienRock' | 'alienPlant' | 'generator' | 'pod'
  /** Skrzynia z łupem; rysuje ją warstwa postaci, nie świat. */
  | 'crateStack';

/** Bryła kolizji i zarazem miejsce modelu. Fasada budynku patrzy na lokalne +Z. */
export interface Obstacle {
  id: number;
  kind: PropKind;
  x: number;
  z: number;
  rot: number;
  shape: { type: 'box'; w: number; d: number } | { type: 'circle'; r: number };
  height: number;
  /** false = niska osłona: blokuje ruch, kule przelatują. */
  blocksBullets: boolean;
  surface: 'wood' | 'stone';
}
export interface BushZone { x: number; z: number; r: number }
export interface LootSpawn { x: number; z: number; tier: 'common' | 'rare' }
export interface GameMap {
  /** Mapa zajmuje [-half, half] w X i Z. */
  half: number;
  obstacles: Obstacle[];
  bushes: BushZone[];
  playerSpawns: { x: number; z: number }[];
  lootSpawns: LootSpawn[];
  crateSpawns: { x: number; z: number }[];
  /** Drogi do malowania na terenie. */
  roads: { x1: number; z1: number; x2: number; z2: number; width: number }[];
}
