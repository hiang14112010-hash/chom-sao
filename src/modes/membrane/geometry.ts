import type { Hand, Vec2 } from '../../types';
import { FINGERTIPS } from '../../types';
import { dist, getAspect, handSize, palmCenter } from '../../handMath';

export type BoundaryKind = 'none' | 'one' | 'two';

/** A fingertip counts as spread when it is this many hand sizes from the wrist. */
const SPREAD = 1.3;
/** Two hands merge when their closest fingertips are within this (screen heights). */
const MERGE_DIST = 0.06;
export const TEAR_SPAN = 7;
export const TEAR_GROWTH = 3;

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

function closestTips(a: Hand, b: Hand): number {
  let best = Infinity;
  for (const i of FINGERTIPS) for (const j of FINGERTIPS) best = Math.min(best, dist(a.lm[i], b.lm[j]));
  return best;
}

/** Torn when the hands are stretched too far apart or the film grows too fast. */
export function isTorn(spanInHandSizes: number, areaGrowthPer100ms: number): boolean {
  return spanInHandSizes > TEAR_SPAN || areaGrowthPer100ms > TEAR_GROWTH;
}

/**
 * Watches the film for tearing. Area growth is only compared within the same film kind:
 * the jump when a second hand joins (one → two) is not a stretch.
 */
export function createTearWatch() {
  let hist: { t: number; a: number }[] = [];
  let lastKind: BoundaryKind = 'none';
  return {
    update(kind: BoundaryKind, area: number, t: number, span: number): boolean {
      if (kind !== lastKind) hist = [];
      lastKind = kind;
      if (kind === 'none') return false;
      hist.push({ t, a: area });
      while (hist.length && t - hist[0].t > 100) hist.shift();
      const growth = hist.length > 1 && hist[0].a > 1e-5 ? area / hist[0].a : 1;
      return kind === 'two' && isTorn(span, growth);
    },
    reset() {
      hist = [];
      lastKind = 'none';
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
  return {
    update(hands: Hand[]): { kind: BoundaryKind; pts: Vec2[] } {
      if (hands.length === 0) {
        latched = false;
        torn = false;
        return { kind: 'none', pts: [] };
      }
      if (hands.length >= 2) {
        const [a, b] = hands;
        const close = closestTips(a, b) < MERGE_DIST;
        if (close) {
          torn = false;
          latched = true;
        }
        if (torn) return { kind: 'none', pts: [] };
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
