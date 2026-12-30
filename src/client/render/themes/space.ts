import { createPlanetAtmosphere } from '../atmospherePlanet';
import { habitat, hangar, lab, reactor, shipWreck } from '../buildings/planet';
import { glowPools, SPACE_PAINT } from '../ground/space';
import { alienPlant, alienRock, antenna, barrier, container, crystal, generator, pipes, pod, rover } from '../props/planet';
import { createPlanetRim } from '../rimPlanet';
import { createMarkAtlas } from '../signsPlanet';
import type { WorldTheme } from './theme';

const DETAIL = /* glsl */`      if (vDet.z < 0.5) {
        diffuseColor.rgb *= 0.88 + 0.24 * texture2D(uNoise, vDet.xy * 0.22 + vDet.w).g;
      } else if (vDet.z < 1.5) {
        // Poszycie: płyty o lekko różnych odcieniach i cienkie spoiny
        vec2 q = vDet.xy * vec2(0.62, 0.85) + vDet.w, f = abs(fract(q) - 0.5);
        float seam = smoothstep(0.468, 0.486, max(f.x, f.y));
        float tone = texture2D(uNoise, floor(q) * 0.137).b, wear = texture2D(uNoise, vDet.xy * 0.13 + vDet.w).r;
        diffuseColor.rgb *= (0.86 + 0.2 * tone) * (0.88 + 0.2 * wear) * (1.0 - 0.34 * seam);
      } else if (vDet.z < 2.5) {
        diffuseColor.rgb *= 0.7 + 0.5 * texture2D(uNoise, vWPos.xz * 0.11 + vWPos.y * vec2(0.13, 0.29)).r;
      } else if (vDet.z < 3.5) {
        float pulse = 0.94 + 0.06 * sin(uTime * 1.6 + vDet.w * 9.0);
        glowAdd = diffuseColor.rgb * pulse * (0.95 + 0.3 * texture2D(uNoise, vDet.xy * 0.3 + vDet.w).r);
        diffuseColor.rgb *= 0.35;
      } else if (vDet.z < 4.5) {
        // Kryształ: ścianki o różnej jasności, najmocniej świeci środek słupa
        float n = texture2D(uNoise, vec2(vDet.x * 0.35, vDet.y) + vDet.w).g;
        float body = 0.22 + 0.62 * smoothstep(0.0, 0.75, vDet.x);
        glowAdd = diffuseColor.rgb * body * (0.42 + 0.95 * vDet.y) * (0.75 + 0.5 * n) * (0.93 + 0.07 * sin(uTime * 0.9 + vDet.w));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.85, 1.0), 0.22) * 0.8;
      } else if (vDet.z < 5.5) {
        diffuseColor.rgb = texture2D(uAtlas, vDet.xy).rgb;
        glowAdd = diffuseColor.rgb * vDet.w;
      } else if (vDet.z > 6.5) {
        // Bazalt: skośne warstwy, jaśniejszy pył na półkach i cienkie żyły minerału
        vec4 n = texture2D(uNoise, vec2((vWPos.x + vWPos.z) * 0.06, vWPos.y * 0.10) + vDet.w * 0.1);
        float layer = texture2D(uNoise, vec2((vWPos.x - vWPos.z) * 0.02, (vWPos.y + vWPos.x * 0.35) * 0.16)).b;
        diffuseColor.rgb *= 0.62 + 0.5 * layer + 0.3 * n.g;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.135, 0.105, 0.27) * (0.8 + 0.5 * n.b), smoothstep(0.55, 0.95, vUp) * 0.7);
        float v = abs(texture2D(uNoise, vec2(vWPos.x + vWPos.z, vWPos.y * 1.3 + vWPos.x * 0.4) * 0.035 + vDet.w * 0.03).r - 0.5);
        glowAdd = vec3(0.03, 0.55, 0.72) * (1.0 - smoothstep(0.003, 0.009, v)) * smoothstep(0.5, 0.68, n.a) * step(-1.0, vWPos.y);
      } else {
        float r = texture2D(uNoise, vDet.xy * vec2(0.12, 0.4) + vDet.w).r;
        diffuseColor.rgb *= 0.78 + 0.42 * r;
      }
      // Fioletowy pył osiadły przy podstawie
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.5 + vec3(0.055, 0.040, 0.115), (1.0 - smoothstep(0.0, 0.8, vWPos.y)) * 0.5 * step(-0.5, vWPos.y));`;

/** Kolonia na płaskowyżu obcej planety: noc rozjaśniona wielką planetą i kryształami. */
export const SPACE: WorldTheme = {
  background: 0x0b0a1c,
  fog: { color: 0x35346e, near: 48, far: 150 },
  light: { sun: 0xe9edff, sunPower: 3.5, sky: 0x9db4ee, ground: 0x6a4ba8, hemiPower: 2.1, rim: 0xff86d2, rimPower: 0.9 },
  environment: {
    background: 0x4a4f8f, power: 0.5,
    blobs: [[0xcfe0ff, 6, -30, 28, 16], [0x4a3f86, 40, 0, -46, 0], [0xff7fd0, 9, 26, 12, -30], [0x9fc4ff, 16, 0, 48, 0]],
  },
  grade: { vignette: [0.52, 0.5, 0.68], lights: [0.99, 1, 1.03] },
  surface: { detail: DETAIL, abyss: 'vec3(0.030, 0.026, 0.085)' },
  ground: { paint: SPACE_PAINT, grain: 'vec3(0.94, 1.0, 1.08)', glow: 1.0, reach: 8 },
  foliage: {
    tall: { blades: 8, spread: 0.26, h: 1.6, width: 0.085 }, small: { blades: 5, spread: 0.1, h: 0.32, width: 0.03 },
    colors: [0x2f9fa8, 0x2a86a6, 0x3bb59c, 0x5a78c0, 0x7a5fc0], smallDensity: 0.114,
    tint: 'diffuseColor.rgb *= mix(vec3(0.22, 0.22, 0.34), vec3(0.95, 1.05, 1.1), vTip); vec3 tipGlow = diffuseColor.rgb * vTip * vTip * vTip;',
    glow: 'outgoingLight += tipGlow * 0.9;',
  },
  draw: { habitat, hangar, lab, reactor, shipWreck, rover, container, barrier, pipes, antenna, crystal, alienRock, alienPlant, generator, pod },
  extraTop: { antenna: 0.6, crystal: 0.2 },
  fades: (o) => o.height > 2.2,
  atlas: createMarkAtlas, pools: glowPools, rim: createPlanetRim,
  air: (map, sh) => createPlanetAtmosphere(map, sh, SPACE),
};
