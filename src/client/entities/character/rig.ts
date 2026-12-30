import { Bone, Matrix4, Skeleton, Vector3 } from 'three';
import type { V3 } from '../geo';

/** Indeksy kości; kolejność = kolejność w szkielecie. */
export const B = {
  root: 0, hips: 1, spine: 2, head: 3, hat: 4,
  uarmL: 5, farmL: 6, handL: 7, uarmR: 8, farmR: 9, handR: 10,
  thighL: 11, shinL: 12, footL: 13, thighR: 14, shinR: 15, footR: 16,
  clothF: 17, clothB: 18, clothL: 19, clothR: 20, tail1: 21, tail2: 22, bottle: 23,
} as const;

export const DIM = {
  hipY: 0.8, hipX: 0.115, thigh: 0.36, shin: 0.34, ankle: 0.1,
  spineY: 0.86, shoulderX: 0.28, shoulderY: 1.31, upper: 0.33, fore: 0.33,
  neckY: 1.4, headY: 1.59, hatY: 1.7,
} as const;

/** Pozycje spoczynkowe w układzie postaci. Ręce wiszą prosto w dół, żeby IK liczyć od osi -Y. */
const REST: [parent: number, pos: V3][] = [
  [-1, [0, 0, 0]],
  [B.root, [0, DIM.hipY, 0]],
  [B.root, [0, DIM.spineY, 0]],
  [B.spine, [0, DIM.neckY, 0]],
  [B.head, [0, DIM.hatY, 0]],
  // Ręce są dziećmi korzenia: IK ustawia je wprost w jego układzie
  [B.root, [DIM.shoulderX, DIM.shoulderY, 0]],
  [B.root, [DIM.shoulderX, DIM.shoulderY - DIM.upper, 0]],
  [B.root, [DIM.shoulderX, DIM.shoulderY - DIM.upper - DIM.fore, 0]],
  [B.root, [-DIM.shoulderX, DIM.shoulderY, 0]],
  [B.root, [-DIM.shoulderX, DIM.shoulderY - DIM.upper, 0]],
  [B.root, [-DIM.shoulderX, DIM.shoulderY - DIM.upper - DIM.fore, 0]],
  [B.hips, [DIM.hipX, DIM.hipY, 0]],
  [B.thighL, [DIM.hipX, DIM.hipY - DIM.thigh, 0]],
  [B.shinL, [DIM.hipX, DIM.ankle, 0]],
  [B.hips, [-DIM.hipX, DIM.hipY, 0]],
  [B.thighR, [-DIM.hipX, DIM.hipY - DIM.thigh, 0]],
  [B.shinR, [-DIM.hipX, DIM.ankle, 0]],
  [-2, [0, 0, 0]], [-2, [0, 0, 0]], [-2, [0, 0, 0]], [-2, [0, 0, 0]],
  [-3, [0, 0, 0]],
  [B.tail1, [0, 0, 0]],
  [B.handL, [DIM.shoulderX, 0.6, 0.06]],
  [B.handL, [DIM.shoulderX, 0.6, 0.06]],
];

export interface RigSpec {
  cloth: 'spine' | 'hips';
  clothY: number;
  /** Zaczep chusty lub warkocza i środek drugiego segmentu. */
  tail: V3;
  tailLen: number;
  tailOnHead: boolean;
}

export function createSkeleton(spec: RigSpec): Skeleton {
  const abs: Vector3[] = [], bones: Bone[] = [];
  REST.forEach(([parent, p], i) => {
    const bone = new Bone();
    const at = new Vector3(...p);
    let par = parent;
    if (parent === -2) { par = spec.cloth === 'spine' ? B.spine : B.hips; at.set(0, spec.clothY, 0); }
    if (parent === -3) { par = spec.tailOnHead ? B.head : B.spine; at.set(...spec.tail); }
    if (i === B.tail2) at.set(spec.tail[0], spec.tail[1] - spec.tailLen, spec.tail[2]);
    abs.push(at);
    bones.push(bone);
    if (par >= 0) { bones[par].add(bone); bone.position.copy(at).sub(abs[par]); }
  });
  return new Skeleton(bones, abs.map((a) => new Matrix4().makeTranslation(-a.x, -a.y, -a.z)));
}
