import { BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedMesh, MathUtils, Matrix4, MeshLambertMaterial, Color, Quaternion, Vector3, Euler } from 'three';
import { pushOut } from '../../shared/movement';
import type { BushZone, GameMap } from '../../shared/types';
import { COMMON_GLSL, type SharedUniforms } from './materials';
import { makeRng, range, type Rng } from './rng';
import type { FoliageLook, WorldTheme } from './themes/theme';

export interface Foliage { group: Group; /** lift: ile razy wyżej niż z ziemi jest kamera. */ update(x: number, z: number, lift: number, dt: number): void; setDensity(k: number): void }

/** Kępa wygiętych źdźbeł; normalne w górę dają miękkie, malarskie światło. */
function tuft(rng: Rng, { blades, spread, h, width }: FoliageLook['tall']): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], tip: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = rng() * 6.283, d = Math.sqrt(rng()) * spread, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const f = rng() * 3.1416, wx = Math.cos(f) * width, wz = Math.sin(f) * width, len = h * range(rng, 0.62, 1.05);
    const lean = range(rng, 0.12, 0.42) * h, lx = Math.cos(a) * lean, lz = Math.sin(a) * lean;
    const lv = [[0, 1], [0.55, 0.8], [1, 0]] as const;
    const p = (t: number, w: number, s: number): number[] => [x + lx * t * t + wx * w * s, len * t, z + lz * t * t + wz * w * s];
    const quad = [[0, -1], [0, 1], [1, 1], [0, -1], [1, 1], [1, -1], [1, -1], [1, 1], [2, 0]] as const;
    for (const [l, s] of quad) {
      pos.push(...p(lv[l][0], lv[l][1], s));
      const nx = Math.cos(a) * 0.5, nz = Math.sin(a) * 0.5, n = Math.hypot(nx, 1, nz);
      nor.push(nx / n, 1 / n, nz / n);
      tip.push(lv[l][0]);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aTip', new BufferAttribute(new Float32Array(tip), 1));
  return g;
}

/** keep: ile kęp zostaje; ostatnie z nich maleją płynnie zamiast znikać. */
function grassMaterial(sh: SharedUniforms, theme: WorldTheme, fade: { value: number }, keep: { value: number }, grow: { value: number }): MeshLambertMaterial {
  const mat = new MeshLambertMaterial({ side: DoubleSide }), { tint, glow = '' } = theme.foliage;
  mat.customProgramCacheKey = () => 'grass';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, sh, { uFade: fade, uKeep: keep, uGrow: grow });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aTip; uniform float uTime, uKeep, uGrow; varying float vTip; varying vec3 vWPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vTip = aTip;
      transformed *= clamp((uKeep - float(gl_InstanceID)) * 0.05, 0.0, 1.0);
      transformed *= vec3(max(uGrow, 1.0), min(uGrow, 1.0), max(uGrow, 1.0)) * step(0.01, uGrow);
      vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;`)
      .replace('#include <project_vertex>', `
      vec4 mvPosition = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      float gust = sin(uTime * 1.5 + root.x * 0.45 + root.z * 0.3) * 0.6 + sin(uTime * 3.7 + root.x * 1.9 - root.z) * 0.25 + 0.35;
      mvPosition.xz += vec2(0.17, 0.06) * gust * aTip * aTip * mvPosition.y;
      vWPos = mvPosition.xyz;
      mvPosition = viewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vTip; varying vec3 vWPos; uniform float uFade; ${COMMON_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (uFade > 0.01 && bayer4(gl_FragCoord.xy) < uFade * 0.6) discard;
      ${tint}`)
      // Dwustronne źdźbła: normalna zawsze w górę, inaczej połowa kępy byłaby czarna
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <opaque_fragment>', `outgoingLight *= cloudShade(vWPos.xz);\n${glow}\n#include <opaque_fragment>`);
  };
  return mat;
}

const TILE = 14;

function fill(mesh: InstancedMesh, colors: readonly number[], rng: Rng, place: (i: number) => { x: number; z: number; s: number; sy: number }): void {
  const m = new Matrix4(), c = new Color();
  for (let i = 0; i < mesh.count; i++) {
    const p = place(i);
    m.compose(new Vector3(p.x, 0, p.z), new Quaternion().setFromEuler(new Euler(0, rng() * 6.283, 0)), new Vector3(p.s, p.sy, p.s));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.setHex(colors[Math.floor(rng() * colors.length)]).multiplyScalar(range(rng, 0.85, 1.12)));
  }
  mesh.computeBoundingSphere();
}

export function createFoliage(map: GameMap, sh: SharedUniforms, theme: WorldTheme): Foliage {
  const group = new Group(), rng = makeRng(991), look = theme.foliage;
  const tall = tuft(rng, look.tall), small = tuft(rng, look.small);
  /** Wzrost: z wysoka krzaki mają mniej, ale szerszych kęp, a niskiej trawy nie ma wcale. */
  const wide = { value: 1 }, sprout = { value: 1 };
  const zones: { q: BushZone; fade: { value: number }; keep: { value: number }; mesh: InstancedMesh; full: number }[] = [];
  for (const q of map.bushes) {
    const fade = { value: 0 }, keep = { value: 0 }, full = Math.round(q.r * q.r * 35), mesh = new InstancedMesh(tall, grassMaterial(sh, theme, fade, keep, wide), full);
    fill(mesh, look.colors, rng, (i) => {
      // Gęstszy, wyższy wieniec na obwodzie czytelnie rysuje promień strefy
      const ring = i % 3 === 0, d = ring ? q.r - range(rng, 0.12, 0.42) : Math.sqrt(rng()) * (q.r - 0.3), a = rng() * 6.283;
      return { x: q.x + Math.cos(a) * d, z: q.z + Math.sin(a) * d, s: range(rng, 0.85, 1.2), sy: range(rng, 0.78, 1.02) * (ring ? 1.05 : 0.92) };
    });
    mesh.castShadow = mesh.receiveShadow = true;
    zones.push({ q, fade, keep, mesh, full });
    group.add(mesh);
  }
  // Niskie kępki po kostki: dekoracja, której nie da się wziąć za osłonę
  // Kawałkami, żeby karta nie liczyła trawy spoza ekranu
  const decorMat = grassMaterial(sh, theme, { value: 0 }, { value: 1e6 }, sprout), decor: { mesh: InstancedMesh; full: number }[] = [];
  const side = Math.ceil((map.half * 2) / TILE), tile = (map.half * 2) / side, want = Math.round(tile * tile * look.smallDensity);
  const low = new Group();
  for (let t = 0; t < side * side; t++) {
    const x0 = (t % side) * tile - map.half, z0 = Math.floor(t / side) * tile - map.half, spots: { x: number; z: number }[] = [];
    const near = map.obstacles.filter((o) => pushOut(o.x, o.z, 0.7 + (o.shape.type === 'circle' ? o.shape.r : Math.hypot(o.shape.w, o.shape.d) / 2), {
      ...o, x: x0 + tile / 2, z: z0 + tile / 2, rot: 0, shape: { type: 'box', w: tile, d: tile } }));
    for (let i = 0; i < want * 17 && spots.length < want; i++) {
      const x = x0 + rng() * tile, z = z0 + rng() * tile;
      if (Math.max(Math.abs(x), Math.abs(z)) > map.half - 0.6 || near.some((o) => pushOut(x, z, 0.12, o))) continue;
      const foot = near.some((o) => pushOut(x, z, 0.7, o)), road = map.roads.some((r) => {
        const dx = r.x2 - r.x1, dz = r.z2 - r.z1, k = Math.max(0, Math.min(1, ((x - r.x1) * dx + (z - r.z1) * dz) / (dx * dx + dz * dz)));
        return Math.hypot(x - r.x1 - dx * k, z - r.z1 - dz * k) < r.width / 2 - 0.2;
      });
      if (foot || (!road && Math.sin(x * 0.31 + 2) * Math.sin(z * 0.27) + rng() * 0.6 >= 0.55)) spots.push({ x, z });
    }
    if (!spots.length) continue;
    const mesh = new InstancedMesh(small, decorMat, spots.length);
    fill(mesh, look.colors, rng, (i) => ({ ...spots[i], s: range(rng, 1, 1.9), sy: range(rng, 0.7, 1.35) }));
    mesh.receiveShadow = true;
    low.add(mesh);
    decor.push({ mesh, full: spots.length });
  }
  group.add(low);
  let density = 1;
  return {
    group,
    update(x, z, lift, dt) {
      const up = MathUtils.smoothstep(lift, 1.05, 1.9);
      sprout.value = 1 - MathUtils.smoothstep(lift, 1.05, 1.4);
      low.visible = sprout.value > 0.01;
      wide.value = 1 + up * 1.2;
      for (const k of zones) {
        const inside = lift < 1.05 && Math.hypot(x - k.q.x, z - k.q.z) < k.q.r + 0.3 ? 1 : 0, all = Math.round(k.full * density);
        k.fade.value += (inside - k.fade.value) * (1 - Math.exp(-8 * dt));
        // Zapas 20 kęp: na ziemi żadna nie jest zmniejszona
        k.keep.value = (all + 20) * (1 - up * 0.8);
        k.mesh.count = Math.min(all, Math.ceil(k.keep.value));
      }
    },
    setDensity(d) { density = d; for (const k of decor) k.mesh.count = Math.round(k.full * d); },
  };
}
