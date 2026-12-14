import { describe, expect, it } from 'vitest';
import { createBoundary, createCloseWatch, polygonArea } from '../src/modes/membrane/geometry';
import { createCloth } from '../src/modes/membrane/cloth';
import { EFFECTS } from '../src/modes/membrane/effectList';
import { hand } from './helpers';
import { poseHand } from '../src/input/handPose';

const finite = (pts: { x: number; y: number }[]) => pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y));

/** Two open hands with fingertips facing each other; gap = distance between palm centers' x. */
function pair(gapX: number) {
  return [
    poseHand({ x: 0.5 - gapX / 2, y: 0.55 }, 0.1, 'open', 'Left', 1.2),
    poseHand({ x: 0.5 + gapX / 2, y: 0.55 }, 0.1, 'open', 'Right', -1.2),
  ];
}

describe('boundary', () => {
  it('one spread hand gives 5-point loop', () => {
    const b = createBoundary();
    const r = b.update([hand('open')]);
    expect(r.kind).toBe('one');
    expect(r.pts).toHaveLength(5);
    expect(finite(r.pts)).toBe(true);
    expect(polygonArea(r.pts)).toBeGreaterThan(0);
  });

  it('fist gives none', () => {
    const b = createBoundary();
    expect(b.update([hand('fist')]).kind).toBe('none');
  });

  it('two hands close merge to 10 points', () => {
    const b = createBoundary();
    const r = b.update(pair(0.42));
    expect(r.kind).toBe('two');
    expect(r.pts).toHaveLength(10);
  });

  it('two hands stay merged while pulled apart', () => {
    const b = createBoundary();
    b.update(pair(0.42));
    expect(b.update(pair(0.8)).kind).toBe('two');
  });

  it('two hands far apart at start stay one-hand (right hand)', () => {
    const b = createBoundary();
    const hs = [poseHand({ x: 0.15, y: 0.5 }, 0.1, 'open', 'Left'), poseHand({ x: 0.85, y: 0.5 }, 0.1, 'open', 'Right')];
    const r = b.update(hs);
    expect(r.kind).toBe('one');
    expect(r.pts).toHaveLength(5);
    expect(r.pts.every((p) => p.x > 0.5)).toBe(true);
  });

  it('losing a hand during two falls back to one', () => {
    const b = createBoundary();
    b.update(pair(0.42));
    const r = b.update([pair(0.42)[0]]);
    expect(r.kind).toBe('one');
    expect(r.pts).toHaveLength(5);
    expect(finite(r.pts)).toBe(true);
  });

  it('reset after tear needs hands to come together again', () => {
    const b = createBoundary();
    b.update(pair(0.42));
    b.tear();
    expect(b.update(pair(1.3)).kind).toBe('none');
    expect(b.update(pair(0.42)).kind).toBe('two');
  });
});

describe('closeWatch', () => {
  it('stretching far never closes', () => {
    const w = createCloseWatch();
    expect(w.update('two', 0.02)).toBe(false);
    for (let i = 0; i < 30; i++) expect(w.update('two', 0.02 + i * 0.05)).toBe(false);
  });
  it('touching again after separating closes', () => {
    const w = createCloseWatch();
    w.update('two', 0.03);
    w.update('two', 0.3);
    expect(w.update('two', 0.04)).toBe(true);
    expect(w.update('two', 0.03)).toBe(false);
  });
  it('staying touched at latch time does not close', () => {
    const w = createCloseWatch();
    for (let i = 0; i < 20; i++) expect(w.update('two', 0.03)).toBe(false);
  });
  it('one-hand film never closes this way', () => {
    const w = createCloseWatch();
    w.update('one', 0.3);
    expect(w.update('one', 0.01)).toBe(false);
  });
});

describe('cloth', () => {
  const square = (cx: number, cy: number, r: number) =>
    Array.from({ length: 8 }, (_, i) => ({ x: cx + Math.cos((i / 8) * Math.PI * 2) * r, y: cy + Math.sin((i / 8) * Math.PI * 2) * r }));

  it('stays within pinned boundary bbox after 120 steps', () => {
    const c = createCloth(24);
    const bd = square(200, 300, 100);
    for (let i = 0; i < 120; i++) {
      c.pin(bd);
      c.step(16);
    }
    const p = c.positions();
    expect(p.length).toBe(24 * 24 * 2);
    for (let i = 0; i < p.length; i += 2) {
      expect(p[i]).toBeGreaterThanOrEqual(99);
      expect(p[i]).toBeLessThanOrEqual(301);
      expect(p[i + 1]).toBeGreaterThanOrEqual(199);
      expect(p[i + 1]).toBeLessThanOrEqual(401);
    }
  });

  it('has no NaN after a big boundary jump', () => {
    const c = createCloth(24);
    c.pin(square(200, 300, 100));
    c.step(16);
    c.pin(square(600, 900, 300));
    for (let i = 0; i < 10; i++) c.step(16);
    expect(Array.from(c.positions()).every(Number.isFinite)).toBe(true);
  });

  it('wobbles: inner points lag behind a moving boundary', () => {
    const c = createCloth(24);
    c.pin(square(200, 300, 100));
    for (let i = 0; i < 60; i++) c.step(16);
    c.pin(square(260, 300, 100));
    c.step(16);
    const p = c.positions();
    const center = (12 * 24 + 0) * 2; // ring 12 of 24 rings, first spoke
    // rest x after the move is ~312; a jelly sheet must still be well short of it
    expect(p[center]).toBeLessThan(290);
  });
});

describe('effects', () => {
  it('EFFECTS order matches spec', () => {
    expect(EFFECTS).toEqual(['holo', 'bw-film', 'thermal', 'xray', 'matrix', 'pixel8', 'glitch', 'halftone', 'nightvision', 'kaleido']);
  });
});

describe('boundary after a touch-close (I4)', () => {
  it('stays closed until the hands part and touch again', () => {
    const b = createBoundary();
    expect(b.update(pair(0.42)).kind).toBe('two');
    b.tear();
    expect(b.update(pair(0.42)).kind).toBe('none'); // still touching right after the close
    expect(b.update(pair(1.3)).kind).toBe('none'); // pulled apart: no new film
    expect(b.update(pair(0.42)).kind).toBe('two'); // touch again: new film
  });
});
