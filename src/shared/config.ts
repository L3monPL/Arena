import type { WeaponId } from './types';

export const TICK_RATE = 30;
export const TICK_DT = 1 / TICK_RATE;
export const SNAPSHOT_EVERY = 1;

export const PLAYER = {
  radius: 0.5, maxHp: 100, maxArmor: 50, speed: 6.2, accel: 60,
  dashSpeed: 17, dashTime: 0.2, dashCooldown: 3,
  spawnShield: 2, pickupRadius: 1.4,
  medkitHeal: 50, medkitTime: 1.8, startMedkits: 3, maxMedkits: 5,
  healSlow: 0.45, boostMul: 1.3, boostTime: 6,
  /** Część obrażeń, którą przejmuje pancerz. */
  armorAbsorb: 0.6,
  bushRevealDist: 3.5, bushRevealAfterShot: 1.2,
} as const;

export interface WeaponDef {
  name: string;
  damage: number;
  /** Strzały na sekundę. */
  rate: number;
  mag: number;
  /** Infinity = nieskończony zapas (blaster). */
  reserveMax: number;
  reload: number;
  speed: number;
  range: number;
  pellets: number;
  /** Połowa kąta rozrzutu w radianach. */
  spread: number;
  auto: boolean;
  /** Mnożnik prędkości ruchu. */
  move: number;
  /** Siła wstrząsu kamery 0..1. */
  kick: number;
  /** Odległość lufy od środka postaci. */
  muzzle: number;
  /** Broń biała: bez pocisków i amunicji; arc = połowa kąta zamachu, range = zasięg od środka postaci. */
  melee?: { arc: number };
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  blaster:   { name: 'Blaster',   damage: 20, rate: 3.2, mag: 6,  reserveMax: Infinity, reload: 1.3, speed: 42, range: 20, pellets: 1, spread: 0.03,  auto: false, move: 1,    kick: 0.25, muzzle: 0.9 },
  scatter:    { name: 'Rozpraszacz plazmy', damage: 13, rate: 1.7, mag: 2,  reserveMax: 24,  reload: 1.6, speed: 36, range: 10, pellets: 8, spread: 0.2,   auto: false, move: 0.95, kick: 0.7,  muzzle: 1.1 },
  rifle: { name: 'Karabin laserowy', damage: 30, rate: 2.4, mag: 10, reserveMax: 50,  reload: 2.0, speed: 52, range: 27, pellets: 1, spread: 0.015, auto: false, move: 0.94, kick: 0.4,  muzzle: 1.2 },
  lance:     { name: 'Lanca jonowa',     damage: 80, rate: 0.9, mag: 1,  reserveMax: 16,  reload: 1.4, speed: 75, range: 38, pellets: 1, spread: 0.002, auto: false, move: 0.86, kick: 0.85, muzzle: 1.35 },
  rotary:    { name: 'Laser obrotowy',    damage: 11, rate: 11,  mag: 60, reserveMax: 120, reload: 3.4, speed: 44, range: 22, pellets: 1, spread: 0.075, auto: true,  move: 0.72, kick: 0.2,  muzzle: 1.3 },
  saber:      { name: 'Miecz świetlny', damage: 45, rate: 2.2, mag: 1, reserveMax: Infinity, reload: 0, speed: 0, range: 2.7, pellets: 0, spread: 0, auto: true, move: 1.12, kick: 0.2, muzzle: 0, melee: { arc: 1.05 } },
};

/** Zamach trwa time s; w tym czasie miecz niszczy pociski nadlatujące z przodu (połowa kąta arc). */
export const SABER = { time: 0.28, deflectArc: 1.1, deflectRange: 1.5 } as const;

/** Bańka: time s ochrony albo jedno trafienie, zależnie co nastąpi pierwsze; cooldown liczy się od włączenia. Przed burzą nie chroni. */
export const BUBBLE = { time: 0.5, cooldown: 8 } as const;
/**
 * Fala uderzeniowa: odpycha wrogów w stożku i przez time s zawraca nadlatujące pociski.
 * push = sekundy lotu z prędkością uniku dla celu tuż przy graczu; na skraju zasięgu o połowę krócej.
 */
export const WAVE = { range: 5.5, arc: 0.95, push: 0.28, time: 0.3, mirrorRange: 2.6, cooldown: 8 } as const;
export const CRATE = { hp: 40, radius: 0.6 } as const;
export const MATCH = {
  maxPlayers: 12,
  /** Sekundy zbierania graczy: offline tylko krótkie odliczanie. */
  lobbyOffline: 3, lobbyOnline: 15, endPause: 12,
  /** Promień na starcie obejmuje rogi mapy (half = 80). */
  startRadius: 114,
  /** Co ile sekund burza zadaje obrażenia. */
  stormTick: 1,
  /** wait: postój, shrink: zwężanie do radius, dps: obrażenia poza kołem w tym etapie. */
  stages: [
    { wait: 35, shrink: 35, radius: 62, dps: 2 },
    { wait: 24, shrink: 28, radius: 38, dps: 4 },
    { wait: 20, shrink: 24, radius: 22, dps: 7 },
    { wait: 18, shrink: 18, radius: 10, dps: 11 },
    { wait: 14, shrink: 18, radius: 0, dps: 16 },
  ],
} as const;
/** Desant: lot promem, skok i opadanie z jetpackiem. Metry i sekundy. */
export const DROP = {
  shipY: 45, shipSpeed: 13,
  /** Drzwi otwierają się po tylu sekundach; na końcu trasy prom wyrzuca każdego, kto został. */
  doorsAfter: 1.5,
  /** Prom mija środek mapy najwyżej o tyle (ułamek half). */
  offCenter: 0.4,
  fallSpeed: 7, steerSpeed: 12, steerAccel: 22,
  /** Trzymany ciąg: wolniejsze opadanie i szybszy lot w bok, dopóki starcza paliwa. */
  jetFallSpeed: 2.2, jetSteerSpeed: 17, jetAccel: 26, fuelTime: 3,
  /** Poniżej tej wysokości jetpack sam hamuje do landSpeed. */
  brakeY: 5, landSpeed: 3,
  /** Z dachu gracz zsuwa się do najbliższej krawędzi. */
  roofSlide: 5,
  /** Nietykalność po wylądowaniu; w powietrzu nikt nie obrywa. */
  landShield: 1.5,
} as const;
export const DEFAULT_SERVER_PORT = 8787;

/** Liczba postaci do wyboru; wygląd opisuje client/entities/character. */
export const SKIN_COUNT = 8;

/**
 * Poziomy trudności botów: zakres, z którego każdy bot losuje umiejętność (`BotMind.skill`).
 * Skala wychodzi poza 0..1: poniżej zera boty pudłują i reagują z opóźnieniem, powyżej jedynki są lepsze od większości ludzi.
 */
export const BOT_LEVELS = { easy: [-0.7, -0.1], normal: [0.25, 0.85], hard: [0.85, 1.05], expert: [1.15, 1.35] } as const;
export type BotLevel = keyof typeof BOT_LEVELS;
export const LEVEL_NAMES = Object.keys(BOT_LEVELS) as BotLevel[];
export const isBotLevel = (v: unknown): v is BotLevel => LEVEL_NAMES.includes(v as BotLevel);
