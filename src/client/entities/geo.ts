import {
  BufferAttribute, BufferGeometry, CapsuleGeometry, Color, Euler, ExtrudeGeometry, LatheGeometry, Matrix3, Matrix4,
  Quaternion, Shape, SphereGeometry, SplineCurve, TorusGeometry, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type V3 = [number, number, number];
/** Pary [kość, waga], najwyżej 4. */
export type WeightFn = (p: Vector3) => number[];
export interface PartOpts {
  c: number | ((p: Vector3) => number);
  p?: V3;
  r?: V3;
  s?: V3 | number;
  bone?: number;
  w?: WeightFn;
  rough?: number;
  metal?: number;
  /** Malowany gradient: mnożnik jasności na dole i na górze części. */
  shade?: [number, number];
  /** Odkształcenie w układzie lokalnym części. */
  warp?: (p: Vector3) => void;
}

const v = new Vector3(), n = new Vector3(), q = new Quaternion(), e = new Euler(), col = new Color();
const m4 = new Matrix4(), m3 = new Matrix3(), sc = new Vector3(), pos = new Vector3();

/** Normalne liczone po położeniu, żeby odkształcone bryły obrotowe nie miały szwu. */
function weldNormals(g: BufferGeometry): void {
  g.computeVertexNormals();
  const p = g.getAttribute('position'), nn = g.getAttribute('normal');
  const sums = new Map<string, V3>();
  const key = (i: number): string => `${Math.round(p.getX(i) * 4e3)},${Math.round(p.getY(i) * 4e3)},${Math.round(p.getZ(i) * 4e3)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i), s = sums.get(k) ?? [0, 0, 0];
    s[0] += nn.getX(i); s[1] += nn.getY(i); s[2] += nn.getZ(i);
    sums.set(k, s);
  }
  for (let i = 0; i < p.count; i++) {
    const s = sums.get(key(i))!;
    n.set(s[0], s[1], s[2]).normalize();
    nn.setXYZ(i, n.x, n.y, n.z);
  }
}

/** Skleja wiele części w jedną geometrię z kolorem, materiałem i wagami kości w wierzchołkach. */
export class GeoBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private colr: number[] = [];
  private surf: number[] = [];
  private si: number[] = [];
  private sw: number[] = [];
  private idx: number[] = [];

  add(src: BufferGeometry, o: PartOpts): this {
    const g = src;
    const p = g.getAttribute('position');
    if (o.warp) {
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        o.warp(v);
        p.setXYZ(i, v.x, v.y, v.z);
      }
      weldNormals(g);
    }
    const nn = g.getAttribute('normal');
    const s = o.s ?? 1;
    if (typeof s === 'number') sc.set(s, s, s); else sc.set(...s);
    m4.compose(pos.set(...(o.p ?? [0, 0, 0])), q.setFromEuler(e.set(...(o.r ?? [0, 0, 0]))), sc);
    m3.getNormalMatrix(m4);
    const base = this.pos.length / 3;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < p.count; i++) {
      const y = v.fromBufferAttribute(p, i).applyMatrix4(m4).y;
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    const [s0, s1] = o.shade ?? [0.74, 1.08];
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m4);
      n.fromBufferAttribute(nn, i).applyMatrix3(m3).normalize();
      this.pos.push(v.x, v.y, v.z);
      this.nor.push(n.x, n.y, n.z);
      col.set(typeof o.c === 'number' ? o.c : o.c(v));
      // Lekka nieregularność daje wrażenie malowania ręcznego
      const noise = 1 + 0.05 * Math.sin(v.x * 31 + v.y * 17) * Math.sin(v.z * 27 - v.y * 23);
      const k = (s0 + (s1 - s0) * (hi > lo ? (v.y - lo) / (hi - lo) : 1)) * noise;
      this.colr.push(col.r * k, col.g * k, col.b * k);
      this.surf.push(o.rough ?? 0.82, o.metal ?? 0);
      const w = o.w ? o.w(v) : [o.bone ?? 0, 1];
      for (let j = 0; j < 4; j++) { this.si.push(w[j * 2] ?? 0); this.sw.push(w[j * 2 + 1] ?? 0); }
    }
    const flip = m4.determinant() < 0;
    const ix = g.getIndex();
    const cnt = ix ? ix.count : p.count;
    for (let i = 0; i < cnt; i += 3) {
      const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2;
      this.idx.push(base + a, base + (flip ? c : b), base + (flip ? b : c));
    }
    g.dispose();
    return this;
  }

  /** Ta sama część po obu stronach (odbicie w X). */
  pair(make: () => BufferGeometry, o: PartOpts, boneL: number, boneR: number): this {
    const p = o.p ?? [0, 0, 0], r = o.r ?? [0, 0, 0];
    this.add(make(), { ...o, bone: boneL });
    return this.add(make(), { ...o, p: [-p[0], p[1], p[2]], r: [r[0], -r[1], -r[2]], bone: boneR });
  }

  build(skinned: boolean): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.colr), 3));
    g.setAttribute('aSurf', new BufferAttribute(new Float32Array(this.surf), 2));
    if (skinned) {
      g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(this.si), 4));
      g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(this.sw), 4));
    }
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/** Bryła obrotowa; profil od dołu do góry daje normalne na zewnątrz. round = wygładzenie profilu. */
export function lathe(pts: [number, number][], seg = 20, round = 0, phi0 = 0, phiLen = Math.PI * 2): BufferGeometry {
  let p = pts.map(([r, y]) => new Vector2(r, y));
  if (round > 0) {
    p = new SplineCurve(p).getPoints(round);
    for (const a of p) a.x = Math.max(0, a.x);
  }
  return new LatheGeometry(p, seg, phi0, phiLen);
}
/** Powłoka z grubością: profil zewnętrzny od dołu do góry, wnętrze domknięte. */
export function shell(pts: [number, number][], thick: number, seg: number, round: number, phi0 = 0, phiLen = Math.PI * 2): BufferGeometry {
  const out = new SplineCurve(pts.map(([r, y]) => new Vector2(r, y))).getPoints(round);
  // Wnętrza prawie nie widać, wystarczy co czwarty rząd
  const inner = out.filter((_, i) => i % 4 === 0 || i === out.length - 1).map((a) => new Vector2(Math.max(0.005, a.x - thick), a.y)).reverse();
  return new LatheGeometry([...out, ...inner, out[0].clone()], seg, phi0, phiLen);
}
export const ball = (r: number, w = 16, h = 12): BufferGeometry => new SphereGeometry(r, w, h);
export const capsule = (r: number, len: number, seg = 12): BufferGeometry => new CapsuleGeometry(r, len, seg <= 8 ? 2 : 4, seg);
export const rbox = (w: number, h: number, d: number, r = 0.02, seg = r < 0.021 ? 1 : 2): BufferGeometry =>
  new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const torus = (r: number, t: number, seg = 24, arc = Math.PI * 2): BufferGeometry => new TorusGeometry(r, t, t < 0.02 ? 5 : 8, seg, arc);
/** Walec ze ściętymi krawędziami wzdłuż +Z, od z=0. */
export function rod(r0: number, r1: number, len: number, seg = 14, bevel = 0.008): BufferGeometry {
  const b = Math.min(bevel, len / 3, r0 / 2);
  return new LatheGeometry([[0, 0], [r0 - b, 0], [r0, b], [r1, len - b], [Math.max(0.001, r1 - b), len], [0, len]]
    .map(([r, y]) => new Vector2(r, y)), seg).rotateX(Math.PI / 2);
}
/** Płaski kształt widziany z boku broni: x = do przodu (Z), y = w górę. */
export function slab(pts: [number, number][], thick: number, bevel = 0.012): BufferGeometry {
  const s = new Shape(pts.map(([x, y]) => new Vector2(x, y)));
  const g = new ExtrudeGeometry(s, { depth: Math.max(0.001, thick - bevel * 2), bevelEnabled: true, bevelSize: bevel * 0.8, bevelThickness: bevel, bevelSegments: 2 });
  return g.translate(0, 0, -(thick - bevel * 2) / 2).rotateY(-Math.PI / 2);
}
