/** Deterministyczny generator (mulberry32). */
export interface Rng {
  /** [0, 1) */
  next(): number;
  range(min: number, max: number): number;
  int(n: number): number;
  chance(p: number): boolean;
  /** Przybliżony rozkład normalny, odchylenie ok. 1. */
  gauss(): number;
}

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (n) => Math.floor(next() * n),
    chance: (p) => next() < p,
    gauss: () => (next() + next() + next() + next() - 2) * 1.73,
  };
}
