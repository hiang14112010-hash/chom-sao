import type { Frame, Hand, Vec2 } from '../../types';
import { dist, handSize } from '../../handMath';
import type { PlanetId } from './data';

export const PINCH_START = 0.25;
export const PINCH_END = 0.4;
export const GRAB_MARGIN_PX = 40;
export const THROW_SPEED = 900; // px/s
const VEL_WINDOW_MS = 110;

export type Body = { id: PlanetId; x: number; y: number; r: number };
type Side = Hand['side'];

export type GrabEvent =
  | { type: 'grab'; side: Side; id: PlanetId; at: Vec2 }
  | { type: 'move'; side: Side; id: PlanetId; at: Vec2 }
  | { type: 'release'; side: Side; id: PlanetId; at: Vec2; vel: Vec2 };

/** Thumb–index pinch with hysteresis (in hand sizes). */
export function isPinching(h: Hand, was: boolean): boolean {
  const r = dist(h.lm[4], h.lm[8]) / handSize(h);
  return was ? r < PINCH_END : r < PINCH_START;
}

/** Midpoint of thumb tip and index tip, normalized screen. */
export function pinchPoint(h: Hand): Vec2 {
  return { x: (h.lm[4].x + h.lm[8].x) / 2, y: (h.lm[4].y + h.lm[8].y) / 2 };
}

/** Nearest planet whose on-screen disc (plus a margin) contains the point; skips taken ones. */
export function pickPlanet(at: Vec2, bodies: Body[], taken: Set<PlanetId>): PlanetId | null {
  let best: PlanetId | null = null;
  let bestD = Infinity;
  for (const b of bodies) {
    if (taken.has(b.id)) continue;
    const d = Math.hypot(at.x - b.x, at.y - b.y);
    if (d < b.r + GRAB_MARGIN_PX && d < bestD) {
      best = b.id;
      bestD = d;
    }
  }
  return best;
}

/** Per-hand pinch → grab / move / release of planets. One planet per hand, one hand per planet. */
export function createGrabber() {
  const state = new Map<Side, { pinching: boolean; id: PlanetId | null; trail: { t: number; p: Vec2 }[] }>();
  const get = (s: Side) => {
    let v = state.get(s);
    if (!v) state.set(s, (v = { pinching: false, id: null, trail: [] }));
    return v;
  };

  function velocity(trail: { t: number; p: Vec2 }[]): Vec2 {
    if (trail.length < 2) return { x: 0, y: 0 };
    const a = trail[0];
    const b = trail[trail.length - 1];
    const dt = (b.t - a.t) / 1000;
    if (dt <= 0) return { x: 0, y: 0 };
    return { x: (b.p.x - a.p.x) / dt, y: (b.p.y - a.p.y) / dt };
  }

  return {
    held(): Map<PlanetId, Side> {
      const m = new Map<PlanetId, Side>();
      for (const [side, s] of state) if (s.id) m.set(s.id, side);
      return m;
    },
    update(f: Frame, screen: { w: number; h: number }, bodies: Body[], now: number): GrabEvent[] {
      const out: GrabEvent[] = [];
      if (f.fresh === false) return out; // nothing new to measure
      const seen = new Set<Side>();
      for (const h of f.hands) {
        seen.add(h.side);
        const s = get(h.side);
        const pp = pinchPoint(h);
        const at = { x: pp.x * screen.w, y: pp.y * screen.h };
        const pinching = isPinching(h, s.pinching);
        s.trail.push({ t: now, p: at });
        while (s.trail.length > 1 && now - s.trail[0].t > VEL_WINDOW_MS) s.trail.shift();
        if (pinching && !s.pinching) {
          const taken = new Set(this.held().keys());
          const id = pickPlanet(at, bodies, taken);
          if (id) {
            s.id = id;
            out.push({ type: 'grab', side: h.side, id, at });
          }
        } else if (pinching && s.id) {
          out.push({ type: 'move', side: h.side, id: s.id, at });
        } else if (!pinching && s.id) {
          out.push({ type: 'release', side: h.side, id: s.id, at, vel: velocity(s.trail) });
          s.id = null;
        }
        s.pinching = pinching;
      }
      // a hand that vanished drops whatever it held, gently
      for (const [side, s] of state) {
        if (seen.has(side)) continue;
        if (s.id) {
          const last = s.trail[s.trail.length - 1]?.p ?? { x: 0, y: 0 };
          out.push({ type: 'release', side, id: s.id, at: last, vel: { x: 0, y: 0 } });
        }
        state.delete(side);
      }
      return out;
    },
  };
}
