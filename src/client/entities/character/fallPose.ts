import { Euler, Vector3, type Bone, type Object3D } from 'three';
import { clamp, damp, lerp, smooth, wrapAngle } from '../math';
import { solveArm } from './ik';
import { B, DIM } from './rig';

const S = new Vector3(), T = new Vector3(), e = new Euler();
/** Punkt, wokół którego przechyla się całe ciało. */
const PIVOT = 0.95;

/** Poza w powietrzu nakładana na zwykłą animację z wagą: na brzuchu w szybkim opadaniu, prawie pionowo na ciągu. */
export class FallPose {
  /** 0 = na ziemi, 1 = w pełni w powietrzu. */
  weight = 0;
  private prone = 0;
  private roll = 0;
  private lean = 0;

  leap(): void { this.weight = 1; this.prone = 0.25; this.roll = this.lean = 0; }
  reset(): void { this.weight = 0; }
  /** Kąt, w który ma się obrócić ciało: w stronę lotu, a bez ruchu w bok bez zmian. */
  heading(vx: number, vz: number, yaw: number): number { return Math.hypot(vx, vz) > 1.5 ? Math.atan2(vz, vx) : yaw; }

  update(flying: boolean, vy: number, speed: number, turn: number, dt: number): void {
    this.weight = flying ? damp(this.weight, 1, 14, dt) : this.weight < 0.01 ? 0 : damp(this.weight, 0, 16, dt);
    if (!flying) return;
    this.prone = damp(this.prone, smooth(-3, -6.2, vy), 6, dt);
    this.lean = damp(this.lean, clamp(speed / 17, 0, 1), 6, dt);
    this.roll = damp(this.roll, clamp(wrapAngle(turn) * 0.6, -0.55, 0.55), 7, dt);
  }

  apply(b: Bone[], weapon: Object3D, girth: number, t: number): void {
    const w = this.weight, k = this.prone;
    if (w === 0) return;
    const root = b[B.root], sway = Math.sin(t * 5.1) * 0.05, shake = Math.sin(t * 23) * 0.025 * k;
    root.quaternion.setFromEuler(e.set(w * lerp(0.08 + this.lean * 0.5, 1.12 + this.lean * 0.16, k), 0, w * (this.roll + sway * 0.6)));
    S.set(0, PIVOT, 0).applyQuaternion(root.quaternion);
    root.position.set(-S.x, PIVOT - S.y, -S.z);
    this.bend(b[B.hips], lerp(0.1, -0.12, k), 0, 0);
    this.bend(b[B.spine], lerp(0.02, -0.2, k), 0, sway * 0.5);
    this.bend(b[B.head], lerp(0.12, -0.62, k), 0, 0);
    this.bend(b[B.thighL], lerp(-0.42, 0.12, k) + sway, 0, lerp(0.14, 0.42, k));
    this.bend(b[B.thighR], lerp(-0.08, 0.16, k) - sway, 0, -lerp(0.14, 0.42, k));
    this.bend(b[B.shinL], lerp(0.75, 0.7, k) + shake, 0, 0);
    this.bend(b[B.shinR], lerp(0.5, 0.82, k) - shake, 0, 0);
    this.bend(b[B.footL], 0.55, 0, 0);
    this.bend(b[B.footR], 0.55, 0, 0);
    // Powietrze z dołu unosi poły i szalik
    const flap = Math.sin(t * 19) * 0.12;
    this.bend(b[B.clothF], -lerp(0.4, 0.15, k) - flap * 0.4, 0, 0);
    this.bend(b[B.clothB], lerp(0.45, 0.8, k) + flap, 0, 0);
    this.bend(b[B.clothL], 0, 0, 0.5 + flap * 0.6);
    this.bend(b[B.clothR], 0, 0, -0.5 + flap * 0.6);
    this.bend(b[B.tail1], 1.5 + flap, 0, sway * 3);
    this.bend(b[B.tail2], 0.3 - flap * 2, 0, 0);

    b[B.spine].updateMatrix();
    const sx = DIM.shoulderX * (0.6 + 0.4 * girth), sy = DIM.shoulderY - DIM.spineY;
    for (const side of [1, -1]) {
      const [up, fore, hand] = side > 0 ? [B.uarmL, B.farmL, B.handL] : [B.uarmR, B.farmR, B.handR];
      S.set(side * sx, sy, 0).applyMatrix4(b[B.spine].matrix);
      T.set(side * lerp(0.56, 0.78, k), lerp(0.98, 1.42, k) + shake * side * 2, lerp(0.22, 0.12, k) + sway * side);
      T.lerpVectors(b[hand].position, T, w);
      solveArm(b[up], b[fore], b[hand], S, T, DIM.upper, DIM.fore, side * 0.6, lerp(-0.5, 0.1, k), -0.8);
    }
    weapon.visible = weapon.visible && w < 0.35;
  }
  private bend(o: Bone, x: number, y: number, z: number): void {
    const r = o.rotation, w = this.weight;
    r.set(lerp(r.x, x, w), lerp(r.y, y, w), lerp(r.z, z, w));
  }
}
