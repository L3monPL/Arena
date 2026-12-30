import { MathUtils, PerspectiveCamera, Vector3 } from 'three';

const PITCH = MathUtils.degToRad(56.5);
/** Z wysoka kamera patrzy stromiej, inaczej ziemia pod graczem byłaby poza kadrem. Powyżej 72° widać by było puste północne ściany. */
const STEEP = MathUtils.degToRad(72), STEEP_AT = 40;
/** Szerokość widoku na wysokości gracza, w metrach. */
const WIDTH = 47;
/** Siła wstrząsu w metrach. */
const SHAKE = 0.35;
/** Z promu nad krawędzią mapy kamera widzi jeszcze dno przepaści. */
const FAR = 280;

export interface CameraRig {
  /** Kamera do rysowania, ze wstrząsem. */
  readonly camera: PerspectiveCamera;
  readonly focus: { x: number; y: number; z: number };
  /** Ile razy wyżej niż w widoku z ziemi jest kamera; mniej więcej tyle razy rosną zasięg i głębia widoku. */
  readonly lift: number;
  setFocus(x: number, z: number, y?: number): void;
  shake(amount: number): void;
  resize(w: number, h: number): void;
  update(dt: number): void;
  /** Narożniki widoku z danego uniesienia na kilku wysokościach, względem punktu na ziemi pod fokusem. */
  footprint(lift: number): Vector3[];
  screenToGround(px: number, py: number, height: number): { x: number; z: number };
  worldToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean };
}

export function createCameraRig(): CameraRig {
  const camera = new PerspectiveCamera(35, 1, 6, FAR), aim = new PerspectiveCamera(35, 1, 6, FAR), probe = new PerspectiveCamera(35, 1, 6, FAR);
  const focus = { x: 0, y: 0, z: 0 };
  const v = new Vector3(), dir = new Vector3(), hit = new Vector3();
  let dist = 25, w = 1, h = 1, trauma = 0, time = 0;

  function pose(c: PerspectiveCamera, x: number, y: number, z: number): void {
    const pitch = PITCH + (STEEP - PITCH) * MathUtils.smoothstep(y, 0, STEEP_AT);
    c.position.set(x, y + Math.sin(pitch) * dist, z + Math.cos(pitch) * dist);
    c.lookAt(x, y, z);
    c.updateMatrixWorld();
  }
  const place = (): void => pose(aim, focus.x, focus.y, focus.z);

  return {
    camera, focus,
    get lift() { return aim.position.y / (Math.sin(PITCH) * dist); },
    setFocus(x, z, y = 0) {
      // Sztywno za graczem: doganianie zależało od czasu klatki, więc postać i jej pasek drgały na ekranie
      focus.x = x; focus.y = Math.max(0, y); focus.z = z;
      place();
    },
    shake(amount) { trauma = Math.min(1, trauma + Math.max(0, amount) * 0.55); },
    resize(nw, nh) {
      w = Math.max(1, nw); h = Math.max(1, nh);
      const aspect = w / h;
      // Pionowe ekrany: szerszy kąt zamiast oddalania kamery w nieskończoność
      const fov = aspect < 1 ? MathUtils.lerp(50, 35, MathUtils.clamp((aspect - 0.45) / 0.55, 0, 1)) : 35;
      const t = Math.tan(MathUtils.degToRad(fov) / 2);
      dist = MathUtils.clamp(WIDTH / (2 * t * aspect), 35, 53);
      for (const c of [camera, aim, probe]) { c.fov = fov; c.aspect = aspect; c.updateProjectionMatrix(); }
      place();
    },
    update(dt) {
      time += dt;
      trauma = Math.max(0, trauma - dt * 1.9);
      const s = trauma * trauma * SHAKE;
      camera.position.copy(aim.position);
      camera.quaternion.copy(aim.quaternion);
      if (s > 1e-5) {
        const n = (f: number, p: number): number => Math.sin(time * f + p) * 0.6 + Math.sin(time * f * 1.7 + p * 2.3) * 0.4;
        camera.position.x += n(47, 0) * s;
        camera.position.y += n(53, 1.7) * s * 0.5;
        camera.position.z += n(43, 4.1) * s;
        camera.rotateZ(n(39, 2.2) * s * 0.03);
      }
      camera.updateMatrixWorld();
    },
    footprint(lift) {
      const out: Vector3[] = [];
      // Przybliżenie z dokładnością do pochylenia kamery; zapas ma stopień zasięgu cieni
      pose(probe, 0, Math.sin(PITCH) * dist * (lift - 1), 0);
      for (const y of [-6, 0, 7]) for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        dir.set(sx, sy, 0.5).unproject(probe).sub(probe.position).normalize();
        out.push(new Vector3().copy(probe.position).addScaledVector(dir, Math.min(115 * lift, (y - probe.position.y) / Math.min(-0.05, dir.y))));
      }
      return out;
    },
    screenToGround(px, py, height) {
      dir.set((px / w) * 2 - 1, 1 - (py / h) * 2, 0.5).unproject(aim).sub(aim.position).normalize();
      const t = dir.y < -1e-3 ? (height - aim.position.y) / dir.y : FAR;
      hit.copy(aim.position).addScaledVector(dir, t);
      return { x: hit.x, z: hit.z };
    },
    worldToScreen(x, y, z) {
      // Bez wstrząsu: napisy i paski nad postaciami nie skaczą przy strzałach
      v.set(x, y, z).project(aim);
      return { x: (v.x * 0.5 + 0.5) * w, y: (0.5 - v.y * 0.5) * h, visible: v.z > -1 && v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 };
    },
  };
}
