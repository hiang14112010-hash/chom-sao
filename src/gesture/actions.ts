import type { Frame, Hand, Vec2 } from '../types';
import { dist, handSize, palmCenter } from '../handMath';

/** Thumb tip ↔ middle tip touch. Needs a release (> 0.35 hand sizes) between taps. */
export function createTapDetector() {
  const armed: Record<string, boolean> = { Left: false, Right: false };
  let lastTap = -Infinity;
  return {
    update(f: Frame): { tapped: boolean; at?: Vec2; hand?: Hand } {
      let result: { tapped: boolean; at?: Vec2; hand?: Hand } = { tapped: false };
      for (const h of f.hands) {
        const r = dist(h.lm[4], h.lm[12]) / handSize(h);
        if (r > 0.35) armed[h.side] = true;
        else if (r < 0.18 && armed[h.side]) {
          armed[h.side] = false;
          if (f.t - lastTap >= 400 && !result.tapped) {
            lastTap = f.t;
            result = {
              tapped: true,
              at: { x: (h.lm[4].x + h.lm[12].x) / 2, y: (h.lm[4].y + h.lm[12].y) / 2 },
              hand: h,
            };
          }
        }
      }
      return result;
    },
  };
}

/** Two palms meeting quickly. Fires once; re-arms when the palms separate again. */
export function createClapDetector() {
  let prev: { t: number; d: number } | null = null;
  let recentFast = -Infinity;
  let armed = true;
  return {
    update(f: Frame): boolean {
      if (f.fresh === false) return false; // repeated detection: no new motion to measure
      if (f.hands.length < 2) {
        prev = null;
        return false;
      }
      const [a, b] = f.hands;
      const size = (handSize(a) + handSize(b)) / 2;
      const d = dist(palmCenter(a), palmCenter(b)) / size;
      let fired = false;
      if (prev && f.t > prev.t) {
        const speed = (prev.d - d) / ((f.t - prev.t) / 1000);
        if (speed > 2.5) recentFast = f.t;
      }
      if (d > 1.0) armed = true;
      if (armed && d < 0.6 && f.t - recentFast <= 150) {
        fired = true;
        armed = false;
      }
      prev = { t: f.t, d };
      return fired;
    },
  };
}

/** Closed fist held ≥ 250 ms, then an open palm within 300 ms of the last fist frame. */
export function createBurstDetector() {
  let fistStart: number | null = null;
  let lastFist = -Infinity;
  let fistLongEnough = false;
  return {
    update(f: Frame): { burst: boolean; hand?: Hand } {
      const fist = f.hands.find((h) => h.label === 'Closed_Fist');
      const open = f.hands.find((h) => h.label === 'Open_Palm');
      if (fist) {
        if (fistStart === null) fistStart = f.t;
        lastFist = f.t;
        if (f.t - fistStart >= 250) fistLongEnough = true;
        return { burst: false };
      }
      fistStart = null;
      if (open && fistLongEnough && f.t - lastFist <= 300) {
        fistLongEnough = false;
        return { burst: true, hand: open };
      }
      if (f.t - lastFist > 300) fistLongEnough = false;
      return { burst: false };
    },
  };
}

/** Palm-center velocity in normalized screen units per second. */
export function waveVelocity(prev: Hand | undefined, h: Hand, dtMs: number): Vec2 {
  if (!prev || dtMs <= 0) return { x: 0, y: 0 };
  const a = palmCenter(prev);
  const b = palmCenter(h);
  return { x: ((b.x - a.x) * 1000) / dtMs, y: ((b.y - a.y) * 1000) / dtMs };
}
