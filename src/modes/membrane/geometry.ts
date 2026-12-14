import type { Hand, Vec2 } from '../../types';
import { FINGERTIPS } from '../../types';
import { dist, getAspect, handSize, palmCenter } from '../../handMath';

export type BoundaryKind = 'none' | 'one' | 'two';

/** A fingertip counts as spread when it is this many hand sizes from the wrist. */
const SPREAD = 1.3;
/** Two hands merge when their closest fingertips are within this (screen heights). */
const MERGE_DIST = 0.06;
/** After the film forms, the hands must part beyond this before a new touch closes it. */
const REARM_DIST = 0.12;

function spreadTips(h: Hand): Vec2[] {
  const s = handSize(h);
  return FINGERTIPS.map((i) => h.lm[i]).filter((p) => dist(p, h.lm[0]) > SPREAD * s);
}

/** Order points by angle around their centroid (in isotropic space) → simple star-shaped loop. */
export function orderLoop(pts: Vec2[]): Vec2[] {
  const a = getAspect();
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return [...pts].sort((p, q) => Math.atan2(p.y - cy, (p.x - cx) * a) - Math.atan2(q.y - cy, (q.x - cx) * a));
}

/** Shoelace area in isotropic screen units. */
export function polygonArea(pts: Vec2[]): number {
  const a = getAspect();
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    s += p.x * a * q.y - q.x * a * p.y;
  }
  return Math.abs(s) / 2;
}

export function closestTips(a: Hand, b: Hand): number {
  let best = Infinity;
  for (const i of FINGERTIPS) for (const j of FINGERTIPS) best = Math.min(best, dist(a.lm[i], b.lm[j]));
  return best;
}

/**
 * The two-hand film never tears from stretching. It closes only when the fingertips of the
 * two hands touch again after having moved apart (the gesture of pressing it shut).
 */
export function createCloseWatch() {
  let armed = false;
  return {
    update(kind: BoundaryKind, closest: number): boolean {
      if (kind !== 'two') {
        armed = false;
        return false;
      }
      if (closest > REARM_DIST) armed = true;
      if (armed && closest < MERGE_DIST) {
        armed = false;
        return true;
      }
      return false;
    },
    reset() {
      armed = false;
    },
  };
}

export function spanOf(hands: Hand[]): number {
  if (hands.length < 2) return 0;
  const s = (handSize(hands[0]) + handSize(hands[1])) / 2;
  return dist(palmCenter(hands[0]), palmCenter(hands[1])) / s;
}

/**
 * Stateful boundary: one spread hand → 5-ish point loop; two hands that start with their
 * fingertips together latch into one big 10-point film until a hand is lost or it tears.
 */
export function createBoundary() {
  let latched = false;
  let torn = false;
  let apartSinceTear = false;
  return {
    update(hands: Hand[]): { kind: BoundaryKind; pts: Vec2[] } {
      if (hands.length === 0) {
        latched = false;
        torn = false;
        return { kind: 'none', pts: [] };
      }
      if (hands.length >= 2) {
        const [a, b] = hands;
        const closest = closestTips(a, b);
        if (torn) {
          // a closed film only re-forms after the hands part and touch again
          if (closest > REARM_DIST) apartSinceTear = true;
          if (!(apartSinceTear && closest < MERGE_DIST)) return { kind: 'none', pts: [] };
          torn = false;
        }
        if (closest < MERGE_DIST) latched = true;
        if (latched) {
          const pts = [...FINGERTIPS.map((i) => a.lm[i]), ...FINGERTIPS.map((i) => b.lm[i])];
          return { kind: 'two', pts: orderLoop(pts) };
        }
        // not merged: the right hand (on screen) makes its own small film
        const right = palmCenter(a).x > palmCenter(b).x ? a : b;
        return one(right);
      }
      latched = false;
      if (torn) return { kind: 'none', pts: [] };
      return one(hands[0]);
    },
    tear() {
      torn = true;
      latched = false;
      apartSinceTear = false;
    },
    isTorn: () => torn,
  };

  function one(h: Hand): { kind: BoundaryKind; pts: Vec2[] } {
    const tips = spreadTips(h);
    if (tips.length < 4) return { kind: 'none', pts: [] };
    // close the loop through the base of the palm so the film spans the whole hand
    const pts = FINGERTIPS.map((i) => h.lm[i]);
    return { kind: 'one', pts: orderLoop(pts) };
  }
}
