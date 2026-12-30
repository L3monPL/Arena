import {
  BufferAttribute, BufferGeometry, CustomBlending, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor,
  RedFormat, RepeatWrapping, ShaderMaterial, Vector2, Vector3, type IUniform, type Scene,
} from 'three';
import type { ZoneView } from '../../../shared/types';
import type { Quality } from '../../contracts';
import { clamp, damp, TAU } from '../math';

const SEG = 128;
/** Dalej niż sięga kamera z promu, gdy koło zamknie się w przeciwległym rogu mapy. */
const FAR = 360;
/** Kolejność w przebiegu nieprzezroczystym: świat (0), burza, a na niej postacie i łup. */
const HAZE_ORDER = 1, WALL_ORDER = 2;
export const ABOVE_STORM = 3;
/** Poniżej tego promienia następnego koła nie ma czego pokazywać. */
const MIN_NEXT = 0.3;

const OUT = `
  #ifndef TONE_MAPPING
  gl_FragColor.rgb *= 2.0;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
/** Nad przepaścią i skałami poza areną nie ma linii ani ściany. */
const INSIDE = 'float inside = 1.0 - smoothstep(uHalf - 0.4, uHalf + 0.5, max(abs(vW.x), abs(vW.y)));';

const HAZE_VERT = `
uniform vec2 uC; uniform float uR; varying vec2 vW; varying float vTop;
void main(){
  vTop = position.z;
  // Przy zamykającym się kole pas przejścia też znika: na końcu obłok okrywa wszystko
  float off = position.y > 0.0 && position.y < 50.0 ? position.y * smoothstep(0.0, 6.0, uR) + 0.01 : position.y;
  vW = uC + vec2(cos(position.x), sin(position.x)) * max(0.0, uR + off);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW.x, 0.05, vW.y, 1.0);
  // Druga część leży tuż przed kamerą, więc okrywa też dachy i skały
  if (vTop > 0.5) gl_Position.z = -0.999 * gl_Position.w;
}`;
const HAZE_FRAG = `
uniform sampler2D uNoise; uniform vec2 uC; uniform float uR, uTime, uHalf, uFine; varying vec2 vW; varying float vTop;
void main(){
  float d = distance(vW, uC) - uR, w = fwidth(d), k = smoothstep(0.0, 6.0, uR);
  // Jedna próbka na piksel: z niej są i kłęby jonów, i ich jasność
  float n = texture2D(uNoise, vec2(vW.x * 0.026 + vW.y * 0.009 - uTime * 0.05, vW.y * 0.05 - vW.x * 0.014 + uTime * 0.022)).r;
  float a = 0.5 + 0.1 * smoothstep(0.0, 14.0, d) + (n - 0.5) * 0.3;
  // Przy granicy obłok leży tylko na ziemi, dalej okrywa wszystko; razem zawsze jedna warstwa
  float top = a * smoothstep(2.5 * k, 7.0 * k + 0.01, d);
  ${INSIDE}
  a = vTop > 0.5 ? top : (a - top) / (1.0 - top) * smoothstep(-w, w, d) * inside;
  vec3 c = mix(vec3(0.012, 0.005, 0.035), vec3(0.075, 0.024, 0.25), smoothstep(0.3, 0.85, n));
  if (uFine > 0.5) {
    // Błyski w głębi obłoku zapalają się kolejno w różnych miejscach; same iskry rysuje Bolts
    float lit = pow(0.5 + 0.5 * sin(uTime * 1.9 + vW.x * 0.19 + sin(vW.y * 0.23 + uTime * 0.7) * 2.0), 12.0);
    c += vec3(0.06, 0.1, 0.32) * lit * n;
  }
  if (vTop < 0.5) {
    float line = (1.0 - smoothstep(0.07, 0.07 + w * 1.5, abs(d))) * inside * smoothstep(0.0, 1.5, uR);
    float glow = exp(-max(d, 0.0) * 1.6) * step(0.0, d) * 0.35 * inside * smoothstep(0.0, 1.5, uR);
    c = mix(c, vec3(0.12, 0.78, 1.0), max(line, glow));
    a = max(a, line * 0.95);
  }
  if (a < 0.004) discard;
  gl_FragColor = vec4(c, 1.0);${OUT}
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`;

const WALL_VERT = `
uniform vec2 uC; uniform float uR, uH; varying vec2 vW; varying float vA; varying float vH;
void main(){
  vA = position.x / ${TAU.toFixed(5)}; vH = position.y;
  // Ściana odchylona na zewnątrz: od strony kamery nie zasłania wnętrza koła
  vW = uC + vec2(cos(position.x), sin(position.x)) * (uR + vH * uH * 0.62);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW.x, 0.05 + vH * uH, vW.y, 1.0);
}`;
const WALL_FRAG = `
uniform sampler2D uNoise; uniform float uR, uTime, uHalf, uFine; varying vec2 vW; varying float vA; varying float vH;
void main(){
  // Dwie skale wzoru przenikają się, żeby kłęby nie rozciągały się wraz ze zmianą promienia
  float lod = log2(max(1.0, uR * 0.45)), k = exp2(floor(lod)), v = vH * 0.42 - uTime * 0.05;
  float n = texture2D(uNoise, vec2(vA * k - uTime * 0.045 + vH * 0.1, v)).r;
  if (uFine > 0.5) n = mix(n, texture2D(uNoise, vec2(vA * k * 2.0 - uTime * 0.045 + vH * 0.1, v)).r, fract(lod));
  ${INSIDE}
  float a = smoothstep(vH * 0.75, vH * 0.75 + 0.42, n) * (1.0 - vH * vH) * 0.8 * inside * smoothstep(0.0, 3.0, uR);
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(vec3(0.06, 0.015, 0.24), vec3(0.11, 0.17, 0.7), clamp(n * 0.9 + vH * 0.35 - 0.1, 0.0, 1.0)), 1.0);${OUT}
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`;

const NEXT_VERT = `
uniform vec3 uN; varying vec2 vW; varying float vA; varying float vS;
void main(){
  vA = position.x; vS = position.y;
  vW = uN.xy + vec2(cos(vA), sin(vA)) * (uN.z + vS * 0.1);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW.x, 0.06, vW.y, 1.0);
}`;
const NEXT_FRAG = `
uniform vec3 uN; uniform float uAlpha, uHalf; varying vec2 vW; varying float vA; varying float vS;
void main(){
  // Długie, pomarańczowe kreski: krótkie ma okrąg zasięgu broni
  float n = max(6.0, floor(uN.z * 6.2832 / 3.2)), t = abs(fract(vA / 6.2832 * n) - 0.5) * 2.0, w = fwidth(vA) / 6.2832 * n * 2.0;
  ${INSIDE}
  float a = smoothstep(0.4 - w, 0.4 + w, t) * (1.0 - smoothstep(0.45, 1.0, abs(vS))) * inside * uAlpha * 0.85;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vec3(1.0, 0.36, 0.1), a);${OUT}
}`;

/** Obręcz z podanych rzędów; przeznaczenie dwóch pozostałych współrzędnych zależy od shadera. */
function band(rows: readonly (readonly [number, number])[], breaks: readonly number[] = []): BufferGeometry {
  const pos: number[] = [], idx: number[] = [], n = rows.length;
  for (let i = 0; i <= SEG; i++) for (const [a, b] of rows) pos.push((i / SEG) * TAU, a, b);
  for (let i = 0; i < SEG; i++) for (let j = 0; j < n - 1; j++) {
    if (breaks.includes(j)) continue;
    const k = i * n + j;
    idx.push(k, k + 1, k + n, k + 1, k + n + 1, k + n);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  return g;
}

/** Mały kafelkowy szum: kłęby i smugi bez liczenia fbm w pikselu. */
function noise(size = 128): DataTexture {
  const acc = new Float32Array(size * size), out = new Uint8Array(size * size);
  let seed = 4711, amp = 1, total = 0;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let cells = 4; cells <= 32; cells *= 2) {
    const g = Float32Array.from({ length: cells * cells }, rnd), s = (t: number): number => t * t * (3 - 2 * t);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells, fy = (y / size) * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = s(fx - ix), ty = s(fy - iy);
      const v = (a: number, b: number): number => g[(b % cells) * cells + (a % cells)];
      const p = v(ix, iy) + (v(ix + 1, iy) - v(ix, iy)) * tx, q = v(ix, iy + 1) + (v(ix + 1, iy + 1) - v(ix, iy + 1)) * tx;
      acc[y * size + x] += (p + (q - p) * ty) * amp;
    }
    total += amp; amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] = clamp(((acc[i] / total - 0.5) * 1.9 + 0.5) * 255, 0, 255);
  const t = new DataTexture(out, size, size, RedFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Burza jonowa wokół bezpiecznego koła: obłok z wyładowaniami, ściana na granicy i zapowiedź następnego koła. Trzy wywołania rysowania. */
export class StormZone {
  private map = noise();
  private c = new Vector2();
  private next = new Vector3();
  private u = { uNoise: { value: this.map }, uC: { value: this.c }, uR: { value: 1 }, uH: { value: 5 }, uTime: { value: 0 }, uHalf: { value: 42 }, uFine: { value: 1 } };
  private nextAlpha: IUniform<number> = { value: 0 };
  private haze: Mesh<BufferGeometry, ShaderMaterial>;
  private wall: Mesh<BufferGeometry, ShaderMaterial>;
  private ring: Mesh<BufferGeometry, ShaderMaterial>;

  constructor(scene: Scene, half: number, q: Quality) {
    this.u.uHalf.value = half;
    // CustomBlending bez `transparent` zostaje w przebiegu nieprzezroczystym, więc postacie rysują się już na obłoku i nie giną w burzy
    const blend = { depthWrite: false, side: 2, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;
    this.haze = new Mesh(band([[-0.5, 0], [7, 0], [2.5, 1], [7, 1], [FAR, 1]], [1]), new ShaderMaterial({ vertexShader: HAZE_VERT, fragmentShader: HAZE_FRAG, uniforms: this.u, ...blend }));
    this.wall = new Mesh(band([[0, 0], [1, 0]]), new ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: WALL_FRAG, uniforms: this.u, ...blend }));
    this.ring = new Mesh(band([[-1, 0], [1, 0]]), new ShaderMaterial({
      vertexShader: NEXT_VERT, fragmentShader: NEXT_FRAG, uniforms: { uN: { value: this.next }, uAlpha: this.nextAlpha, uHalf: this.u.uHalf },
      transparent: true, depthWrite: false, side: 2,
    }));
    this.haze.renderOrder = HAZE_ORDER; this.wall.renderOrder = WALL_ORDER; this.ring.renderOrder = 1;
    for (const m of [this.haze, this.wall, this.ring]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
    this.setQuality(q);
  }
  setHalf(half: number): void { this.u.uHalf.value = half; }
  setQuality(q: Quality): void { this.u.uFine.value = q === 'low' ? 0 : 1; }

  update(z: ZoneView | null, dt: number): void {
    this.haze.visible = this.wall.visible = this.ring.visible = z !== null;
    if (!z) { this.nextAlpha.value = 0; return; }
    const r = Math.max(0, z.r), n = this.next, a = this.nextAlpha;
    this.u.uTime.value = (this.u.uTime.value + dt) % 1000;
    this.c.set(z.x, z.z);
    this.u.uR.value = r;
    // Małe koło dostaje niższą ścianę, inaczej lej zasłoniłby walkę
    this.u.uH.value = 2.2 + 2.8 * clamp(r / 20, 0, 1);
    this.wall.visible = r > 0.05;
    // Nowe koło pojawia się płynnie, a nie przeskakuje z poprzedniego miejsca
    if (n.x !== z.nextX || n.y !== z.nextZ || n.z !== z.nextR) { n.set(z.nextX, z.nextZ, z.nextR); a.value = 0; }
    const gap = Math.hypot(z.x - z.nextX, z.z - z.nextZ) + Math.abs(r - z.nextR);
    a.value = z.nextR > MIN_NEXT ? Math.min(damp(a.value, 1, 4, dt), clamp((gap - 0.3) / 1.5, 0, 1)) : 0;
    this.ring.visible = a.value > 0.01;
  }
  clear(): void { this.update(null, 0); }
  dispose(): void {
    for (const m of [this.haze, this.wall, this.ring]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); }
    this.map.dispose();
  }
}
