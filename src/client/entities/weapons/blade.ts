import { BufferAttribute, BufferGeometry, Color, CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Sphere, Vector3 } from 'three';

/** Początek ostrza przed dłonią i jego długość; z wyciągniętą ręką czubek sięga WEAPONS.saber.range. */
export const BLADE = { z: 0.17, length: 1.85 } as const;
const HALO = 0.3;

/**
 * Prostokąt zwrócony do kamery z kapsułą liczoną w pikselu: rdzeń i poświata w jednym wywołaniu i dwóch trójkątach.
 * Rdzeń zasłania tło, a poświata tylko dodaje światło (mieszanie z premultiplikacją), więc ostrze jest jasne także bez bloomu.
 */
const VERT = `uniform float uLen; uniform float uHalo; varying vec2 vP; varying float vL;
void main(){
  vec3 a = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, b = (modelViewMatrix * vec4(0.0, 0.0, uLen, 1.0)).xyz;
  vec3 d = b - a, eye = normalize(0.5 * (a + b));
  // Długość widoczna z kamery: ostrze skierowane w obiektyw ma być kulą, a nie zniknąć
  vec3 flat3 = d - eye * dot(d, eye);
  float l = length(flat3);
  vec3 ax = l > 1e-4 ? flat3 / l : vec3(1.0, 0.0, 0.0), side = cross(eye, ax);
  float t = position.y;
  vP = vec2(position.x * uHalo, mix(-uHalo, l + uHalo, t)); vL = l;
  vec3 p = mix(a, b, clamp(vP.y / max(l, 1e-4), 0.0, 1.0)) + ax * (t < 0.5 ? -uHalo : uHalo) + side * vP.x;
  gl_Position = projectionMatrix * vec4(p, 1.0);
}`;
/** Szum wartości 0..1, wspólny dla ostrza i łuku zamachu. */
export const NOISE = `float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;
/** uFx = BLADE_FX: 1 niestabilne, 2 pulsujące, 3 ogniste, 4 ciemny rdzeń, 5 iskrzące. */
const FRAG = `uniform vec3 uColor; uniform float uHalo; uniform float uPower; uniform float uAlpha; uniform float uFx; uniform float uTime; varying vec2 vP; varying float vL;
${NOISE}
void main(){
  float x = vP.x, y = vP.y, power = uPower, glow = 1.15, wide = 1.0;
  if (uFx > 0.5 && uFx < 1.5) {
    float beat = floor(uTime * 26.0) * 3.7;
    x += (noise(vec2(y * 11.0, beat)) - 0.5) * 0.11 + (noise(vec2(y * 31.0, beat + 5.0)) - 0.5) * 0.05;
    power *= 0.85 + 0.4 * hash(vec2(beat, 1.0)); glow = 1.7;
  }
  float d = length(vec2(x, y - clamp(y, 0.0, vL)));
  if (uFx > 1.5 && uFx < 2.5) {
    float w = pow(0.5 + 0.5 * sin(y * 8.0 - uTime * 13.0), 2.0);
    wide = mix(0.7, 1.55, w); power *= 0.75 + 0.6 * w; glow = 0.5 + 2.2 * w;
  }
  float s = d / wide;
  float core = 1.0 - smoothstep(0.021, 0.038, s), edge = 1.0 - smoothstep(0.045, 0.078, s);
  float h = max(0.0, 1.0 - d / uHalo);
  vec3 white = mix(uColor, vec3(1.0), 0.86), rim = uColor * 2.2, inner = white * 3.4, haze = uColor;
  if (uFx > 2.5 && uFx < 3.5) {
    // Języki wyższe po jednej stronie szumu, płyną ku czubkowi
    float f = noise(vec2(x * 13.0 + 7.0, y * 6.0 - uTime * 8.0)) * 0.65 + noise(vec2(x * 27.0, y * 13.0 - uTime * 15.0)) * 0.35;
    glow = 6.0 * smoothstep(0.3, 0.75, f + h * 0.35);
    haze = mix(uColor, vec3(1.0, 0.8, 0.35), h * h * 0.6);
  } else if (uFx > 3.5 && uFx < 4.5) {
    s = d / 1.5; edge = 1.0 - smoothstep(0.052, 0.078, s); core = 1.0 - smoothstep(0.028, 0.045, s);
    inner = uColor * 0.02; rim = mix(uColor, vec3(1.0), 0.3) * 3.0; glow = 1.5;
  } else if (uFx > 4.5) {
    float g = smoothstep(0.72, 0.95, noise(vec2(y * 17.0, floor(uTime * 11.0) * 2.3)));
    glow = 0.7 + 6.0 * g; power *= 0.85 + 0.5 * g;
  }
  gl_FragColor = vec4(mix(rim, inner, core) * power, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 halo = haze * h * h * h * glow * power;
  gl_FragColor = vec4(gl_FragColor.rgb * edge + halo * (1.0 - edge), edge) * uAlpha;
}`;

let quad: BufferGeometry | null = null;
function quadGeometry(): BufferGeometry {
  if (!quad) {
    quad = new BufferGeometry();
    quad.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    quad.boundingSphere = new Sphere(new Vector3(0, 0, 1), 1.6);
  }
  return quad;
}

/** Odłożone ostrza: bez żywego materiału three.js zwalnia program i kompiluje go od nowa przy następnym mieczu. */
const spare: Blade[] = [];
export function takeBlade(color: Color, fx: number, order: number): Blade {
  const b = spare.pop() ?? new Blade();
  b.mesh.material.uniforms.uColor.value = color;
  b.mesh.material.uniforms.uFx.value = fx;
  b.mesh.renderOrder = order;
  return b;
}
export function giveBlade(b: Blade): void { b.mesh.removeFromParent(); b.mesh.visible = false; spare.push(b); }
export function disposeBlades(): void {
  for (const b of spare) b.mesh.material.dispose();
  spare.length = 0;
  quad?.dispose(); quad = null;
}

/** Ostrze jednego gracza; program shadera jest wspólny, różnią się tylko uniformy. */
export class Blade {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  constructor() {
    const mat = new ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uColor: { value: new Color() }, uLen: { value: 0 }, uHalo: { value: HALO }, uPower: { value: 1 }, uAlpha: { value: 1 }, uFx: { value: 0 }, uTime: { value: 0 } },
      transparent: true, depthWrite: false, side: 2, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    });
    this.mesh = new Mesh(quadGeometry(), mat);
    this.mesh.position.z = BLADE.z;
    this.mesh.visible = false;
  }
  /** open 0..1 = wysunięcie ostrza. */
  update(open: number, alpha: number, time: number, swing: number): void {
    this.mesh.visible = open > 0.02 && alpha > 0.02;
    const u = this.mesh.material.uniforms;
    u.uLen.value = BLADE.length * open;
    u.uAlpha.value = alpha;
    u.uTime.value = time % 600;
    // Drobne drżenie i mocniejszy błysk w zamachu
    u.uPower.value = 1 + 0.05 * Math.sin(time * 47) + 0.04 * Math.sin(time * 31.7) + swing * 0.35;
  }
}
