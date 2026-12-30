import { Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, Euler } from 'three';
import { rbox } from '../geo';
import { rand } from '../math';

const N = 17;
const m = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3(), col = new Color();

/** Bryłki z fizyką: łuski, drzazgi, deski, odłamki. Jeden InstancedMesh. */
export class Debris {
  readonly mesh: InstancedMesh;
  private d: Float32Array;
  private n = 0;
  limit: number;
  constructor(private max: number) {
    this.d = new Float32Array(max * N);
    this.limit = max;
    this.mesh = new InstancedMesh(rbox(1, 1, 1, 0.12, 1), new MeshStandardMaterial({ roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.02 }), max);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.setColorAt(0, col.set(0xffffff));
    this.mesh.instanceColor!.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.count = 0;
  }
  setLimit(l: number): void { this.limit = Math.min(l, this.max); this.n = Math.min(this.n, this.limit); }
  emit(c: Color, x: number, y: number, z: number, vx: number, vy: number, vz: number, sx: number, sy: number, sz: number, life: number): void {
    if (this.n >= this.limit) return;
    const d = this.d;
    let i = this.n++ * N;
    d[i++] = x; d[i++] = y; d[i++] = z; d[i++] = vx; d[i++] = vy; d[i++] = vz;
    d[i++] = rand(0, 6); d[i++] = rand(0, 6); d[i++] = rand(-14, 14); d[i++] = rand(-14, 14);
    d[i++] = sx; d[i++] = sy; d[i++] = sz; d[i++] = life * rand(0.8, 1.2);
    d[i++] = c.r; d[i++] = c.g; d[i] = c.b;
  }
  update(dt: number): void {
    const d = this.d;
    for (let k = 0; k < this.n; k++) {
      const i = k * N;
      if ((d[i + 13] -= dt) <= 0) {
        const last = --this.n;
        if (last !== k) d.copyWithin(i, last * N, last * N + N);
        k--;
        continue;
      }
      d[i + 4] -= 16 * dt;
      d[i] += d[i + 3] * dt; d[i + 1] += d[i + 4] * dt; d[i + 2] += d[i + 5] * dt;
      d[i + 6] += d[i + 8] * dt; d[i + 7] += d[i + 9] * dt;
      const half = Math.min(d[i + 10], d[i + 11], d[i + 12]) / 2 + 0.01;
      if (d[i + 1] < half) {
        d[i + 1] = half;
        const f = d[i + 4] < -1.2 ? 0.55 : 0;
        d[i + 4] *= -0.32; d[i + 3] *= f; d[i + 5] *= f; d[i + 8] *= f; d[i + 9] *= f;
        // Po osiadaniu leży płasko
        if (f === 0) { d[i + 4] = 0; d[i + 6] = Math.round(d[i + 6] / Math.PI) * Math.PI; }
      }
      const fade = Math.min(1, d[i + 13] * 3);
      m.compose(p.set(d[i], d[i + 1], d[i + 2]), q.setFromEuler(e.set(d[i + 6], d[i + 7], 0)), s.set(d[i + 10] * fade, d[i + 11] * fade, d[i + 12] * fade));
      this.mesh.setMatrixAt(k, m);
      this.mesh.setColorAt(k, col.setRGB(d[i + 14], d[i + 15], d[i + 16]));
    }
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n > 0) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
  }
  clear(): void { this.n = 0; }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as MeshStandardMaterial).dispose(); this.mesh.dispose(); }
}
