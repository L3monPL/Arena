import { PLAYER } from '../config';
import type { Player } from './world';

/** Reguła krzaków; wspólna dla snapshotów i wzroku botów. */
export function visibleTo(viewer: Player | null, target: Player): boolean {
  if (viewer === target || target.bush < 0 || target.revealT > 0 || !target.alive) return true;
  if (!viewer) return false;
  // Odpadły już nie wróci do gry, więc może oglądać wszystkich.
  if (!viewer.alive) return true;
  return viewer.bush === target.bush
    || Math.hypot(viewer.x - target.x, viewer.y, viewer.z - target.z) < PLAYER.bushRevealDist;
}
