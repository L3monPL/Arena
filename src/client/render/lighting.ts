import { Color, DirectionalLight, type Group, Group as G, HemisphereLight, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, SphereGeometry, Vector3, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import type { EnvironmentLook, LightLook } from './themes/theme';

/** Kierunek KU słońcu: z lewej i lekko od kamery, żeby fasady i postacie miały modelunek. */
export const SUN_DIR = new Vector3(-0.72, 0.78, 0.38).normalize();
/** Tyle metrów kamera może odejść, zanim obszar cieni pójdzie za nią. */
const SLACK = 2;

export interface Lighting {
  group: Group; sun: DirectionalLight;
  setLook(l: LightLook): void;
  /** true, gdy obszar cieni się zmienił i cienie zabudowy trzeba policzyć od nowa. */
  follow(x: number, z: number): boolean;
  /** Rozmiar mapy cieni: teksel w metrach i obszar widziany z ziemi, jako punkty względem fokusu. */
  resize(texel: number, points: readonly Vector3[]): void;
  /** Obszar objęty cieniami. Z wysoka (lift > 1) jest większy, ale mapa zostaje ta sama, więc teksel rośnie razem z pikselem. */
  fit(lift: number, points: readonly Vector3[]): void;
}

export function createLighting(): Lighting {
  const group = new G();
  const sun = new DirectionalLight();
  sun.castShadow = true;
  const c = sun.shadow.camera;
  sun.shadow.bias = -0.0006;
  sun.shadow.radius = 2.2;
  const hemi = new HemisphereLight();
  // Światło krawędziowe z głębi ekranu odcina sylwetki od podłoża
  const rim = new DirectionalLight();
  group.add(sun, sun.target, hemi, rim, rim.target);
  rim.position.set(30, 26, -52);
  const right = new Vector3().crossVectors(new Vector3(0, 1, 0), SUN_DIR).normalize(), up = new Vector3().crossVectors(SUN_DIR, right);
  const p = new Vector3();
  const box = { l: 0, r: 0, b: 0, t: 0 };
  let texel = 0.03, zoom = 1, cx = Infinity, cz = Infinity;
  /** Prostokąt widoku w płaszczyźnie cieni, z zapasem na ruch fokusu między przesunięciami. */
  function bound(points: readonly Vector3[], slack: number): void {
    box.l = box.b = Infinity; box.r = box.t = -Infinity;
    for (const q of points) {
      const u = q.dot(right), w = q.dot(up);
      box.l = Math.min(box.l, u - slack); box.r = Math.max(box.r, u + slack); box.b = Math.min(box.b, w - slack); box.t = Math.max(box.t, w + slack);
    }
  }
  return {
    group, sun,
    setLook(l) {
      sun.color.setHex(l.sun); sun.intensity = l.sunPower;
      hemi.color.setHex(l.sky); hemi.groundColor.setHex(l.ground); hemi.intensity = l.hemiPower;
      rim.color.setHex(l.rim); rim.intensity = l.rimPower;
    },
    follow(x, z) {
      if (Math.abs(x - cx) < SLACK * zoom && Math.abs(z - cz) < SLACK * zoom) return false;
      cx = x; cz = z;
      // Skok o całe teksele mapy cieni: krawędzie cieni nie pełzają przy ruchu kamery
      p.set(x, 0, z);
      const r = Math.round(p.dot(right) / texel) * texel, u = Math.round(p.dot(up) / texel) * texel, d = p.dot(SUN_DIR);
      p.set(0, 0, 0).addScaledVector(right, r).addScaledVector(up, u).addScaledVector(SUN_DIR, d);
      sun.target.position.copy(p);
      sun.position.copy(p).addScaledVector(SUN_DIR, 55 * zoom);
      sun.target.updateMatrixWorld();
      return true;
    },
    resize(m, points) {
      bound(points, SLACK * Math.SQRT2);
      const w = Math.ceil((box.r - box.l) / m), h = Math.ceil((box.t - box.b) / m), { shadow } = sun;
      if (shadow.mapSize.x === w && shadow.mapSize.y === h) return;
      shadow.mapSize.set(w, h);
      shadow.map?.depthTexture?.dispose();
      shadow.map?.dispose();
      shadow.map = null;
    },
    fit(lift, points) {
      zoom = lift;
      bound(points, SLACK * zoom * Math.SQRT2);
      const { x: w, y: h } = sun.shadow.mapSize;
      texel = Math.max((box.r - box.l) / w, (box.t - box.b) / h);
      const snap = (v: number): number => Math.round(v / texel) * texel;
      c.left = snap(box.l); c.bottom = snap(box.b); c.right = c.left + w * texel; c.top = c.bottom + h * texel;
      c.near = 5; c.far = 5 + 105 * zoom;
      sun.shadow.normalBias = 0.045 * zoom;
      cx = Infinity;
    },
  };
}

/** Małe otoczenie nieba dla materiałów Standard (metal broni, postacie). */
export function createEnvironment(renderer: WebGLRenderer, look: EnvironmentLook): WebGLRenderTarget {
  const s = new Scene(), pm = new PMREMGenerator(renderer);
  s.background = new Color(look.background);
  const parts = look.blobs.map(([hex, r, x, y, z], i) => {
    const m = new Mesh(new SphereGeometry(r, 16, 12), new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(i === 0 ? 7 : 1.1) }));
    m.position.set(x, y, z);
    s.add(m);
    return m;
  });
  const rt = pm.fromScene(s, 0.04, 1, 120);
  for (const m of parts) { m.geometry.dispose(); m.material.dispose(); }
  pm.dispose();
  return rt;
}
