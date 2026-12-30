import { BackSide, BufferAttribute, BufferGeometry, DepthTexture, type DirectionalLight, DoubleSide, Light, Mesh, MeshBasicMaterial, MeshDepthMaterial, NoBlending, type Object3D, RedFormat, type Scene, ShaderMaterial, UnsignedIntType, type WebGLRenderer, WebGLRenderTarget } from 'three';

/** Warstwy: bryły pełne, trawa (dwustronna) i kopia widoczna tylko dla kamery cieni. */
const SOLID = 1, LEAFY = 2, COPY = 3;

export interface ShadowCache {
  /** Rzucający cień, który nigdy się nie rusza. */
  add(root: Object3D, leafy?: boolean): void;
  update(renderer: WebGLRenderer, scene: Scene): void;
  dispose(): void;
}

/**
 * Cienie nieruchomej zabudowy liczone raz na przesunięcie światła, a nie co klatkę.
 * three.js co klatkę rysuje tylko postacie i przedmioty, a resztę głębi wkleja jeden trójkąt.
 */
export function createShadowCache(sun: DirectionalLight): ShadowCache {
  let map: WebGLRenderTarget | null = null;
  const depth = new MeshDepthMaterial(), cam = sun.shadow.camera;
  const copy = new ShaderMaterial({
    uniforms: { uDepth: { value: null } }, blending: NoBlending,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform highp sampler2D uDepth; void main(){ gl_FragDepth = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r; gl_FragColor = vec4(1.0); }',
  });
  const tri = new BufferGeometry();
  tri.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const paste = new Mesh(tri, new MeshBasicMaterial({ side: DoubleSide }));
  paste.customDepthMaterial = copy;
  paste.castShadow = true;
  paste.frustumCulled = false;
  paste.layers.set(COPY);
  sun.shadow.camera.layers.enable(COPY);
  sun.add(paste);

  return {
    add(root, leafy = false) {
      root.traverse((o) => {
        if (!o.castShadow) return;
        o.castShadow = false;
        o.layers.enable(leafy ? LEAFY : SOLID);
      });
    },
    update(renderer, scene) {
      const { x: w, y: h } = sun.shadow.mapSize;
      if (map?.width !== w || map.height !== h) {
        map?.depthTexture?.dispose();
        map?.dispose();
        map = new WebGLRenderTarget(w, h, { format: RedFormat, depthTexture: new DepthTexture(w, h, UnsignedIntType) });
        copy.uniforms.uDepth!.value = map.depthTexture;
      }
      sun.updateMatrixWorld();
      cam.updateProjectionMatrix();
      sun.shadow.updateMatrices(sun);
      // Inny zestaw świateł w tym przebiegu kazałby three.js przeliczać wszystkie materiały
      scene.traverse((o) => { if (o instanceof Light) { o.layers.enable(SOLID); o.layers.enable(LEAFY); } });
      const { background } = scene, { autoClear } = renderer, { autoUpdate } = renderer.shadowMap, mask = cam.layers.mask;
      scene.background = null;
      scene.overrideMaterial = depth;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(map);
      renderer.autoClear = true;
      cam.layers.set(SOLID);
      depth.side = BackSide;
      renderer.render(scene, cam);
      renderer.autoClear = false;
      cam.layers.set(LEAFY);
      depth.side = DoubleSide;
      renderer.render(scene, cam);
      cam.layers.mask = mask;
      renderer.autoClear = autoClear;
      renderer.shadowMap.autoUpdate = autoUpdate;
      scene.overrideMaterial = null;
      scene.background = background;
      renderer.setRenderTarget(null);
    },
    dispose() { map?.depthTexture?.dispose(); map?.dispose(); depth.dispose(); copy.dispose(); tri.dispose(); paste.material.dispose(); },
  };
}
