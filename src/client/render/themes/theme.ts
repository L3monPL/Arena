import type { Material, Texture, Vector3 } from 'three';
import type { GameMap, Obstacle, PropKind } from '../../../shared/types';
import type { Atmosphere } from '../atmosphere';
import type { Builder } from '../builder';
import type { Lod } from '../chunks';
import type { SharedUniforms } from '../materials';

/** Dla brył okrągłych w = d = promień. */
export type Draw = (b: Builder, w: number, d: number, h: number, o: Obstacle) => void;

export interface LightLook {
  sun: number; sunPower: number;
  sky: number; ground: number; hemiPower: number;
  /** Światło krawędziowe z głębi ekranu. */
  rim: number; rimPower: number;
}
export interface EnvironmentLook { background: number; /** kolor, promień, x, y, z; pierwsza kula to słońce. */ blobs: readonly (readonly [number, number, number, number, number])[]; power: number }
/** Fragmenty shadera wspólnego materiału zabudowy. */
export interface SurfaceLook {
  /** Dobiera diffuseColor i glowAdd według rodzaju powierzchni vDet.z (SURF w builder.ts). */
  detail: string;
  /** Kolor, w którym giną ściany poniżej terenu. */
  abyss: string;
}
export interface GroundLook {
  /** Funkcja vec4 paint(vec2 p): kolor i światło własne w punkcie; wspólne funkcje i uniformy dokłada terrainBake.ts. */
  paint: string;
  /** Delikatne przebarwienie ziarna. */
  grain: string;
  /** Mnożnik światła własnego: kanał alfa wypalonej tekstury mówi, co świeci. */
  glow?: number;
  /** Ile metrów teren wystaje za granicę gry na północ i na boki; z południa zawsze kończy ją krawędź. */
  reach: number;
}
interface TuftLook { blades: number; spread: number; h: number; width: number }
export interface FoliageLook {
  tall: TuftLook; small: TuftLook;
  colors: readonly number[];
  /** Niskie kępki na metr kwadratowy. */
  smallDensity: number;
  /** Zmienia diffuseColor według wysokości źdźbła vTip. */
  tint: string;
  /** Światło własne dodawane po oświetleniu. */
  glow?: string;
}
export interface Grade { vignette: readonly [number, number, number]; lights: readonly [number, number, number] }

/** Cały wygląd świata w jednym miejscu; reszta renderera zna tylko ten opis. */
export interface WorldTheme {
  background: number;
  fog: { color: number; near: number; far: number };
  light: LightLook;
  environment: EnvironmentLook;
  grade: Grade;
  surface: SurfaceLook;
  ground: GroundLook;
  foliage: FoliageLook;
  draw: Partial<Record<PropKind, Draw>>;
  /** Faktyczny szczyt modelu bywa wyższy od bryły. */
  extraTop: Partial<Record<PropKind, number>>;
  /** Czy bryła ma znikać, gdy zasłania gracza. */
  fades(o: Obstacle): boolean;
  atlas(): Texture;
  /** Plamy światła malowane na ziemi: x, z, siła. */
  pools(map: GameMap): Vector3[];
  rim(half: number, mat: Material, sh: SharedUniforms): Lod;
  air(map: GameMap, sh: SharedUniforms): Atmosphere;
}
