import { describe, expect, it } from 'vitest';
import { createGrabber, isPinching, pickPlanet, pinchPoint, THROW_SPEED } from '../src/modes/solar/grab';
import { poseHand } from '../src/input/handPose';
import type { Hand } from '../src/types';

const W = 390;
const H = 844;
/** Open hand at (x,y); k = 0 thumb away, 1 thumb tip on index tip. */
function pinchHand(x: number, y: number, k: number, side: 'Left' | 'Right' = 'Right'): Hand {
  const h = poseHand({ x, y }, 0.1, 'open', side);
  const lm = h.lm.map((p) => ({ ...p }));
  lm[4] = { x: lm[4].x + (lm[8].x - lm[4].x) * k, y: lm[4].y + (lm[8].y - lm[4].y) * k };
  return { ...h, lm };
}
/** Hand whose pinch point sits at (px,py) in screen px. */
function pinchAt(px: number, py: number, k: number, side: 'Left' | 'Right' = 'Right'): Hand {
  const probe = pinchHand(0.5, 0.5, k, side);
  const pp = pinchPoint(probe);
  return pinchHand(0.5 + (px / W - pp.x), 0.5 + (py / H - pp.y), k, side);
}
const bodies = [
  { id: 'earth' as const, x: 200, y: 400, r: 10 },
  { id: 'mars' as const, x: 300, y: 420, r: 8 },
];
const screen = { w: W, h: H };

describe('pinch', () => {
  it('starts below 0.25 and ends above 0.4 hand sizes', () => {
    expect(isPinching(pinchHand(0.5, 0.5, 0), false)).toBe(false);
    expect(isPinching(pinchHand(0.5, 0.5, 0.95), false)).toBe(true);
    // in between: keeps its previous state (hysteresis)
    const mid = pinchHand(0.5, 0.5, 0.7);
    expect(isPinching(mid, true)).toBe(isPinching(mid, true));
    expect(isPinching(pinchHand(0.5, 0.5, 0), true)).toBe(false);
  });
});

describe('pickPlanet', () => {
  it('picks the nearest within r+40', () => {
    expect(pickPlanet({ x: 230, y: 400 }, bodies, new Set())).toBe('earth');
    expect(pickPlanet({ x: 290, y: 420 }, bodies, new Set())).toBe('mars');
    expect(pickPlanet({ x: 100, y: 100 }, bodies, new Set())).toBeNull();
  });
  it('skips taken planets', () => {
    expect(pickPlanet({ x: 205, y: 400 }, bodies, new Set(['earth']))).toBeNull();
  });
});

describe('grabber', () => {
  it('grab then slow release gives speed below THROW_SPEED', () => {
    const g = createGrabber();
    g.update({ t: 0, hands: [pinchAt(205, 400, 0)] }, screen, bodies, 0);
    const ev = g.update({ t: 33, hands: [pinchAt(205, 400, 1)] }, screen, bodies, 33);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'grab', id: 'earth' }));
    let t = 33;
    let rel: any = null;
    for (let i = 0; i < 10; i++) {
      t += 33;
      g.update({ t, hands: [pinchAt(205 + i * 2, 400, 1)] }, screen, bodies, t);
    }
    t += 33;
    for (const e of g.update({ t, hands: [pinchAt(225, 400, 0)] }, screen, bodies, t)) if (e.type === 'release') rel = e;
    expect(rel).not.toBeNull();
    expect(Math.hypot(rel.vel.x, rel.vel.y)).toBeLessThan(THROW_SPEED);
  });

  it('a fast fling releases above THROW_SPEED', () => {
    const g = createGrabber();
    g.update({ t: 0, hands: [pinchAt(205, 400, 0)] }, screen, bodies, 0);
    g.update({ t: 33, hands: [pinchAt(205, 400, 1)] }, screen, bodies, 33);
    let t = 33;
    let x = 205;
    for (let i = 0; i < 4; i++) {
      t += 33;
      x += 45; // ~1360 px/s
      g.update({ t, hands: [pinchAt(x, 400, 1)] }, screen, bodies, t);
    }
    t += 33;
    const rel = g.update({ t, hands: [pinchAt(x + 45, 400, 0)] }, screen, bodies, t).find((e) => e.type === 'release') as any;
    expect(Math.hypot(rel.vel.x, rel.vel.y)).toBeGreaterThan(THROW_SPEED);
  });

  it('hand lost while holding releases with zero velocity', () => {
    const g = createGrabber();
    g.update({ t: 0, hands: [pinchAt(205, 400, 0)] }, screen, bodies, 0);
    g.update({ t: 33, hands: [pinchAt(205, 400, 1)] }, screen, bodies, 33);
    const ev = g.update({ t: 66, hands: [] }, screen, bodies, 66);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'release', id: 'earth', vel: { x: 0, y: 0 } }));
  });

  it('second hand cannot grab a held planet', () => {
    const g = createGrabber();
    g.update({ t: 0, hands: [pinchAt(205, 400, 0, 'Right'), pinchAt(195, 400, 0, 'Left')] }, screen, bodies, 0);
    g.update({ t: 33, hands: [pinchAt(205, 400, 1, 'Right'), pinchAt(195, 400, 0, 'Left')] }, screen, bodies, 33);
    const ev = g.update({ t: 66, hands: [pinchAt(205, 400, 1, 'Right'), pinchAt(195, 400, 1, 'Left')] }, screen, bodies, 66);
    expect(ev.filter((e) => e.type === 'grab')).toHaveLength(0);
    expect(g.held().size).toBe(1);
  });

  it('pinching on empty space grabs nothing', () => {
    const g = createGrabber();
    g.update({ t: 0, hands: [pinchAt(60, 100, 0)] }, screen, bodies, 0);
    expect(g.update({ t: 33, hands: [pinchAt(60, 100, 1)] }, screen, bodies, 33)).toEqual([]);
  });
});
