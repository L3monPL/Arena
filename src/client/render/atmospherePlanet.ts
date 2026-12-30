import { Group, InstancedMesh, MathUtils, Matrix4, Quaternion, Euler, Vector3, type Material } from 'three';
import type { GameMap } from '../../shared/types';
import { type Atmosphere, type MoteLook, motes, wisps } from './atmosphere';
import { Builder } from './builder';
import { createWorldMaterial, type SharedUniforms } from './materials';
import { SPACE_ROCK } from './palette';
import { makeRng, range } from './rng';
import type { WorldTheme } from './themes/theme';

/** Świecące zarodniki: unoszą się powoli, dwie barwy jak u kryształów. */
const SPORES: MoteLook = {
  drift: 'vec3(sin(uTime * 0.21 + aS * 50.0) * 1.2, uTime * (0.10 + aS * 0.16), cos(uTime * 0.17 + aS * 31.0) * 1.2)', size: '46.0 + 70.0 * aS * aS',
  color: 'vec4(mix(vec3(0.25, 0.85, 1.0), vec3(1.0, 0.42, 0.85), step(0.66, vS)), ((1.0 - smoothstep(0.0, 1.0, d)) * 0.35 + (1.0 - smoothstep(0.12, 0.3, d)) * 0.5) * vA)',
};

export function createPlanetAtmosphere(map: GameMap, sh: SharedUniforms, theme: WorldTheme): Atmosphere {
  const group = new Group(), center = { value: new Vector3() }, power = { value: 1 }, full = 200;
  const spores = motes(full, center, sh.uTime, power, SPORES), mist = wisps(Math.round(map.half ** 2 / 126), map.half, sh, 'vec3(0.34, 0.42, 0.85)', 0.2);
  group.add(mist, spores);

  // Lewitujące odłamki za krawędzią płaskowyżu; nad polem gry zasłaniałyby walkę
  const b = new Builder();
  b.rng = makeRng(41);
  b.crag(0, 0, 0, 1, 0.55, { hex: SPACE_ROCK[1], tiers: 1, taper: 0.4, seg: 12, cuts: 7, dome: 0.25 });
  b.at(0, 0.02, 0, 0.6, () => b.crag(0, 0, 0, 0.95, 1.2, { hex: SPACE_ROCK[0], tiers: 2, taper: 0.8, seg: 12, cuts: 6, dome: 0.3 }), Math.PI);
  for (const [x, z, h] of [[0.2, 0, 1.1], [-0.25, 0.2, 0.8], [0.1, -0.35, 0.7]] as const) b.gem(x, 0.4, z, 0.17, h, 0x1f9fc0, { rz: -x, rx: z });
  const mat: Material = createWorldMaterial(sh, theme), rng = makeRng(12);
  const homes: [number, number, number, number][] = [];
  for (let x = -map.half - 10; x <= map.half + 10; x += 17) homes.push([x + range(rng, -4, 4), range(rng, -7, -2.5), map.half + range(rng, 9, 17), range(rng, 0.8, 2)]);
  for (const s of [-1, 1]) for (let z = 14 - map.half; z < map.half - 10; z += 24) homes.push([s * (map.half + range(rng, 15, 22)), range(rng, -3, 3), z, range(rng, 1, 2.2)]);
  const rocks = new InstancedMesh(b.build().geometry, mat, homes.length);
  rocks.frustumCulled = false;
  group.add(rocks);

  const m = new Matrix4(), p = new Vector3(), s = new Vector3(), q = new Quaternion(), e = new Euler();
  let density = 1;
  return {
    group,
    setDensity(k) { density = k; spores.geometry.setDrawRange(0, Math.round(full * k)); mist.visible = k > 0.4; },
    update(x, z, lift) {
      center.value.set(x, 0, z);
      power.value = 1 - MathUtils.smoothstep(lift, 1.1, 1.5);
      spores.visible = density > 0 && power.value > 0;
      const t = sh.uTime.value;
      let n = 0;
      homes.forEach(([hx, hy, hz, r], i) => {
        // Tylko odłamki, które mogą być w kadrze: w głębi mapy żaden
        if (Math.abs(hx - x) > 48 * lift || Math.abs(hz - z) > 48 * lift) return;
        q.setFromEuler(e.set(Math.sin(t * 0.2 + i) * 0.12, t * 0.05 + i * 2, Math.cos(t * 0.17 + i * 1.3) * 0.12));
        rocks.setMatrixAt(n++, m.compose(p.set(hx, hy + Math.sin(t * 0.35 + i * 1.9) * 0.6, hz), q, s.setScalar(r)));
      });
      rocks.count = n;
      rocks.visible = n > 0;
      if (n) rocks.instanceMatrix.needsUpdate = true;
    },
  };
}
