import { describe, expect, it } from 'vitest';
import { createBurstDetector, createClapDetector, createTapDetector, waveVelocity } from '../src/gesture/actions';
import { hand } from './helpers';
import type { Hand } from '../src/types';

/** Open hand with the thumb tip moved onto (k=1) or away from (k=0) the middle tip. */
function tapHand(k: number): Hand {
  const h = hand('open');
  const lm = h.lm.map((p) => ({ ...p }));
  const far = { x: lm[4].x, y: lm[4].y };
  lm[4] = { x: far.x + (lm[12].x - far.x) * k, y: far.y + (lm[12].y - far.y) * k };
  return { ...h, lm };
}

describe('tap', () => {
  it('detects thumb-middle touch', () => {
    const d = createTapDetector();
    expect(d.update({ t: 0, hands: [tapHand(0)] }).tapped).toBe(false);
    const r = d.update({ t: 33, hands: [tapHand(1)] });
    expect(r.tapped).toBe(true);
    expect(r.at).toBeDefined();
  });

  it('needs release between taps', () => {
    const d = createTapDetector();
    d.update({ t: 0, hands: [tapHand(0)] });
    expect(d.update({ t: 33, hands: [tapHand(1)] }).tapped).toBe(true);
    expect(d.update({ t: 600, hands: [tapHand(1)] }).tapped).toBe(false);
  });

  it('debounces 400ms', () => {
    const d = createTapDetector();
    d.update({ t: 0, hands: [tapHand(0)] });
    expect(d.update({ t: 33, hands: [tapHand(1)] }).tapped).toBe(true);
    d.update({ t: 100, hands: [tapHand(0)] });
    expect(d.update({ t: 200, hands: [tapHand(1)] }).tapped).toBe(false);
    d.update({ t: 450, hands: [tapHand(0)] });
    expect(d.update({ t: 500, hands: [tapHand(1)] }).tapped).toBe(true);
  });
});

describe('clap', () => {
  it('needs two hands closing fast', () => {
    const d = createClapDetector();
    let fired = false;
    for (let i = 0; i <= 6; i++) {
      const gap = 0.3 - i * 0.05; // 0.3 → 0.0 over 200 ms
      fired =
        d.update({ t: i * 33, hands: [hand('open', 0.5 - gap / 2, 0.6, 'Left'), hand('open', 0.5 + gap / 2, 0.6, 'Right')] }) ||
        fired;
    }
    expect(fired).toBe(true);
  });

  it('slow approach is not a clap', () => {
    const d = createClapDetector();
    let fired = false;
    for (let i = 0; i <= 90; i++) {
      const gap = 0.3 - i * (0.3 / 90); // over 3 s
      fired =
        d.update({ t: i * 33, hands: [hand('open', 0.5 - gap / 2, 0.6, 'Left'), hand('open', 0.5 + gap / 2, 0.6, 'Right')] }) ||
        fired;
    }
    expect(fired).toBe(false);
  });

  it('one hand is never a clap', () => {
    const d = createClapDetector();
    expect(d.update({ t: 0, hands: [hand('open')] })).toBe(false);
  });
});

describe('burst', () => {
  it('fist then open is a burst', () => {
    const d = createBurstDetector();
    let burst = false;
    for (let t = 0; t <= 300; t += 33) burst = d.update({ t, hands: [hand('fist')] }).burst || burst;
    expect(burst).toBe(false);
    const r = d.update({ t: 400, hands: [hand('open')] });
    expect(r.burst).toBe(true);
    expect(r.hand).toBeDefined();
  });

  it('open without prior fist is not burst', () => {
    const d = createBurstDetector();
    let burst = false;
    for (let t = 0; t <= 600; t += 33) burst = d.update({ t, hands: [hand('open')] }).burst || burst;
    expect(burst).toBe(false);
  });

  it('a short fist flicker is not a burst', () => {
    const d = createBurstDetector();
    d.update({ t: 0, hands: [hand('fist')] });
    d.update({ t: 100, hands: [hand('fist')] });
    expect(d.update({ t: 133, hands: [hand('open')] }).burst).toBe(false);
  });

  it('opening too late is not a burst', () => {
    const d = createBurstDetector();
    for (let t = 0; t <= 400; t += 33) d.update({ t, hands: [hand('fist')] });
    for (let t = 433; t <= 800; t += 33) d.update({ t, hands: [] });
    expect(d.update({ t: 900, hands: [hand('open')] }).burst).toBe(false);
  });
});

describe('waveVelocity', () => {
  it('measures palm speed in screen units per second', () => {
    const a = hand('open', 0.4);
    const b = hand('open', 0.5);
    const v = waveVelocity(a, b, 100);
    expect(v.x).toBeCloseTo(1, 1);
    expect(Math.abs(v.y)).toBeLessThan(0.01);
  });

  it('is zero with no previous hand', () => {
    expect(waveVelocity(undefined, hand('open'), 33)).toEqual({ x: 0, y: 0 });
  });
});
