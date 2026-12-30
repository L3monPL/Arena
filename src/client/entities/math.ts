export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Wygładzanie niezależne od długości klatki. */
export const damp = (a: number, b: number, rate: number, dt: number): number => b + (a - b) * Math.exp(-rate * dt);
export const wrapAngle = (a: number): number => {
  const r = (a + Math.PI) % TAU;
  return (r < 0 ? r + TAU : r) - Math.PI;
};
export const dampAngle = (a: number, b: number, rate: number, dt: number): number =>
  wrapAngle(a + wrapAngle(b - a) * (1 - Math.exp(-rate * dt)));
export const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** Sprężyna z tłumieniem; krótkie podkroki, bo dt bywa nieregularne. */
export class Spring {
  x = 0;
  v = 0;
  constructor(private k: number, private c: number) {}
  step(target: number, dt: number): number {
    for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.v += ((target - this.x) * this.k - this.v * this.c) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  reset(): void { this.x = 0; this.v = 0; }
}
