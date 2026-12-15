import { describe, expect, it } from 'vitest';
import { LEVELS, createQuality } from '../src/perf/quality';

function feed(q: ReturnType<typeof createQuality>, ms: number, frameMs: number, t0 = 0) {
  let t = t0;
  while (t < t0 + ms) {
    t += frameMs;
    q.sample(frameMs, t);
  }
  return t;
}

describe('quality', () => {
  it('starts at the best level', () => {
    const q = createQuality();
    expect(q.level()).toBe(0);
    expect(q.config().particles).toBe(40000);
  });

  it('degrades after sustained 20ms frames', () => {
    const q = createQuality();
    feed(q, 2500, 20);
    expect(q.level()).toBe(1);
  });

  it('does not degrade on one spike', () => {
    const q = createQuality();
    let t = feed(q, 1000, 16);
    q.sample(120, (t += 120));
    feed(q, 1500, 16, t);
    expect(q.level()).toBe(0);
  });

  it('rate-limited to one change per 2s', () => {
    const q = createQuality();
    feed(q, 3000, 25);
    expect(q.level()).toBe(1);
    feed(q, 1000, 25, 3000);
    expect(q.level()).toBe(1);
  });

  it('recovers after 8s fast', () => {
    const q = createQuality();
    const t = feed(q, 2500, 22);
    expect(q.level()).toBe(1);
    feed(q, 8500, 12, t);
    expect(q.level()).toBe(0);
  });

  it('never goes past the last level', () => {
    const q = createQuality();
    feed(q, 60000, 40);
    expect(q.level()).toBe(4);
    expect(q.config().trails).toBe(false);
  });
});

describe('quality v2', () => {
  it('lowest level trims belt and bunny grid', () => {
    const q = createQuality();
    expect(q.config().beltRocks).toBe(700);
    expect(q.config().bunnyGrid).toBe(72);
    feed(q, 60000, 40);
    expect(q.config().beltRocks).toBe(250);
    expect(q.config().bunnyGrid).toBe(48);
  });
});

describe('bunny grid ladder', () => {
  it('steps 72 → 64 → 48', () => {
    expect(LEVELS.map((l) => l.bunnyGrid)).toEqual([72, 72, 64, 64, 48]);
  });
});
