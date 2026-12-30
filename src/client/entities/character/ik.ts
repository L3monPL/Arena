import { Quaternion, Vector3, type Bone } from 'three';

const DOWN = new Vector3(0, -1, 0);
const d = new Vector3(), pole = new Vector3(), el = new Vector3(), dir = new Vector3(), q = new Quaternion();

/**
 * Dwukostne IK ręki. Kości są dziećmi korzenia, więc pozycje i obroty idą wprost.
 * Cel poza zasięgiem jest przyciągany; `hand` dostaje faktyczne położenie dłoni.
 */
export function solveArm(up: Bone, fore: Bone, hand: Bone, shoulder: Vector3, target: Vector3, l1: number, l2: number,
  px: number, py: number, pz: number): void {
  d.copy(target).sub(shoulder);
  const max = (l1 + l2) * 0.998, len = Math.min(Math.max(d.length(), 0.12), max);
  d.normalize();
  pole.set(px, py, pz).addScaledVector(d, -(px * d.x + py * d.y + pz * d.z)).normalize();
  const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  el.copy(shoulder).addScaledVector(d, a).addScaledVector(pole, h);
  up.position.copy(shoulder);
  up.quaternion.setFromUnitVectors(DOWN, dir.copy(el).sub(shoulder).normalize());
  fore.position.copy(el);
  hand.position.copy(shoulder).addScaledVector(d, len);
  fore.quaternion.setFromUnitVectors(DOWN, dir.copy(hand.position).sub(el).normalize());
  q.copy(fore.quaternion);
  hand.quaternion.copy(q);
}
