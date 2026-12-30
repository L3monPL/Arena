import { CORE } from './planet/core';
import { DEPOT, PLANT } from './planet/east';
import { CANYON, LABS, MINE, PORT } from './planet/north';
import { JUNGLE, TOWN, WRECK } from './planet/south';
import { CRYSTALS, RELAY } from './planet/west';
import type { GameMap } from './types';

const REGIONS = [CORE, CANYON, MINE, PORT, LABS, CRYSTALS, RELAY, DEPOT, PLANT, WRECK, TOWN, JUNGLE];
const sites = REGIONS.map((r) => r.site);

export const PLANET: GameMap = {
  half: 80,
  obstacles: sites.flatMap((s) => s.obstacles).map((o, i) => ({ id: i + 1, ...o })),
  bushes: sites.flatMap((s) => s.bushes),
  playerSpawns: sites.flatMap((s) => s.spawns),
  lootSpawns: sites.flatMap((s) => s.loot),
  crateSpawns: sites.flatMap((s) => s.crates),
  roads: sites.flatMap((s) => s.roads),
};

/** Nazwy rejonów do minimapy i napisów. */
export const PLACES: { name: string; x: number; z: number }[] = REGIONS.map(({ name, x, z }) => ({ name, x, z }));
