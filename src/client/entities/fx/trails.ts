import { Color } from 'three';
import { TRAIL } from '../../../shared/style';
import { TAU } from '../math';
import { F } from './atlas';
import { Mode, type SpriteBatch } from './sprites';

/** Tyle smuga wisi w powietrzu za wiązką. */
export const TRAIL_LIFE = 0.42;
/** Dłuższa zasłaniałaby pole walki przy lancy. */
const MAX_LEN = 13;
const ICE = new Color(0xe9fcff), HOT = new Color(0xfff0c0);
const BANDS = [0xff2a3c, 0xff9a1f, 0xffe63a, 0x35ff6a, 0x2f9cff, 0xb04dff].map((h) => new Color(h));

export interface Path { id: number; x: number; y: number; z: number; dx: number; dz: number; head: number; since: number }

const hash = (n: number): number => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** Rysuje smugę wprost z toru pocisku, bez własnych cząstek. width = grubość wiązki, speed = m/s. */
export function drawTrail(kind: number, t: Path, width: number, speed: number, c: Color, time: number, out: SpriteBatch): void {
  const reach = Math.min(MAX_LEN, speed * TRAIL_LIFE), left = 1 - t.since / TRAIL_LIFE, n = Math.min(t.head, reach * left);
  if (n < 0.05 || left <= 0) return;
  const { dx, dz } = t, from = t.head - n;
  /** Świeżość punktu toru: 1 tuż za pociskiem, 0 na końcu smugi. */
  const fresh = (s: number): number => Math.max(0, left - (t.head - s) / reach);
  const X = (s: number, side: number): number => t.x + dx * s - dz * side, Z = (s: number, side: number): number => t.z + dz * s + dx * side;
  const ribbon = (side: number, w: number, col: Color, a: number, gain: number, lift = 0): void =>
    out.push(X(t.head, side), t.y + lift, Z(t.head, side), w, 0, F.beam, col, a * left, 0.75, Mode.Axis, -dx * n, 0, -dz * n, gain);

  switch (kind) {
    case TRAIL.comet:
      ribbon(0, width * 5, c, 0.6, 1.4);
      ribbon(0, width * 1.5, ICE, 0.8, 1.5);
      break;
    case TRAIL.rainbow: {
      const w = Math.max(0.1, width * 0.8);
      BANDS.forEach((b, i) => ribbon((i - 2.5) * w, w * 1.7, b, 1, 1.3, (2.5 - i) * w * 0.7));
      break;
    }
    case TRAIL.lightning: {
      const STEP = 0.8, beat = Math.floor(time * 22);
      const at = (i: number): [number, number, number] => {
        const s = Math.min(t.head, Math.max(from, i * STEP)), r = 0.55 * (1.15 - fresh(s)), k = t.id * 3.1 + i * 17.7 + beat * 5.3;
        return [X(s, (hash(k) - 0.5) * 2 * r), t.y + (hash(k + 9) - 0.5) * 1.3 * r, Z(s, (hash(k) - 0.5) * 2 * r)];
      };
      const last = Math.ceil(t.head / STEP);
      let i = Math.floor(from / STEP), p = at(i);
      for (; i < last; i++) {
        const q = at(i + 1), a = fresh((i + 0.5) * STEP) ** 0.7, ex = q[0] - p[0], ey = q[1] - p[1], ez = q[2] - p[2];
        out.push(p[0], p[1], p[2], 0.5, 0, F.glow, c, a * 0.85, 0.9, Mode.Axis, ex, ey, ez, 1.7);
        out.push(p[0], p[1], p[2], 0.09, 0, F.laser, ICE, a, 0.6, Mode.Axis, ex, ey, ez, 1.8);
        p = q;
      }
      break;
    }
    case TRAIL.sparks: {
      const STEP = 0.24;
      for (let i = Math.ceil(from / STEP); i * STEP < t.head; i++) {
        const k = t.id * 7.3 + i * 3.7, a = fresh(i * STEP), age = 1 - a, side = (hash(k) - 0.5) * 2.4 * age, y = t.y + (hash(k + 2) - 0.25) * 1.5 * age - 1.5 * age * age;
        out.push(X(i * STEP, side), y, Z(i * STEP, side), 0.2 + 0.42 * a * hash(k + 5), k + time * 6, F.spark, i % 3 ? c : HOT, Math.min(1, a * 2.4), 0.8, Mode.Billboard, 0, 0, 0, 2.2);
      }
      break;
    }
    case TRAIL.helix: {
      // Odcinki zachodzą na siebie, bo na zakrętach zostawały szpary
      const STEP = 0.3, TURN = TAU / 2.6, LAP = 1.25;
      const first = Math.floor(from / STEP), last = Math.ceil(t.head / STEP);
      for (let strand = 0; strand < 2; strand++) {
        const at = (i: number): [number, number, number] => {
          const s = Math.min(t.head, Math.max(from, i * STEP)), r = 0.12 + 0.34 * (1 - fresh(s)), a = s * TURN - time * 5 + strand * Math.PI;
          return [X(s, Math.cos(a) * r), t.y + Math.sin(a) * r, Z(s, Math.cos(a) * r)];
        };
        let p = at(first);
        for (let i = first; i < last; i++) {
          const q = at(i + 1);
          out.push(p[0], p[1], p[2], 0.17, 0, F.laser, strand ? ICE : c, fresh((i + 0.5) * STEP), 0.8, Mode.Axis, (q[0] - p[0]) * LAP, (q[1] - p[1]) * LAP, (q[2] - p[2]) * LAP, 1.6);
          p = q;
        }
      }
      break;
    }
  }
}
