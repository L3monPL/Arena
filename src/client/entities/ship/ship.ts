import { Color, Group, Mesh, Vector3, type BufferGeometry, type Camera, type Scene } from 'three';
import { DROP } from '../../../shared/config';
import { doorsOpen, shipAt } from '../../../shared/drop';
import type { PlayerView, ShipView } from '../../../shared/types';
import { F } from '../fx/atlas';
import type { Effects } from '../fx/effects';
import { Mode } from '../fx/sprites';
import { ABOVE_STORM } from '../fx/zone';
import { createPaintMaterial, type PaintMaterial } from '../material';
import { damp, smooth } from '../math';
import { BODY, ENGINE, HINGE_Z, rampGeometry, shipGeometry, TIP } from './model';

const TEAL = new Color(0x35e0ff), CORE = new Color(0xe9fcff), MAGENTA = new Color(0xff4fc8), BLACK = new Color(0x05030c);
/** Po końcu trasy prom przyspiesza, wznosi się i po tylu sekundach znika. */
const LEAVE = 5;
const RAMP_OPEN = -0.42, STREAKS = 12;
const p = new Vector3();

export class DropShip {
  readonly group = new Group();
  private paint: PaintMaterial = createPaintMaterial();
  private hull: Mesh<BufferGeometry>;
  private ramp: Mesh<BufferGeometry>;
  /** Kopia trasy: sesja podmienia obiekty, a po końcu lotu nie ma skąd jej wziąć. */
  private route: ShipView = { x1: 0, z1: 0, x2: 0, z2: 0, t: 0, duration: 1 };
  private on = false;
  private fade = 1;
  private dx = 1;
  private dz = 0;
  private eye = new Vector3(0, 1e4, 0);

  constructor(scene: Scene, private fx: Effects) {
    this.hull = new Mesh(shipGeometry(), this.paint.mat);
    this.ramp = new Mesh(rampGeometry(), this.paint.mat);
    this.ramp.position.set(0, 0, HINGE_Z);
    for (const m of [this.hull, this.ramp]) m.renderOrder = ABOVE_STORM;
    // Warstwa postaci nie zna kamery, a prom ma zniknąć tylko wtedy, gdy zasłania skaczącego
    this.hull.onBeforeRender = (_r, _s, cam: Camera) => { this.eye.setFromMatrixPosition(cam.matrixWorld); };
    this.group.add(this.hull, this.ramp);
    this.group.visible = false;
    scene.add(this.group);
  }

  update(s: ShipView | null, focus: PlayerView | undefined, waiting: boolean, dt: number, time: number): void {
    const r = this.route, aboard = s !== null && focus?.air === 'ship';
    if (s) {
      const fresh = !this.on || s.x1 !== r.x1 || s.z1 !== r.z1 || s.x2 !== r.x2 || s.z2 !== r.z2 || Math.abs(s.t - r.t) > 1;
      // Sesja podaje czas lotu już wygładzony co klatkę
      Object.assign(r, s);
      if (fresh) { this.fade = 1; this.ramp.rotation.x = doorsOpen(s) ? RAMP_OPEN : Math.PI / 2; }
      this.on = true;
    } else if (this.on) r.t += dt;
    if (waiting || r.t > r.duration + LEAVE) this.on = false;
    this.group.visible = this.on;
    if (!this.on) return;

    const { vx, vz } = shipAt(r), v = Math.hypot(vx, vz) || 1, late = Math.max(0, r.t - r.duration);
    this.dx = vx / v; this.dz = vz / v;
    const g = this.group.position;
    if (aboard && focus) {
      // Gracz w środku ma pozycję z predykcji; prom bierze ją wprost, więc nie drga względem kamery
      g.set(focus.x, focus.y, focus.z);
    } else {
      const far = r.t * v + 7 * late * late;
      g.set(r.x1 + this.dx * far, DROP.shipY + 1.6 * late * late, r.z1 + this.dz * far);
    }
    this.group.rotation.set(-0.12 * smooth(0, 2, late), Math.atan2(this.dx, this.dz), 0, 'YXZ');
    this.ramp.rotation.x = damp(this.ramp.rotation.x, doorsOpen(r) && late === 0 ? RAMP_OPEN : Math.PI / 2, 5, dt);
    this.fade = damp(this.fade, (this.covers(focus) ? 0.2 : 1) * (1 - smooth(LEAVE - 1.5, LEAVE - 0.2, late)), 9, dt);
    this.paint.u.uFade.value = this.fade > 0.98 ? 1 : this.fade;
    this.lights(time, 1 + Math.min(1.5, late));
  }

  /** Czy bryła promu leży na linii od kamery do opadającego gracza. */
  private covers(f: PlayerView | undefined): boolean {
    const at = this.group.position, h = at.y + 1 - (f?.y ?? 0);
    if (!f || f.air !== 'fall' || h < 3 || this.eye.y <= at.y) return false;
    const k = h / (this.eye.y - f.y), x = f.x + (this.eye.x - f.x) * k - at.x, z = f.z + (this.eye.z - f.z) * k - at.z;
    return Math.abs(x * this.dx + z * this.dz - BODY.z) < BODY.long + 1 && Math.abs(x * this.dz - z * this.dx) < BODY.wide + 0.6;
  }

  /** Punkt promu w świecie; wynik we wspólnym wektorze. */
  private at(x: number, y: number, z: number): Vector3 {
    const g = this.group.position;
    return p.set(g.x + this.dz * x + this.dx * z, g.y + y, g.z - this.dx * x + this.dz * z);
  }
  /** Smuga ciągnąca się w stronę ogona. */
  private tail(x: number, y: number, z: number, w: number, len: number, c: Color, a: number, frame: number, gain: number): void {
    const q = this.at(x, y, z);
    this.fx.air.push(q.x, q.y, q.z, w, 0, frame, c, a * this.fade, 0.9, Mode.Axis, -this.dx * len, 0, -this.dz * len, gain);
  }
  private lights(time: number, power: number): void {
    const { air, ground } = this.fx, a = this.fade, flick = 1 + 0.08 * Math.sin(time * 47) + 0.05 * Math.sin(time * 31);
    for (const s of [1, -1]) {
      const [x, y, z] = ENGINE;
      this.tail(s * x, y, z + 0.5, 2.1, 5 * power * flick, TEAL, 0.75, F.beam, 1.6);
      this.tail(s * x, y, z + 0.5, 1.0, 3 * power * flick, CORE, 0.9, F.beam, 2);
      this.tail(s * x, y, z, 1.5, 19 * power, TEAL, 0.2, F.beam, 1);
      const q = this.at(s * x, y, z + 0.2);
      air.push(q.x, q.y, q.z, 3.4 * flick, 0, F.glow, TEAL, 0.6 * a, 1, Mode.Billboard, 0, 0, 0, 1.4);
      this.tail(s * TIP[0], TIP[1], TIP[2], 0.28, 12, s > 0 ? TEAL : MAGENTA, 0.5, F.beam, 1.4);
      const t = this.at(s * 7.42, 2.42, 1.3), blink = Math.max(0, Math.sin(time * 5 + s)) ** 8;
      air.push(t.x, t.y, t.z, 0.7 + blink * 1.5, 0, F.glow, MAGENTA, (0.35 + 0.65 * blink) * a, 1, Mode.Billboard, 0, 0, 0, 1.5);
    }
    // Pęd powietrza: cienkie smugi mijające kadłub, każda na swoim torze
    for (let i = 0; i < STREAKS; i++) {
      const cycle = time * 1.15 + i * 0.381, n = Math.floor(cycle), k = cycle - n, h = Math.abs(Math.sin(i * 127.1 + n * 311.7) * 43758.5) % 1;
      this.tail((i % 2 ? 1 : -1) * (3 + h * 15), -3 + h * 5, 24 - k * 48, 0.09, 5, CORE, 0.22 * Math.sin(k * Math.PI), F.streak, 1);
    }
    // Cień: trzy plamy układające się w kadłub i skrzydła
    const dim = 0.62 * a;
    for (const [z, size, k] of SHADOW) { const q = this.at(0, 0, z); ground.push(q.x, 0.022, q.z, size, 0, F.scorch, BLACK, dim * k, 0, Mode.Flat); }
    for (const s of [1, -1]) { const q = this.at(s * 4.6, 0, 3); ground.push(q.x, 0.022, q.z, 7, 0, F.scorch, BLACK, dim * 0.7, 0, Mode.Flat); }
  }

  /** Rysuje się poza kadrem, żeby geometria trafiła na kartę przed meczem. */
  warm(on: boolean): void {
    this.hull.frustumCulled = this.ramp.frustumCulled = !on;
    this.group.visible = on;
  }
  clear(): void { this.on = false; this.group.visible = false; }
  dispose(): void {
    this.group.removeFromParent();
    this.hull.geometry.dispose(); this.ramp.geometry.dispose(); this.paint.mat.dispose();
  }
}
const SHADOW: readonly (readonly [number, number, number])[] = [[0.5, 8, 0.7], [5, 9.5, 0.8], [10, 6.5, 0.7]];
