import { Color, MeshStandardMaterial, type IUniform } from 'three';

export interface PaintUniforms {
  /** rgb + siła błysku. */
  uFlash: IUniform<{ x: number; y: number; z: number; w: number }>;
  uFade: IUniform<number>;
  uGlow: IUniform<Color>;
}
export interface PaintMaterial { mat: MeshStandardMaterial; u: PaintUniforms }

const VERT_HEAD = `attribute vec2 aSurf;\nvarying vec2 vSurf;\n`;
const FRAG_HEAD = `varying vec2 vSurf;
uniform vec4 uFlash; uniform float uFade; uniform vec3 uGlow;
float paintDither(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
const LIGHT = `
{
  vec3 pn = normalize(normal), pv = normalize(vViewPosition);
  vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float rim = pow(1.0 - clamp(dot(pn, pv), 0.0, 1.0), 2.6);
  float upness = dot(pn, up);
  // Ciepła krawędź od słońca, chłodna od nieba: sylwetka odcina się od piasku
  vec3 rimCol = mix(vec3(0.42, 0.40, 0.75), vec3(1.0, 0.72, 0.42), smoothstep(-0.2, 0.7, upness));
  outgoingLight += rimCol * rim * (0.16 + 0.5 * diffuseColor.rgb);
  outgoingLight += diffuseColor.rgb * 0.07;
  // Udawane odbicie nieba, bo scena nie musi mieć mapy środowiska
  vec3 rr = reflect(-pv, pn);
  float sky = dot(rr, up);
  float band = smoothstep(0.05, 0.35, sky) * (0.35 + 0.65 * smoothstep(0.98, 0.55, sky));
  outgoingLight += max(vSurf.y, 0.0) * (diffuseColor.rgb * 1.1 + 0.05) * (band * 0.9 + 0.08) * vec3(1.0, 0.93, 0.85);
  // Ujemna metaliczność to świecenie: akcenty motywu kosmicznego bez nowego atrybutu i wariantu shadera
  outgoingLight += max(-vSurf.y, 0.0) * diffuseColor.rgb;
  outgoingLight += uGlow * (0.12 + rim * 1.6);
  outgoingLight = mix(outgoingLight, uFlash.rgb, uFlash.w);
}
#include <opaque_fragment>`;

/** Wspólny program dla wszystkich egzemplarzy; różnią się tylko uniformami. */
export function createPaintMaterial(): PaintMaterial {
  const u: PaintUniforms = {
    uFlash: { value: { x: 1, y: 1, z: 1, w: 0 } },
    uFade: { value: 1 },
    uGlow: { value: new Color(0, 0, 0) },
  };
  const mat = new MeshStandardMaterial({ vertexColors: true });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;');
    s.fragmentShader = FRAG_HEAD + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uFade < 0.995 && paintDither(gl_FragCoord.xy) > uFade) discard;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = max(vSurf.y, 0.0) * 0.35;')
      .replace('#include <opaque_fragment>', LIGHT);
  };
  mat.customProgramCacheKey = () => 'arena-paint';
  return { mat, u };
}
