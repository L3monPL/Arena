import { BufferAttribute, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, ShaderMaterial, ZeroFactor, type Color } from 'three';
import { SABER, WEAPONS } from '../../../shared/config';
import { NOISE } from '../weapons/blade';

const SEG = 28, MAX = 16;
const ARC = WEAPONS.saber.melee?.arc ?? 1, RANGE = WEAPONS.saber.range;
/** Łuk gaśnie chwilę po zakończeniu zamachu. */
const LIFE = SABER.time * 1.35;

const VERT = `
attribute vec4 aAt; attribute vec3 aT; attribute vec3 aC; varying vec2 vQ; varying float vT; varying vec3 vC; varying float vS;
void main(){
  vQ = position.xy; vT = aT.x; vS = aT.z; vC = aC;
  float a = aAt.w + (position.x * 2.0 - 1.0) * ${ARC.toFixed(3)} * aT.y, r = mix(0.75, ${RANGE.toFixed(2)}, position.y);
  // Ostrze schodzi w trakcie cięcia, więc łuk jest lekko pochylony
  gl_Position = projectionMatrix * viewMatrix * vec4(aAt.x + cos(a) * r, aAt.y + 0.3 - 0.45 * position.x, aAt.z + sin(a) * r, 1.0);
}`;
const FRAG = `
varying vec2 vQ; varying float vT; varying vec3 vC; varying float vS;
${NOISE}
void main(){
  // Ten sam przebieg co ruch ostrza w animatorze: szybki start, hamowanie na końcu
  float k = min(1.0, vT * ${(LIFE / SABER.time).toFixed(3)}), head = 0.5 + (0.5 - pow(1.0 - k, 2.4)) * ${((ARC + 0.35) / ARC).toFixed(3)}, behind = head - vQ.x;
  if (behind < 0.0) discard;
  float trail = exp(-behind * 2.6) * (1.0 - smoothstep(0.55, 1.0, vT));
  float edge = smoothstep(1.0, 0.93, vQ.y) * smoothstep(0.25, 0.95, vQ.y);
  float rim = smoothstep(0.8, 0.92, vQ.y) * smoothstep(1.0, 0.96, vQ.y);
  float blade = exp(-behind * 26.0) * smoothstep(0.0, 0.12, vQ.y) * (1.0 - smoothstep(0.5, 0.65, vT));
  vec3 c = vC * edge * trail * 0.75 + mix(vC, vec3(1.0), 0.25) * rim * trail + mix(vC, vec3(1.0), 0.5) * blade * 0.7;
  // Te same efekty co na ostrzu (BLADE_FX), rozciągnięte wzdłuż łuku
  if (vS > 4.5) c *= 0.7 + 5.0 * smoothstep(0.8, 1.0, noise(vec2(vQ.x * 70.0, vQ.y * 16.0 + vT * 9.0)));
  else if (vS > 3.5) c = vC * trail * (rim * 2.4 + 0.12 * edge) + vC * blade * 0.4;
  else if (vS > 2.5) c = c * 0.55 + mix(vC, vec3(1.0, 0.75, 0.3), 0.45) * trail * 2.2 * smoothstep(0.42, 0.8, noise(vec2(vQ.x * 24.0 + vT * 3.0, vQ.y * 9.0 - vT * 9.0))) * smoothstep(0.1, 0.8, vQ.y) * smoothstep(1.0, 0.94, vQ.y);
  else if (vS > 1.5) c *= 0.35 + 1.4 * pow(0.5 + 0.5 * sin(behind * 46.0 + vT * 12.0), 2.0);
  else if (vS > 0.5) {
    float beat = floor(vT * 14.0) * 5.3, a = 0.45 + 0.5 * noise(vec2(vQ.x * 22.0, beat)), b = 0.3 + 0.65 * noise(vec2(vQ.x * 31.0, beat + 40.0));
    float arcs = smoothstep(0.05, 0.0, abs(vQ.y - a)) + smoothstep(0.04, 0.0, abs(vQ.y - b));
    c = c * 0.55 + mix(vC, vec3(1.0), 0.45) * arcs * trail * 1.5;
  }
  gl_FragColor = vec4(c, 1.0);
  #ifndef TONE_MAPPING
  gl_FragColor.rgb *= 2.0;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

interface Slash { id: string; x: number; z: number; a: number; t: number; dir: number; c: Color; fx: number }

/** Świetliste łuki zamachów mieczem, dokładnie w kształcie pola trafienia; jeden draw call na wszystkie. */
export class Slashes {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private list: Slash[] = [];
  private at = new InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(DynamicDrawUsage);
  private tm = new InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(DynamicDrawUsage);
  private col = new InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(DynamicDrawUsage);

  constructor() {
    const pos: number[] = [], idx: number[] = [], g = new InstancedBufferGeometry();
    for (let i = 0; i <= SEG; i++) {
      pos.push(i / SEG, 0, 0, i / SEG, 1, 0);
      if (i < SEG) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aAt', this.at); g.setAttribute('aT', this.tm); g.setAttribute('aC', this.col);
    g.setIndex(idx);
    // Samo dodawanie światła, bez zmiany alfy: podgląd w menu leży na przezroczystym płótnie
    this.mesh = new Mesh(g, new ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: 2,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
  }
  /** dir: 1 = zamach w stronę rosnącego kąta, -1 = w przeciwną. */
  add(id: string, x: number, z: number, angle: number, dir: number, c: Color, fx = 0): void {
    if (this.list.length >= MAX) this.list.shift();
    this.list.push({ id, x, z, a: angle, t: 0, dir, c, fx });
  }
  /** Łuk idzie za postacią, bo w trakcie zamachu można biec. */
  follow(id: string, x: number, z: number): void { for (const s of this.list) if (s.id === id) { s.x = x; s.z = z; } }
  update(dt: number): void {
    let n = 0;
    for (const s of this.list) {
      s.t += dt / LIFE;
      if (s.t >= 1) continue;
      this.list[n] = s;
      this.at.setXYZW(n, s.x, 1, s.z, s.a);
      this.col.setXYZ(n, s.c.r, s.c.g, s.c.b);
      this.tm.setXYZ(n++, s.t, s.dir, s.fx);
    }
    this.list.length = n;
    this.mesh.visible = n > 0;
    this.mesh.geometry.instanceCount = n;
    if (n) { this.at.needsUpdate = true; this.tm.needsUpdate = true; this.col.needsUpdate = true; }
  }
  clear(): void { this.list.length = 0; this.mesh.visible = false; }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
