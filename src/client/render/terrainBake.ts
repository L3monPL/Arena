import { DataTexture, FloatType, GLSL3, LinearFilter, LinearMipmapLinearFilter, MirroredRepeatWrapping, Mesh, OrthographicCamera, PlaneGeometry, RawShaderMaterial, RGBAFormat, RGFormat, Scene, type Texture, Vector2, Vector3, Vector4, type WebGLRenderer, WebGLRenderTarget } from 'three';
import type { GameMap } from '../../shared/types';
import type { WorldTheme } from './themes/theme';

/** Tekstura obejmuje [-extent, extent]. */
export const terrainExtent = (half: number): number => half + 4;

/**
 * Teren w dwóch teksturach: ostra trzyma jasność i światło własne (RG), a mała sam odcień, na który oko jest mniej czułe.
 * Jedna ostra RGBA dla całej planety zajęłaby dwa razy więcej pamięci.
 */
export interface BakedTerrain { size: number; detail: Texture; tint: Texture; dispose(): void }
const TINT_SIZE = 2048;
/** Kafelki w rzędzie: słabsze GPU nie dostają jednego długiego polecenia, a każdy kafelek liczy tylko pobliskie obiekty. */
const TILES = 12;
/** Tyle metrów od obiektu sięga jego cień, zaspa albo poświata. */
const REACH = 5;

const FRAG = (paint: string, extent: number, boxes: number, roads: number, bushes: number, lamps: number): string => /* glsl */`
precision highp float;
precision highp int;
in vec2 vUv; out vec4 outColor;
uniform vec4 uBox[${boxes}]; uniform vec4 uBoxR[${boxes}];
/** uRoadW: szerokość i stały numer drogi. */
uniform vec4 uRoad[${roads}]; uniform vec2 uRoadW[${roads}];
uniform vec3 uBush[${bushes}]; uniform vec3 uLamp[${lamps}];
uniform int uBoxes, uRoads, uBushes, uLamps;
uniform highp sampler2D uHash;
uniform float uHalf; uniform bool uTint;
const float SIZE = ${(extent * 2).toFixed(1)};
vec4 corners(vec2 p){ return texelFetch(uHash, ivec2(p) & 255, 0); }
float hash(vec2 p){ return corners(floor(p)).x; }
vec2 hash2(vec2 p){ return vec2(hash(p), hash(p + 91.7)); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  vec4 h = corners(i); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * noise(p); p = mat2(1.6,1.2,-1.2,1.6) * p + 3.7; a *= 0.5; } return s; }
// x = najmniejsza odległość od krawędzi komórki, yz = środek, w = losowość
vec4 cells(vec2 p){ vec2 i = floor(p); float d1 = 9.0, d2 = 9.0; vec2 c = vec2(0); float r = 0.0;
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){ vec2 g = i + vec2(x,y); vec2 q = g + 0.15 + 0.7*hash2(g); float d = length(p-q);
    if (d < d1){ d2 = d1; d1 = d; c = q; r = hash(g+7.3); } else if (d < d2) d2 = d; }
  return vec4(d2 - d1, c, r); }
${paint}
void main(){ vec4 g = paint((vUv - 0.5) * SIZE); float m = max(max(g.r, g.g), max(g.b, 0.004)); outColor = uTint ? vec4(g.rgb / m, 1.0) : vec4(m, g.a, 0.0, 1.0); }`;

/** Liczby losowe kratek 256 x 256; w teksel wchodzą cztery rogi kratki, więc szum to jeden odczyt zamiast czterech haszowań. */
function hashTable(): DataTexture {
  const N = 256, at = (x: number, y: number): number => {
    const wrap = (v: number): number => (((v + 128) & 255) - 128) + 32768;
    let n = Math.imul(Math.imul(wrap(x), 1597334677) ^ Math.imul(wrap(y), 3812015801), 1597334677);
    n ^= n >>> 15; n = Math.imul(n, 2246822519); n ^= n >>> 13;
    return (n >>> 0) / 4294967295;
  };
  const one = new Float32Array(N * N), out = new Float32Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) one[y * N + x] = at(x, y);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = (x + 1) & 255, d = ((y + 1) & 255) * N;
    out.set([one[y * N + x], one[y * N + r], one[d + x], one[d + r]], (y * N + x) * 4);
  }
  const t = new DataTexture(out, N, N, RGBAFormat, FloatType);
  t.needsUpdate = true;
  return t;
}

/** Obiekt do namalowania z promieniem opisanym i wartościami uniformów. */
interface Item { x: number; z: number; r: number; v: readonly (Vector2 | Vector3 | Vector4)[] }

/** Jednorazowo maluje cały teren; kolor zapisany w przestrzeni gamma. */
export function bakeTerrain(renderer: WebGLRenderer, map: GameMap, theme: WorldTheme, size: number): BakedTerrain {
  const target = (n: number, format: typeof RGFormat | typeof RGBAFormat): WebGLRenderTarget => {
    const rt = new WebGLRenderTarget(n, n, { format, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
    // Dalej niż tekstura widać lustrzane odbicie zamiast rozciągniętych smug
    rt.texture.wrapS = rt.texture.wrapT = MirroredRepeatWrapping;
    rt.texture.anisotropy = 8;
    return rt;
  };
  const extent = terrainExtent(map.half), tile = (extent * 2) / TILES;
  const lists: Item[][] = [
    map.obstacles.map((o) => {
      const [a, b] = o.shape.type === 'box' ? [o.shape.w / 2, o.shape.d / 2] : [o.shape.r, o.shape.r];
      return { x: o.x, z: o.z, r: Math.hypot(a, b), v: [new Vector4(o.x, o.z, a, b), new Vector4(Math.cos(o.rot), Math.sin(o.rot), o.shape.type === 'circle' ? 1 : 0, o.height)] };
    }),
    map.roads.map((r, i) => ({ x: (r.x1 + r.x2) / 2, z: (r.z1 + r.z2) / 2, r: (Math.hypot(r.x2 - r.x1, r.z2 - r.z1) + r.width) / 2, v: [new Vector4(r.x1, r.z1, r.x2, r.z2), new Vector2(r.width, i)] })),
    map.bushes.map((q) => ({ x: q.x, z: q.z, r: q.r, v: [new Vector3(q.x, q.z, q.r)] })),
    theme.pools(map).map((q) => ({ x: q.x, z: q.y, r: 0, v: [q] })),
  ];
  const near = Array.from({ length: TILES * TILES }, (_, i) => {
    const cx = ((i % TILES) + 0.5) * tile - extent, cz = (Math.floor(i / TILES) + 0.5) * tile - extent;
    return lists.map((l) => l.filter((q) => Math.hypot(Math.max(0, Math.abs(q.x - cx) - tile / 2), Math.max(0, Math.abs(q.z - cz) - tile / 2)) < q.r + REACH));
  });
  const caps = lists.map((_, k) => Math.max(1, ...near.map((n) => n[k].length)));
  const table = hashTable(), u = {
    uHash: { value: table },
    uBox: { value: Array.from({ length: caps[0] }, () => new Vector4()) }, uBoxR: { value: Array.from({ length: caps[0] }, () => new Vector4()) },
    uRoad: { value: Array.from({ length: caps[1] }, () => new Vector4()) }, uRoadW: { value: Array.from({ length: caps[1] }, () => new Vector2()) },
    uBush: { value: Array.from({ length: caps[2] }, () => new Vector3()) }, uLamp: { value: Array.from({ length: caps[3] }, () => new Vector3()) },
    uBoxes: { value: 0 }, uRoads: { value: 0 }, uBushes: { value: 0 }, uLamps: { value: 0 },
    uHalf: { value: map.half }, uTint: { value: false }, uTileO: { value: new Vector2() },
  };
  const slots = [[u.uBox, u.uBoxR], [u.uRoad, u.uRoadW], [u.uBush], [u.uLamp]], counts = [u.uBoxes, u.uRoads, u.uBushes, u.uLamps];
  const mat = new RawShaderMaterial({
    glslVersion: GLSL3, depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: `in vec3 position; in vec2 uv; out vec2 vUv; uniform vec2 uTileO; void main(){ vUv = uTileO + uv / ${TILES.toFixed(1)}; gl_Position = vec4(vUv*2.0-1.0, 0.0, 1.0); }`,
    fragmentShader: FRAG(theme.ground.paint, extent, caps[0], caps[1], caps[2], caps[3]),
  });
  const quad = new Mesh(new PlaneGeometry(1, 1).translate(0.5, 0.5, 0), mat);
  quad.frustumCulled = false;
  const scene = new Scene(), cam = new OrthographicCamera(), detail = target(size, RGFormat), tint = target(Math.min(TINT_SIZE, size), RGBAFormat);
  scene.add(quad);
  const old = renderer.getRenderTarget(), auto = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
  renderer.autoClear = false;
  renderer.shadowMap.autoUpdate = false;
  near.forEach((items, i) => {
    u.uTileO.value.set((i % TILES) / TILES, Math.floor(i / TILES) / TILES);
    items.forEach((list, k) => {
      counts[k].value = list.length;
      list.forEach((q, n) => q.v.forEach((v, s) => { (slots[k][s].value[n] as Vector4).copy(v as Vector4); }));
    });
    for (const rt of [detail, tint]) {
      u.uTint.value = rt === tint;
      rt.texture.generateMipmaps = i === near.length - 1;
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
    }
    renderer.getContext().flush();
  });
  renderer.setRenderTarget(old);
  renderer.autoClear = auto;
  renderer.shadowMap.autoUpdate = shadows;
  quad.geometry.dispose();
  mat.dispose();
  table.dispose();
  return { size, detail: detail.texture, tint: tint.texture, dispose() { detail.dispose(); tint.dispose(); } };
}
