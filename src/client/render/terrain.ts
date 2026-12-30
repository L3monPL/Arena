import { BufferAttribute, BufferGeometry, Mesh, MeshLambertMaterial, type Texture } from 'three';
import { COMMON_GLSL, type SharedUniforms } from './materials';
import { type BakedTerrain, terrainExtent } from './terrainBake';
import type { WorldTheme } from './themes/theme';

export interface Terrain { mesh: Mesh; setMap(t: BakedTerrain): void }

/** Płaski teren; na południu kończy się urwiskiem tuż za granicą gry. */
export function createTerrain(half: number, sh: SharedUniforms, theme: WorldTheme): Terrain {
  const { reach, grain, glow } = theme.ground;
  const g = new BufferGeometry(), x = half + reach, n = -x, s = half + 1.5;
  g.setAttribute('position', new BufferAttribute(new Float32Array([-x, 0, n, -x, 0, s, x, 0, s, x, 0, n]), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const uTerrain: { value: Texture | null } = { value: null }, uTint: { value: Texture | null } = { value: null };
  const mat = new MeshLambertMaterial();
  mat.customProgramCacheKey = () => 'ground';
  mat.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, sh, { uTerrain, uTint });
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = (modelMatrix * vec4(position, 1.0)).xz;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vG; uniform sampler2D uTerrain, uTint;\n${COMMON_GLSL}`)
      .replace('#include <color_fragment>', `
      vec2 gUv = vG / ${(terrainExtent(half) * 2).toFixed(1)} + 0.5;
      vec2 ground = texture2D(uTerrain, gUv).rg;
      vec3 tc = ground.r * texture2D(uTint, gUv).rgb;
      diffuseColor.rgb = tc * tc;
      // Drobne ziarno tam, gdzie wypalona tekstura traci ostrość
      vec4 dn = texture2D(uNoise, vG * 0.62);
      vec4 fn = texture2D(uNoise, vG.yx * 0.23 + 0.37);
      diffuseColor.rgb *= (0.84 + 0.32 * dn.r) * (0.90 + 0.20 * fn.a);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * ${grain}, dn.b * 0.5);`)
      .replace('#include <opaque_fragment>', `outgoingLight *= cloudShade(vG);
      ${glow ? `outgoingLight += tc * tc * ground.g * ${glow.toFixed(2)};` : ''}
#include <opaque_fragment>`);
  };
  const mesh = new Mesh(g, mat);
  mesh.receiveShadow = true;
  return { mesh, setMap: (t) => { uTerrain.value = t.detail; uTint.value = t.tint; } };
}
