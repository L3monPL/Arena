import { BufferAttribute, BufferGeometry, Color, Euler, type Material, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import { makeRng, type Rng } from './rng';

/** Rodzaj powierzchni czytany przez shader świata (atrybut aDet.z). Ten sam numer znaczy w kosmosie poszycie zamiast drewna i kryształ zamiast płótna. */
export const SURF = { plain: 0, wood: 1, hull: 1, stone: 2, glow: 3, cloth: 4, crystal: 4, sign: 5, metal: 6, rock: 7 } as const;
export type Surf = keyof typeof SURF;

export interface Opts {
  kind?: Surf;
  bevel?: number;
  /** Obrót wokół środka bryły. */
  rx?: number; ry?: number; rz?: number;
  /** Losowe zróżnicowanie jasności. */
  jitter?: number;
  /** Przyciemnienie dołu: udaje malowaną okluzję. */
  shade?: number;
  /** Pomija ściany, których nie widać: gont pokazuje wierzch, deska ściany przód. */
  only?: 'top' | 'front';
}
type V3 = [number, number, number];
const EDGE_LIGHT = 1.28;

class Batch { pos: number[] = []; nor: number[] = []; col: number[] = []; det: number[] = []; fad: number[] = [] }
export interface BuiltGeometry { geometry: BufferGeometry; casting: number }

/** Siatka, która w przebiegu cieni rysuje tylko bryły rzucające cień. */
export function toMesh(b: Builder, mat: Material): Mesh {
  const { geometry, casting } = b.build(), m = new Mesh(geometry, mat);
  m.castShadow = m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  m.onBeforeShadow = () => geometry.setDrawRange(0, casting);
  m.onAfterShadow = () => geometry.setDrawRange(0, Infinity);
  return m;
}

/** Zbiera wiele brył w jedną geometrię, żeby cała baza mieściła się w kilkunastu wywołaniach. */
export class Builder {
  /** Osobno bryły rzucające cień i cienkie okładziny, pod którymi jest już rdzeń. */
  private readonly cast = new Batch();
  private readonly skin = new Batch();
  private to = this.cast;
  private m = new Matrix4();
  private readonly tmp = new Vector3();
  private readonly c = new Color();
  /** Indeks w tablicy przenikania; 0 = nigdy nie znika. */
  fade = 0;
  rng: Rng = makeRng(1);

  /** coarse: bez fazowania i drobiazgów, których z wysoka i tak nie widać. Losuje tyle samo liczb, więc kształty się zgadzają. */
  constructor(private readonly coarse = false) {}

  /** Rysuje w lokalnym układzie. */
  at(x: number, y: number, z: number, ry: number, fn: () => void, rx = 0, rz = 0): void {
    const saved = this.m;
    this.m = saved.clone().multiply(new Matrix4().compose(new Vector3(x, y, z),
      new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')), new Vector3(1, 1, 1)));
    fn();
    this.m = saved;
  }

  /** Kamera ma stały azymut, więc ścian zwróconych na północ nikt nigdy nie zobaczy. */
  visible(nx: number, nz: number): boolean {
    return this.tmp.set(nx, 0, nz).transformDirection(this.m).z > -0.3;
  }

  color(hex: number, jitter: number): Color {
    const k = 1 + (this.rng() - 0.5) * 2 * jitter;
    this.c.setHex(hex);
    return this.c.multiplyScalar(k);
  }

  private vert(m: Matrix4, p: V3, n: V3, r: number, g: number, bl: number, u: number, v: number, s: number, seed: number): void {
    this.tmp.set(p[0], p[1], p[2]).applyMatrix4(m);
    this.to.pos.push(this.tmp.x, this.tmp.y, this.tmp.z);
    this.tmp.set(n[0], n[1], n[2]).transformDirection(m);
    this.to.nor.push(this.tmp.x, this.tmp.y, this.tmp.z);
    this.to.col.push(r, g, bl);
    this.to.det.push(u, v, s, seed);
    this.to.fad.push(this.fade);
  }

  /** Wypukły wielokąt; nawinięcie dobierane tak, by przód patrzył zgodnie z out. */
  private face(m: Matrix4, pts: V3[], out: V3, c: Color, k: (p: V3) => number, uv: (p: V3) => [number, number], s: number, seed: number, normals?: V3[], turn?: boolean): void {
    const [a, b, d] = pts;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let n: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const flip = turn ?? n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
    const l = (flip ? -1 : 1) * (Math.hypot(...n) || 1);
    n = [n[0] / l, n[1] / l, n[2] / l];
    const put = (i: number): void => {
      const p = pts[i], q = k(p), w = uv(p);
      this.vert(m, p, normals ? normals[i] : n, c.r * q, c.g * q, c.b * q, w[0], w[1], s, seed);
    };
    for (let i = 1; i < pts.length - 1; i++) {
      put(0);
      if (flip) { put(i + 1); put(i); } else { put(i); put(i + 1); }
    }
  }

  private local(x: number, y: number, z: number, o: Opts): Matrix4 {
    const m = this.m.clone();
    if (o.rx || o.ry || o.rz)
      return m.multiply(new Matrix4().compose(new Vector3(x, y, z),
        new Quaternion().setFromEuler(new Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), new Vector3(1, 1, 1)));
    return m.multiply(new Matrix4().makeTranslation(x, y, z));
  }

  /** Prostopadłościan ze ściętymi, rozjaśnionymi krawędziami; x,z = środek, y = spód. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, hex: number, o: Opts = {}): void {
    const min = Math.min(w, h, d), c = this.color(hex, o.jitter ?? 0.09).clone(), seed = this.rng() * 50;
    // Świecące paski widać z daleka także wtedy, gdy są cienkie
    if (this.coarse && (o.only || w + h + d - min - Math.max(w, h, d) < (o.kind === 'glow' ? 0.05 : 0.14))) return;
    this.to = o.only ? this.skin : this.cast;
    const m = this.local(x, y + h / 2, z, o), half: V3 = [w / 2, h / 2, d / 2], bv = this.coarse ? 0 : Math.min(o.bevel ?? 0.035, min * 0.3);
    const s = SURF[o.kind ?? 'wood'], shade = o.shade ?? (h > 0.8 ? 0.22 : 0);
    const grain = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
    const light = (k: number) => (p: V3): number => k * (1 - shade * (0.5 - p[1] / h));
    const flat = light(1), edge = light(bv > 0 ? EDGE_LIGHT : 1);
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3, e = (a + 2) % 3;
      const ua = grain === a ? b : grain, va = 3 - a - ua;
      const uv = (p: V3): [number, number] => [p[ua], p[va]];
      for (const sg of [-1, 1]) {
        if (o.only === 'top' && !(sg > 0 && a > 0)) continue;
        if (o.only === 'front' && !(sg > 0 && a === 2)) continue;
        const mk = (sb: number, se: number): V3 => {
          const p: V3 = [0, 0, 0];
          p[a] = sg * half[a]; p[b] = sb * (half[b] - bv); p[e] = se * (half[e] - bv);
          return p;
        };
        const out: V3 = [0, 0, 0];
        out[a] = sg;
        this.face(m, [mk(-1, -1), mk(1, -1), mk(1, 1), mk(-1, 1)], out, c, flat, uv, s, seed);
      }
      if (bv <= 0.004) continue;
      // Krawędzie równoległe do osi a
      for (const sb of [-1, 1]) for (const se of [-1, 1]) {
        if (o.only) {
          const axis = o.only === 'top' ? 1 : 2, s0 = b === axis ? sb : e === axis ? se : -1;
          if (s0 < 0) continue;
        }
        const mk = (sa: number, onB: boolean): V3 => {
          const p: V3 = [0, 0, 0];
          p[a] = sa * (half[a] - bv);
          p[b] = sb * (half[b] - (onB ? 0 : bv)); p[e] = se * (half[e] - (onB ? bv : 0));
          return p;
        };
        const out: V3 = [0, 0, 0];
        out[b] = sb; out[e] = se;
        this.face(m, [mk(-1, true), mk(1, true), mk(1, false), mk(-1, false)], out, c, edge, uv, s, seed);
      }
    }
    this.to = this.cast;
  }

  /** Walec lub stożek; y = spód. */
  cyl(x: number, y: number, z: number, rb: number, rt: number, h: number, sides: number, hex: number, o: Opts = {}): void {
    const m = this.local(x, y + h / 2, z, o), c = this.color(hex, o.jitter ?? 0.09).clone();
    const s = SURF[o.kind ?? 'wood'], seed = this.rng() * 50, shade = o.shade ?? (h > 0.8 ? 0.2 : 0), seg = this.coarse ? Math.max(5, Math.ceil(sides * 0.6)) : sides;
    if (this.coarse && Math.max(rb, rt) < 0.1) return;
    const k = (p: V3): number => 1 - shade * (0.5 - p[1] / h);
    const slope = (rb - rt) / h;
    const pt = (i: number, top: boolean): V3 => {
      const a = (i / seg) * Math.PI * 2, r = top ? rt : rb;
      return [Math.cos(a) * r, top ? h / 2 : -h / 2, Math.sin(a) * r];
    };
    const nr = (i: number): V3 => {
      const a = (i / seg) * Math.PI * 2, l = Math.hypot(1, slope);
      return [Math.cos(a) / l, slope / l, Math.sin(a) / l];
    };
    const R = Math.max(rb, rt);
    for (let i = 0; i < seg; i++) {
      const n = nr(i + 0.5);
      const around = (p: V3): [number, number] => {
        const near = Math.hypot(p[0] - Math.cos((i / seg) * 6.2832) * Math.hypot(p[0], p[2]), p[2] - Math.sin((i / seg) * 6.2832) * Math.hypot(p[0], p[2])) < 1e-3;
        return [p[1], ((near ? i : i + 1) / seg) * 6.283 * R];
      };
      if (rt > 1e-3) this.face(m, [pt(i, false), pt(i + 1, false), pt(i + 1, true), pt(i, true)], n, c, k, around, s, seed, [nr(i), nr(i + 1), nr(i + 1), nr(i)]);
      else this.face(m, [pt(i, false), pt(i + 1, false), pt(i, true)], n, c, k, around, s, seed, [nr(i), nr(i + 1), n]);
    }
    const uv = (p: V3): [number, number] => [p[0], p[2]];
    for (const top of [false, true]) {
      if ((top ? rt : rb) < 1e-3) continue;
      const ring: V3[] = [];
      for (let i = 0; i < seg; i++) ring.push(pt(i, top));
      this.face(m, ring, [0, top ? 1 : -1, 0], c, top ? () => 1.12 : k, uv, s, seed);
    }
  }

  /** Belka między dwoma punktami. */
  beam(a: V3, b: V3, t: number, hex: number, o: Opts = {}): void {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz);
    this.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - t / 2, (a[2] + b[2]) / 2, t, t, l, hex,
      { ...o, ry: Math.atan2(dx, dz), rx: -Math.asin(dy / l) });
  }

  /** Graniastosłup o trójkątnym lub dowolnym wypukłym przekroju XY, wyciągnięty w Z. */
  extrude(pts: [number, number][], z0: number, z1: number, hex: number, o: Opts = {}): void {
    const c = this.color(hex, o.jitter ?? 0.06).clone(), s = SURF[o.kind ?? 'wood'], seed = this.rng() * 50;
    const cx = pts.reduce((q, p) => q + p[0], 0) / pts.length, cy = pts.reduce((q, p) => q + p[1], 0) / pts.length;
    const uv = (p: V3): [number, number] => [p[0], p[1]], k = (): number => 1;
    for (const [z, sg] of [[z0, -1], [z1, 1]] as const)
      this.face(this.m, pts.map((p): V3 => [p[0], p[1], z]), [0, 0, sg], c, k, uv, s, seed);
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const out: V3 = [(p[0] + q[0]) / 2 - cx, (p[1] + q[1]) / 2 - cy, 0];
      this.face(this.m, [[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]], out, c, k, (v) => [v[2], v[0] + v[1]], s, seed);
    });
  }

  /**
   * Ciosana skała: przekrój wycięty losowymi płaszczyznami, każda warstwa lekko cofnięta.
   * Nie wychodzi poza promień r. taper = zwężenie u góry, tiers = liczba półek.
   */
  crag(x: number, y: number, z: number, r: number, h: number, o: { hex: number; tiers: number; taper: number; seg?: number; cuts?: number; dome?: number }): void {
    const seg = Math.ceil((o.seg ?? 16) * (this.coarse ? 0.5 : 1)), m = this.local(x, y, z, {}), seed = this.rng() * 50, rnd = this.rng;
    const planes = Array.from({ length: o.cuts ?? 7 }, (_, i) => ({
      a: ((i + rnd() * 0.85) / (o.cuts ?? 7)) * Math.PI * 2, d: 0.7 + rnd() * 0.3, lean: rnd() * o.taper * 1.3,
      // Półka cofa każdą ścianę w innym stopniu: warstwy nie są współśrodkowe
      steps: Array.from({ length: o.tiers }, () => (rnd() < 0.55 ? rnd() * 0.13 : 0)),
    }));
    const ring = (t: number, tier: number, shrink: number): V3[] => Array.from({ length: seg }, (_, i): V3 => {
      const a = (i / seg) * Math.PI * 2;
      let q = 1;
      for (const p of planes) {
        const c = Math.cos(a - p.a);
        if (c <= 0.05) continue;
        let d = p.d - p.lean * t;
        for (let k = 1; k <= tier; k++) d -= p.steps[k];
        q = Math.min(q, Math.max(0.2, d) / c);
      }
      q *= shrink * r;
      const wob = t > 0 && t < 1 ? (Math.sin(a * 2 + seed + tier * 1.7) * 0.7 + Math.sin(a * 5 + seed) * 0.3) * Math.min(0.045, 0.22 / h) : 0;
      return [Math.cos(a) * q, h * Math.min(0.985, t + wob) + (t === 1 ? h * 0.015 : 0), Math.sin(a) * q];
    });
    const rings: V3[][] = [ring(0, 0, 1)];
    for (let i = 0; i < o.tiers; i++) {
      const top = i === o.tiers - 1 ? 1 - (o.dome ?? 0.05) : (i + 1 + (rnd() - 0.5) * 0.4) / o.tiers;
      rings.push(ring(top, i, 0.995));
      if (i < o.tiers - 1) rings.push(ring(top + 0.035, i + 1, 0.95));
    }
    rings.push(ring(1, o.tiers - 1, 1 - (o.dome ?? 0.05) * 1.9));
    const c = this.color(o.hex, 0.08).clone(), one = (): number => 1, uv = (p: V3): [number, number] => [p[0] + p[2], p[1]], out: V3 = [0, 1, 0];
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) {
      const n = (i + 1) % seg, a = rings[j][i], b = rings[j][n], c2 = rings[j + 1][n], d = rings[j + 1][i];
      this.face(m, [a, b, c2], out, c, one, uv, SURF.rock, seed, undefined, true);
      this.face(m, [a, c2, d], out, c, one, uv, SURF.rock, seed, undefined, true);
    }
    // Punkty jednego cięcia są współliniowe, więc normalnej nie wolno liczyć z trójkąta
    const lid = rings[rings.length - 1];
    this.face(m, lid, out, c, one, uv, SURF.rock, seed, lid.map(() => out), true);
  }

  /** Kryształ o płaskich ściankach: słupek rozszerzony ku górze i ścięty ostrzem. uv = wysokość 0..1 i odcień ścianki. */
  gem(x: number, y: number, z: number, r: number, h: number, hex: number, o: Opts & { seg?: number } = {}): void {
    const m = this.local(x, y, z, o), seg = o.seg ?? 6, c = this.color(hex, o.jitter ?? 0.08).clone(), turn = this.rng() * 6.28, seed = this.rng() * 50;
    const level = (q: number, t: number): V3[] => Array.from({ length: seg }, (_, i): V3 => {
      const a = turn + (i / seg) * Math.PI * 2;
      return [Math.cos(a) * q, h * t, Math.sin(a) * q];
    });
    const a = level(r * 0.72, 0), b = level(r, 0.66), tip: V3 = [r * 0.18, h, r * 0.1];
    for (let i = 0; i < seg; i++) {
      const tone = this.rng();
      if (this.coarse && r < 0.16) continue;
      const n = (i + 1) % seg, out: V3 = [a[i][0] + a[n][0], 0, a[i][2] + a[n][2]], uv = (p: V3): [number, number] => [p[1] / h, tone];
      this.face(m, [a[i], a[n], b[n], b[i]], out, c, () => 1, uv, SURF.crystal, seed);
      this.face(m, [b[i], b[n], tip], out, c, () => 1, uv, SURF.crystal, seed);
    }
  }

  /** Czworokąt z wycinkiem atlasu szyldów, przodem do +Z. rect = u0,v0,u1,v1. */
  decal(x: number, y: number, z: number, w: number, h: number, rect: readonly [number, number, number, number], o: Opts & { glow?: number } = {}): void {
    const m = this.local(x, y + h / 2, z, o), c = this.c.setRGB(1, 1, 1).clone();
    const p: V3[] = [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]];
    this.face(m, p, [0, 0, 1], c, () => 1,
      (q) => [q[0] < 0 ? rect[0] : rect[2], q[1] < 0 ? rect[1] : rect[3]], SURF.sign, o.glow ?? 0);
  }

  build(): BuiltGeometry {
    const g = new BufferGeometry();
    const set = (name: string, k: keyof Batch, n: number): void => {
      const a = this.cast[k], out = new Float32Array(a.length + this.skin[k].length);
      out.set(a); out.set(this.skin[k], a.length);
      g.setAttribute(name, new BufferAttribute(out, n));
    };
    set('position', 'pos', 3); set('normal', 'nor', 3); set('color', 'col', 3);
    set('aDet', 'det', 4); set('aFade', 'fad', 1);
    g.computeBoundingSphere();
    return { geometry: g, casting: this.cast.pos.length / 3 };
  }
}
