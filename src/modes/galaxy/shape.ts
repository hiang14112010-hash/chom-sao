import type { Hand } from '../../types';
import { dist, getAspect } from '../../handMath';

/**
 * How the palm is held: `squash` ≈ cos(tilt) from how wide the palm looks relative to its
 * length (edge-on palms look narrow); `roll` = in-screen angle of the hand's up direction.
 */
export function palmTilt(h: Hand): { squash: number; roll: number } {
  const width = dist(h.lm[5], h.lm[17]);
  const length = dist(h.lm[0], h.lm[9]);
  const squash = Math.max(0.28, Math.min(1, width / (length * 0.62)));
  const a = getAspect();
  const roll = Math.atan2(h.lm[9].y - h.lm[0].y, (h.lm[9].x - h.lm[0].x) * a) + Math.PI / 2;
  return { squash, roll };
}
