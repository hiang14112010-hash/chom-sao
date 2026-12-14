import type { Hand, Vec2 } from '../../types';
import { dist, getAspect } from '../../handMath';
import { gauss, rng } from '../../rng';

/** Angular speed of the disk (rad/ms). */
export const SPIN = 0.0009;

/**
 * Two-arm spiral galaxy as px pairs: center + squash(rotate(disk point, t·SPIN)).
 * `tilt` (rad) foreshortens the disk vertically by cos(tilt). Deterministic.
 */
export function galaxyTargets(n: number, center: Vec2, radius: number, tilt: number, t: number): Float32Array {
  const r = rng(91);
  const out = new Float32Array(n * 2);
  const spin = t * SPIN;
  const sq = Math.cos(tilt);
  for (let i = 0; i < n; i++) {
    const pick = r();
    let x: number;
    let y: number;
    if (pick < 0.16) {
      // bulge
      const rr = Math.abs(gauss(r)) * 0.09;
      const a = r() * Math.PI * 2;
      x = Math.cos(a) * rr;
      y = Math.sin(a) * rr;
    } else if (pick < 0.86) {
      const arm = r() < 0.5 ? 0 : Math.PI;
      const rad = 0.06 + Math.pow(r(), 0.9) * 0.9;
      const th = Math.log(rad / 0.06) / 0.36 + arm + gauss(r) * (0.18 + rad * 0.12);
      x = Math.cos(th) * rad;
      y = Math.sin(th) * rad;
    } else {
      // faint halo of field stars
      const rad = Math.sqrt(r()) * 0.95;
      const a = r() * Math.PI * 2;
      x = Math.cos(a) * rad;
      y = Math.sin(a) * rad;
    }
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    const c = Math.cos(spin);
    const s = Math.sin(spin);
    const rx = x * c - y * s;
    const ry = x * s + y * c;
    out[i * 2] = center.x + rx * radius;
    out[i * 2 + 1] = center.y + ry * radius * sq;
  }
  return out;
}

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
