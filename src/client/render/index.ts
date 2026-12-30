import { ACESFilmicToneMapping, Color, Fog, InstancedMesh, Material, Mesh, type Object3D, PCFShadowMap, Points, Scene, WebGLRenderer } from 'three';
import type { GameMap } from '../../shared/types';
import type { CreateWorldRenderer, Quality, WorldRenderer } from '../contracts';
import { createCameraRig } from './camera';
import { createFoliage } from './foliage';
import { createEnvironment, createLighting } from './lighting';
import { createShared, createWorldMaterial, type SharedUniforms } from './materials';
import { createGovernor } from './governor';
import { updateOcclusion } from './occlusion';
import { createPost } from './post';
import { createShadowCache } from './shadowCache';
import { createStatics } from './statics';
import { createTerrain } from './terrain';
import { type BakedTerrain, bakeTerrain } from './terrainBake';
import { SPACE as theme } from './themes/space';

interface Preset { pixelRatio: number; /** Limit pikseli sceny; ekran dostaje skalowany obraz. */ budget: number; sharpen: number; /** Teksel cienia w metrach. */ shadow: number; samples: number; fxaa: boolean; post: boolean; bloom: number; grass: number; dust: number; /** Bok tekstury terenu: 6656 to 2,5 cm na teksel. */ terrain: number }
const PRESETS: Record<Quality, Preset> = {
  low: { pixelRatio: 1, budget: 2.1e6, sharpen: 0, shadow: 0.07, samples: 0, fxaa: false, post: false, bloom: 0, grass: 0.55, dust: 0, terrain: 3328 },
  medium: { pixelRatio: 1.5, budget: 2.1e6, sharpen: 0, shadow: 0.038, samples: 0, fxaa: true, post: true, bloom: 3, grass: 0.8, dust: 0.6, terrain: 6656 },
  high: { pixelRatio: 2, budget: 4e6, sharpen: 0.35, shadow: 0.021, samples: 4, fxaa: false, post: true, bloom: 5, grass: 1, dust: 1, terrain: 6656 },
};
const EXPOSURE = 0.78;
/** Powyżej tego uniesienia kamery (ok. 16 m) świat rysuje się w wersji uproszczonej; różnica progów zapobiega migotaniu. */
const FAR_ON = 1.46, FAR_OFF = 1.4;
/** Stopnie zasięgu cieni: ziemia z zapasem 3%, każdy następny o 10% większy. */
const REACH_BASE = 1.03, REACH_STEP = 1.1;

/** Wszystko, co powstaje z mapy. */
function buildWorld(map: GameMap, shared: SharedUniforms) {
  const mat = createWorldMaterial(shared, theme), statics = createStatics(map, mat, theme), rim = theme.rim(map.half, mat, shared);
  const terrain = createTerrain(map.half, shared, theme), foliage = createFoliage(map, shared, theme), air = theme.air(map, shared);
  return { statics, rim, terrain, foliage, air, roots: [terrain.mesh, statics.group, rim.group, foliage.group, air.group] as Object3D[] };
}
function free(root: Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof Mesh || o instanceof Points)) return;
    o.geometry.dispose();
    for (const m of [o.material].flat()) if (m instanceof Material) m.dispose();
    // Bufory macierzy i kolorów kęp nie należą do geometrii
    if (o instanceof InstancedMesh) o.dispose();
  });
  root.removeFromParent();
}

export interface WorldDebug { renderer: WebGLRenderer; /** Podmienia pojedyncze ustawienia jakości, do pomiarów. */ tune(p: Partial<Preset>): void; /** Skala rozdzielczości ustalona przez regulator. */ readonly scale: number }
/** Wersja z dostępem do wnętrza dla strony testowej. */
export function createWorld(canvas: HTMLCanvasElement, map: GameMap, q: Quality): WorldRenderer & WorldDebug {
  const renderer = new WebGLRenderer({ canvas, antialias: q === 'low', powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Używane tylko bez postprocesu; z postprocesem ten sam ACES liczy ostatni przebieg
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  renderer.info.autoReset = false;

  const scene = new Scene(), rig = createCameraRig(), shared = createShared(theme.atlas()), light = createLighting(), post = createPost(renderer, EXPOSURE);
  const background = new Color(), fog = new Fog(0);
  scene.background = background;
  scene.fog = fog;
  const cache = createShadowCache(light.sun);
  const world = buildWorld(map, shared), env = createEnvironment(renderer, theme.environment);
  let stale = true, far = false, reach = 0;

  const governor = createGovernor();
  let baked: BakedTerrain | null = null, preset = PRESETS[q], dirty = true;

  const setQuality = (next: Quality): void => apply(PRESETS[next]);
  function apply(next: Preset): void {
    preset = next;
    post.configure({ samples: preset.samples, bloomLevels: preset.bloom, sharpen: preset.sharpen, fxaa: preset.fxaa });
    governor.reset();
    dress();
    dirty = true;
  }
  /** Dopasowuje świat do jakości; teren maluje od nowa tylko, gdy zmienił się jego rozmiar. */
  function dress(): void {
    world.foliage.setDensity(preset.grass);
    world.air.setDensity(preset.dust);
    const size = Math.min(preset.terrain, renderer.capabilities.maxTextureSize);
    if (baked?.size !== size) {
      baked?.dispose();
      baked = bakeTerrain(renderer, map, theme, size);
      world.terrain.setMap(baked);
    }
    stale = true;
  }
  function mount(): void {
    background.setHex(theme.background);
    fog.color.setHex(theme.fog.color);
    light.setLook(theme.light);
    post.setGrade(theme.grade);
    scene.environment = env.texture;
    scene.environmentIntensity = theme.environment.power;
    scene.add(...world.roots);
    const { statics, rim, foliage } = world;
    cache.add(statics.group); cache.add(rim.group); cache.add(foliage.group, true);
  }
  function resize(): void {
    dirty = false;
    const w = Math.max(1, canvas.clientWidth || window.innerWidth), h = Math.max(1, canvas.clientHeight || window.innerHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, preset.pixelRatio);
    const scale = Math.min(1, Math.sqrt(preset.budget / (w * h * ratio * ratio))) * governor.scale;
    // Bez postprocesu skaluje sam canvas, z nim tylko bufor sceny
    renderer.setPixelRatio(preset.post ? ratio : ratio * scale);
    renderer.setSize(w, h, false);
    post.resize(Math.round(canvas.width * scale), Math.round(canvas.height * scale));
    rig.resize(w, h);
    light.resize(preset.shadow, rig.footprint(REACH_BASE));
    light.fit(1, rig.footprint(REACH_BASE));
    reach = 0;
  }
  /** Dopasowuje mgłę, cienie i szczegółowość do wysokości kamery. */
  function rise(): void {
    const { lift } = rig, step = Math.max(0, Math.ceil(Math.log(lift / REACH_BASE) / Math.log(REACH_STEP)));
    // Głębia każdego piksela ziemi rośnie tyle razy co wysokość, więc mgła wygląda tak samo jak z dołu
    fog.near = theme.fog.near * lift; fog.far = theme.fog.far * lift;
    if (step !== reach) {
      reach = step;
      const k = REACH_STEP ** step;
      // Niżej kamera patrzy mniej stromo i widzi trochę dalej na południe, więc liczą się oba krańce stopnia
      light.fit(k, [...rig.footprint(REACH_BASE * k), ...rig.footprint(Math.max(1, (REACH_BASE * k) / REACH_STEP))]);
    }
    if (lift > (far ? FAR_OFF : FAR_ON) !== far) setFar(!far);
  }
  function setFar(on: boolean): void {
    far = on;
    world.statics.setFar(on); world.rim.setFar(on);
    stale = true;
  }
  function draw(): void {
    if (preset.post) post.render(scene, rig.camera);
    else { renderer.setRenderTarget(null); renderer.render(scene, rig.camera); }
  }
  /** Obie wersje świata trafiają do karty przy starcie, a nie w chwili skoku. */
  function upload(): void {
    const hidden: Object3D[] = [], culled: Object3D[] = [];
    for (const r of world.roots) r.traverse((o) => {
      if (!o.visible) { hidden.push(o); o.visible = true; }
      if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; }
    });
    rig.update(0);
    draw();
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
  }
  const onResize = (): void => { dirty = true; };
  window.addEventListener('resize', onResize);
  const observer = new ResizeObserver(onResize);
  observer.observe(canvas);
  mount();
  scene.add(light.group);
  setQuality(q);
  resize();
  upload();

  return {
    renderer, get scale() { return governor.scale; }, tune: (p) => apply({ ...preset, ...p }), scene, camera: rig.camera,
    setFocus: rig.setFocus,
    shake: rig.shake,
    screenToGround: (px, py, height = 0) => rig.screenToGround(px, py, height),
    worldToScreen: rig.worldToScreen,
    setQuality,
    render(dt) {
      if (governor.sample(dt)) dirty = true;
      if (dirty) resize();
      shared.uTime.value += dt;
      shared.uCloud.value.x -= dt * 1.1; shared.uCloud.value.y -= dt * 0.35;
      rig.update(dt);
      rise();
      const { x, y, z } = rig.focus;
      updateOcclusion(world.statics.occluders, shared.uFades.value, x, y, z, rig.camera.position, dt);
      world.foliage.update(x, z, rig.lift, dt);
      world.air.update(x, z, rig.lift);
      renderer.info.reset();
      if (light.follow(x, z) || stale) { stale = false; cache.update(renderer, scene); }
      draw();
    },
    dispose() {
      window.removeEventListener('resize', onResize);
      observer.disconnect();
      world.roots.forEach(free);
      light.sun.dispose();
      shared.uNoise.value.dispose(); shared.uAtlas.value.dispose();
      baked?.dispose(); cache.dispose(); env.dispose(); post.dispose(); renderer.dispose();
    },
  };
}

export const createWorldRenderer: CreateWorldRenderer = createWorld;
