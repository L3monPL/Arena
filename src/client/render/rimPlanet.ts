import { BufferAttribute, BufferGeometry, type Material, Mesh, ShaderMaterial } from 'three';
import { Chunks, type Lod } from './chunks';
import type { SharedUniforms } from './materials';
import { SPACE_PAL as P, SPACE_ROCK } from './palette';
import { crystalCluster } from './props/planet';
import { makeRng, pick, range } from './rng';

/** Głębokość, na której leży tło: tyle, by przy ruchu kamery planeta przesuwała się wolniej od skał. */
const DEEP = -46;

/**
 * Gwiazdy, mgławica i trzy ciała niebieskie na płaszczyźnie pod płaskowyżem. Widać je tylko za krawędzią mapy,
 * więc każde leży tam, gdzie pada wzrok ponad daną krawędzią.
 */
function createVoid(half: number, sh: SharedUniforms): Mesh {
  // Zasięg widoku z promu lecącego nad samą krawędzią
  const g = new BufferGeometry(), x = half + 200, n = -half - 180, s = half + 90, c = (a: number, b: number): string => `vec2(${a.toFixed(1)}, ${b.toFixed(1)})`;
  g.setAttribute('position', new BufferAttribute(new Float32Array([-x, DEEP, n, -x, DEEP, s, x, DEEP, s, x, DEEP, n]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const m = new ShaderMaterial({
    uniforms: { uNoise: sh.uNoise, uTime: sh.uTime },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      const float DEEP = ${DEEP.toFixed(1)};
      varying vec2 vP; uniform sampler2D uNoise; uniform float uTime;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      vec3 stars(vec2 p, float k, float gate){ vec2 q = p * k, i = floor(q); float h = hash(i); vec2 c = 0.2 + 0.6 * vec2(hash(i + 3.1), hash(i + 7.7));
        float d = length(q - i - c), b = step(gate, h) * smoothstep(0.10, 0.0, d) * (0.75 + 0.25 * sin(uTime * 1.3 + h * 90.0));
        return b * mix(vec3(0.6, 0.8, 1.0), vec3(1.0, 0.75, 0.95), hash(i + 1.7)) * (0.4 + 1.6 * fract(h * 57.0)); }
      // Kula oświetlona z lewej, z pasami chmur i poświatą atmosfery
      vec4 globe(vec3 ray, vec2 c, float r, vec3 a, vec3 b, vec3 air){
        // Odległość promienia od środka kuli w układzie kamery: rysowana na płaszczyźnie byłaby spłaszczonym owalem
        vec3 to = vec3(c.x, DEEP, c.y) - cameraPosition; vec2 q = (viewMatrix * vec4(ray * dot(to, ray) - to, 0.0)).xy / r; float d = length(q), z = sqrt(max(0.0, 1.0 - d * d));
        float n = texture2D(uNoise, q * vec2(0.10, 0.34) * (1.25 - 0.4 * z) + c * 0.013 + vec2(uTime * 0.0006, 0.0)).r, n2 = texture2D(uNoise, q * vec2(0.22, 0.5) + 0.4).g;
        float light = smoothstep(-0.25, 0.95, dot(vec3(q, z), normalize(vec3(-0.62, 0.35, 0.62))));
        vec3 body = mix(a, b, smoothstep(0.34, 0.66, n * 0.7 + n2 * 0.3)) * (0.06 + 1.05 * light) + air * pow(1.0 - z, 3.0) * light * 0.9;
        float in1 = 1.0 - smoothstep(0.992, 1.004, d), halo = exp(-max(0.0, d - 1.0) * 9.0) * smoothstep(-0.7, 0.8, dot(q / max(d, 0.01), vec2(-0.87, 0.49))) * 0.45;
        return vec4(mix(air * halo, body, in1), max(in1, halo)); }
      void main(){
        vec3 ray = normalize(vec3(vP.x, DEEP, vP.y) - cameraPosition);
        float n = texture2D(uNoise, vP * 0.0045).r, n2 = texture2D(uNoise, vP * 0.011 + 0.3).g;
        vec3 c = vec3(0.010, 0.009, 0.030) + vec3(0.075, 0.022, 0.13) * smoothstep(0.42, 0.85, n) + vec3(0.0, 0.055, 0.085) * smoothstep(0.45, 0.85, n2);
        c += stars(vP, 0.42, 0.90) + stars(vP + 50.0, 0.95, 0.90) * 0.5;
        vec4 g = globe(ray, ${c(9, half - 7)}, 17.0, vec3(0.05, 0.18, 0.36), vec3(0.34, 0.31, 0.55), vec3(0.25, 0.75, 1.0)); c = mix(c, g.rgb, g.a);
        g = globe(ray, ${c(-half - 42, -36)}, 12.0, vec3(0.42, 0.16, 0.34), vec3(0.75, 0.42, 0.40), vec3(1.0, 0.45, 0.75)); c = mix(c, g.rgb, g.a);
        g = globe(ray, ${c(half + 45, -40)}, 9.0, vec3(0.20, 0.20, 0.34), vec3(0.46, 0.47, 0.62), vec3(0.5, 0.6, 1.0)); c = mix(c, g.rgb, g.a);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  // Po całej reszcie: liczą się wtedy tylko piksele, których nic nie zasłania
  mesh.renderOrder = 5;
  return mesh;
}

/** Skraj płaskowyżu: bazaltowe skały i kryształy, a za nimi przepaść z gwiazdami i planetą. */
export function createPlanetRim(half: number, mat: Material, sh: SharedUniforms): Lod {
  const chunks = new Chunks(28), rng = makeRng(7331);
  let seed = 5;
  const rock = (x: number, z: number, r: number, y0: number, y1: number): void => {
    const h = y1 - y0;
    chunks.put(x, z, seed++, (b) => b.crag(x, y0, z, r, h, { hex: pick(b.rng, SPACE_ROCK), tiers: Math.max(1, Math.round(h / 2.2)), taper: 0.34, seg: r > 2.6 ? 18 : 14, cuts: 6, dome: 0.12 }));
  };
  const gems = (x: number, z: number, r: number, h: number): void => { const pink = rng() < 0.38; chunks.put(x, z, seed++, (b) => b.at(x, 0, z, 0, () => crystalCluster(b, r, h, pink))); };
  const rows = [[1.7, 1.9, 1.3, 3], [5.2, 2.9, 2.6, 5.4], [8.4, 3.4, 1.5, 4.6]] as const;
  rows.forEach(([off, r, lo, hi], row) => {
    const step = r * (row === 2 ? 1.05 : 1.4), span = half + off;
    for (let t = -span; t <= span; t += step) for (const side of [0, -1, 1]) {
      if (side && ((row < 2 && t < -half + 1) || t > half + 4)) continue;
      const j = range(rng, -0.35, 0.35) * r, rr = r * range(rng, 0.65, 1.35), out = half + Math.max(off + j * 0.6, rr + 0.15);
      // Od południa skały niskie, żeby nie zasłaniały gracza przy krawędzi
      const k = side ? 1 - 0.65 * Math.max(0, Math.min(1, (t - half + 32) / 30)) : 1, [x, z] = side ? [side * out, t + j] : [t + j, -out];
      // Zewnętrzny rząd schodzi w dół i zasłania prostą krawędź terenu
      if (row < 2 && rng() < 0.17) gems(x, z, Math.min(rr * 0.62, 1.5), range(rng, lo, hi) * k + 1.6);
      else rock(x, z, rr, row === 2 || t > half - 3 ? -12 : -0.4, range(rng, lo, hi) * k);
    }
  });
  for (let x = -half - 8; x <= half + 8; x += 2) {
    const r = range(rng, 1.2, 2.5), z = half + 0.75 + r * 0.5 + range(rng, 0, 0.3);
    rock(x, z, r, -8, range(rng, 0.12, 0.5));
    if (rng() < (Math.abs(x) < 26 ? 0.1 : 0.25)) { const q = range(rng, 1.4, 2.4); rock(x + range(rng, -1, 1), z + 1.6 + q * 0.6, q, -11, range(rng, -5, -1.6)); }
    if (rng() < 0.2) { const hex = rng() < 0.4 ? 0xc23a9e : 0x1f9fc0; chunks.put(x, z + 2, seed++, (b) => b.gem(x, -2.6, z + 1.8, 0.4, 2, hex, { rx: 0.5 })); }
  }
  // Słupki z wiązką światła zamykają arenę od strony przepaści
  for (let x = -half; x <= half; x += 5.6) {
    const z = half + 0.35;
    chunks.put(x, z, seed++, (b) => {
      b.box(x, 0, z, 0.34, 0.95, 0.34, P.hullGrey, { kind: 'metal', bevel: 0.06 });
      b.box(x, 0.93, z, 0.2, 0.12, 0.2, P.orange, { kind: 'glow', bevel: 0.03 });
      if (x + 5.6 <= half) b.box(x + 2.8, 0.7, z, 5.2, 0.05, 0.05, P.cyanDim, { kind: 'glow', bevel: 0 });
    });
  }
  const lod = chunks.build(mat);
  lod.group.add(createVoid(half, sh));
  return lod;
}
