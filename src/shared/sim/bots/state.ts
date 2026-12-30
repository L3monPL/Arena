import { BOT_LEVELS } from '../../config';
import type { InputCmd } from '../../types';
import type { Rng } from '../rng';
import type { Player, World } from '../world';
import type { DropPlan } from './landing';
import type { NavGrid, Point } from './nav';

export type BotMode = 'loot' | 'hunt' | 'fight' | 'flee' | 'storm' | 'stroll';
export interface Goal extends Point { loot: number | null }

/** Pamięć bota. O wrogach wie tylko to, co zobaczył albo usłyszał. */
export interface BotMind {
  rng: Rng;
  /** Celność, refleks, agresja; zwykle 0..1, zakres zależy od poziomu trudności (BOT_LEVELS). */
  skill: number;
  /** Przesunięcie rozkładające myślenie botów na różne ticki. */
  phase: number;
  seq: number;
  mode: BotMode;
  modeSince: number;
  target: string | null;
  visible: boolean;
  visibleSince: number;
  /** Ostatnia znana pozycja i prędkość celu. */
  seen: Point & { vx: number; vz: number; at: number };
  /** Ostatnio zauważony gracz, którego bot woli ominąć. */
  rival: (Point & { at: number }) | null;
  /** Chęć do pościgu, losowana co kilka sekund. */
  bold: boolean;
  moodUntil: number;
  goal: Goal | null;
  path: Point[];
  pathI: number;
  /** Cel, do którego policzono bieżącą drogę. */
  pathTo: Point | null;
  repathAt: number;
  /** Łup, do którego nie dało się dojść, z czasem wygaśnięcia. */
  avoid: Map<number, number>;
  strafe: 1 | -1;
  strafeUntil: number;
  aim: number;
  aimError: number;
  errorUntil: number;
  nextShotAt: number;
  firing: boolean;
  swapAt: number;
  dodgeAt: number;
  checkAt: number;
  check: Point;
  /** Plan desantu; null po wylądowaniu. */
  drop: DropPlan | null;
  /** Ostatnio zauważony gracz opadający w pobliżu i przewidywane miejsce jego lądowania. */
  lander: (Point & { at: number }) | null;
  unstickUntil: number;
  unstick: Point;
}

export interface BotCtx { w: World; nav: NavGrid; p: Player; m: BotMind; cmd: InputCmd }

export function createMind(rng: Rng, phase: number, skills: readonly [number, number] = BOT_LEVELS.normal): BotMind {
  return {
    rng, skill: rng.range(...skills), phase, seq: 0, mode: 'loot', modeSince: 0,
    target: null, visible: false, visibleSince: 0, seen: { x: 0, z: 0, vx: 0, vz: 0, at: -99 },
    rival: null, bold: false, moodUntil: 0, goal: null, path: [], pathI: 0, pathTo: null, repathAt: 0, avoid: new Map(),
    strafe: 1, strafeUntil: 0, aim: 0, aimError: 0, errorUntil: 0, nextShotAt: 0, firing: false, swapAt: 0,
    dodgeAt: 0, checkAt: 0, check: { x: 0, z: 0 }, drop: null, lander: null, unstickUntil: 0, unstick: { x: 0, z: 0 },
  };
}

/** Po śmierci bot zapomina sytuację, ale zachowuje charakter. */
export function resetMind(m: BotMind): void {
  Object.assign(m, createMind(m.rng, m.phase), { skill: m.skill, seq: m.seq, aim: m.aim });
}

export const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
export const angleDiff = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));
