import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, type Group, Mesh, NormalBlending, PlaneGeometry, Points, ShaderMaterial, type Vector3 } from 'three';
import type { SharedUniforms } from './materials';
import { makeRng, range } from './rng';

export interface Atmosphere { group: Group; /** lift: ile razy wyżej niż z ziemi jest kamera. */ update(x: number, z: number, lift: number): void; setDensity(k: number): void }

/** Fragmenty shadera: przesunięcie w czasie, rozmiar punktu, kolor (vec4 z siłą) zależny od odległości d i losu vS. */
export interface MoteLook { drift: string; size: string; color: string }
/** Drobiny pyłu zawijane wokół fokusu, więc wystarcza ich stała, mała liczba. */
export function motes(count: number, center: { value: Vector3 }, time: { value: number }, power: { value: number }, look: MoteLook): Points {
  const rng = makeRng(17), a = new Float32Array(count * 3), s = new Float32Array(count);
  for (let i = 0; i < count; i++) { a.set([rng(), rng(), rng()], i * 3); s[i] = rng(); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(a, 3)); g.setAttribute('aS', new BufferAttribute(s, 1));
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uC: center, uTime: time, uPower: power },
    vertexShader: `attribute float aS; uniform vec3 uC; uniform float uTime, uPower; varying float vA; varying float vS;
      void main(){ vS = aS; vec3 box = vec3(50.0, 7.0, 44.0);
        vec3 p = position * box + ${look.drift};
        p.xz = mod(p.xz - uC.xz + box.xz * 0.5, box.xz) - box.xz * 0.5 + uC.xz;
        p.y = 0.3 + mod(p.y, box.y);
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = (${look.size}) / -mv.z; vA = uPower * (0.35 + 0.65 * abs(sin(uTime * 0.7 + aS * 60.0))); }`,
    fragmentShader: `varying float vA; varying float vS; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = ${look.color}; }`,
  });
  const p = new Points(g, m);
  p.frustumCulled = false;
  return p;
}

/** Niskie smugi kurzu sunące nad gruntem. */
export function wisps(count: number, half: number, sh: SharedUniforms, color: string, power: number): Mesh {
  const rng = makeRng(29), base = new PlaneGeometry(1, 1), pos: number[] = [], uv: number[] = [], off: number[] = [];
  for (let i = 0; i < count; i++) {
    const o = [range(rng, -half, half), range(rng, -half, half), rng()];
    for (const k of [0, 2, 1, 2, 3, 1]) {
      pos.push(base.attributes.position.getX(k), 0, -base.attributes.position.getY(k));
      uv.push(base.attributes.uv.getX(k), base.attributes.uv.getY(k)); off.push(...o);
    }
  }
  base.dispose();
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('aO', new BufferAttribute(new Float32Array(off), 3));
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: NormalBlending, side: DoubleSide,
    uniforms: { uTime: sh.uTime, uNoise: sh.uNoise },
    vertexShader: `attribute vec3 aO; uniform float uTime; varying vec2 vUv; varying float vA; varying float vS;
      void main(){ vUv = uv; vS = aO.z; float H = ${half.toFixed(1)}; float x = mod(aO.x + H + uTime * (0.9 + aO.z), 2.0 * H) - H;
        vA = smoothstep(H, H - 8.0, abs(x));
        vec3 p = vec3(x, 0.35 + aO.z * 0.5, aO.y) + position * vec3(11.0 + 5.0 * aO.z, 1.0, 4.0 + 2.0 * aO.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime; varying vec2 vUv; varying float vA; varying float vS;
      void main(){ vec2 c = vUv * 2.0 - 1.0; float e = max(0.0, 1.0 - dot(c, c));
        float n = texture2D(uNoise, vUv * vec2(0.35, 0.16) + vec2(-uTime * 0.012, vS * 7.0)).r;
        gl_FragColor = vec4(${color}, e * smoothstep(0.42, 0.85, n) * ${power.toFixed(2)} * vA); }`,
  });
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}
