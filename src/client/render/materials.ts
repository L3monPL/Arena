import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, RepeatWrapping, RGBAFormat, type Texture, Vector2 } from 'three';
import { makeRng } from './rng';
import type { WorldTheme } from './themes/theme';

/** Wielokrotność 4: shader czyta tablicę czwórkami, bo osobne liczby zajęłyby po całym wektorze. */
export const MAX_FADES = 192;

export interface SharedUniforms {
  uTime: { value: number };
  uNoise: { value: Texture };
  uAtlas: { value: Texture };
  uFades: { value: Float32Array };
  /** Przesunięcie wzoru chmur w metrach. */
  uCloud: { value: Vector2 };
}

/** Kafelkowy szum: 4 niezależne kanały, tańszy od liczenia fbm w każdym pikselu. */
function createNoise(size = 256): DataTexture {
  const out = new Uint8Array(size * size * 4);
  for (let ch = 0; ch < 4; ch++) {
    const acc = new Float32Array(size * size), rng = makeRng(77 + ch);
    let amp = 1, total = 0;
    for (let cells = 8; cells <= 128; cells *= 2) {
      const g = new Float32Array(cells * cells).map(() => rng());
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const fx = (x / size) * cells, fy = (y / size) * cells, ix = Math.floor(fx), iy = Math.floor(fy);
        const s = (t: number): number => t * t * (3 - 2 * t), tx = s(fx - ix), ty = s(fy - iy);
        const v = (a: number, b: number): number => g[(b % cells) * cells + (a % cells)];
        const top = v(ix, iy) + (v(ix + 1, iy) - v(ix, iy)) * tx, bot = v(ix, iy + 1) + (v(ix + 1, iy + 1) - v(ix, iy + 1)) * tx;
        acc[y * size + x] += (top + (bot - top) * ty) * amp;
      }
      total += amp; amp *= 0.55;
    }
    for (let i = 0; i < acc.length; i++) out[i * 4 + ch] = Math.max(0, Math.min(255, ((acc[i] / total - 0.5) * 1.9 + 0.5) * 255));
  }
  const t = new DataTexture(out, size, size, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function createShared(atlas: Texture): SharedUniforms {
  return {
    uTime: { value: 0 }, uNoise: { value: createNoise() }, uAtlas: { value: atlas },
    uFades: { value: new Float32Array(MAX_FADES) }, uCloud: { value: new Vector2() },
  };
}

export const COMMON_GLSL = /* glsl */`
uniform sampler2D uNoise;
uniform vec2 uCloud;
float cloudShade(vec2 p){
  float n = texture2D(uNoise, (p + uCloud) * 0.0042).r;
  return mix(0.70, 1.0, smoothstep(0.36, 0.54, n));
}
float bayer4(vec2 p){
  ivec2 i = ivec2(p) & 3;
  int v = ((i.x ^ i.y) & 1) * 8 + (i.y & 1) * 4 + (((i.x ^ i.y) >> 1) & 1) * 2 + ((i.y >> 1) & 1);
  return (float(v) + 0.5) / 16.0;
}`;

/** Zanika tylko górna część bryły: przyziemie dalej pokazuje, gdzie jest kolizja. */
export const FADE_GLSL = /* glsl */`
  if (vFade > 0.01 && bayer4(gl_FragCoord.xy) < vFade * 0.86 * smoothstep(0.7, 1.7, vWPos.y)) discard;`;

/** Wspólny materiał całej statycznej zabudowy: jeden program, rodzaj powierzchni w atrybucie. */
export function createWorldMaterial(sh: SharedUniforms, theme: WorldTheme): MeshLambertMaterial {
  const mat = new MeshLambertMaterial({ vertexColors: true }), look = theme.surface;
  mat.customProgramCacheKey = () => 'world';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, sh);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aDet; attribute float aFade;
      uniform vec4 uFades[${MAX_FADES / 4}];
      varying vec4 vDet; varying float vFade; varying vec3 vWPos; varying float vUp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vDet = aDet; vUp = normal.y; int fi = int(aFade + 0.5); vFade = uFades[fi >> 2][fi & 3]; vWPos = (modelMatrix * vec4(position, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vDet; varying float vFade; varying vec3 vWPos; varying float vUp;
      uniform sampler2D uAtlas; uniform float uTime;
      ${COMMON_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${FADE_GLSL}
      vec3 glowAdd = vec3(0.0);
${look.detail}`)
      .replace('#include <opaque_fragment>', `
      outgoingLight = outgoingLight * cloudShade(vWPos.xz) + glowAdd;
      outgoingLight = mix(outgoingLight, ${look.abyss}, clamp(-vWPos.y / 17.0, 0.0, 0.9));
      #include <opaque_fragment>`);
  };
  return mat;
}

