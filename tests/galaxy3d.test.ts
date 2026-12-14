import { describe, expect, it } from 'vitest';
import { armAngle, galaxyPoints, KIND } from '../src/modes/galaxy/galaxyPoints';

const g = galaxyPoints(20000, 3);
const N = g.size.length;
const rad = (i: number) => Math.hypot(g.pos[i * 3], g.pos[i * 3 + 2]);
const warmth = (i: number) => g.col[i * 3] - g.col[i * 3 + 2];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

describe('galaxyPoints', () => {
  it('returns n points of every attribute', () => {
    expect(N).toBe(20000);
    expect(g.pos.length).toBe(60000);
    expect(g.col.length).toBe(60000);
    expect(g.kind.length).toBe(20000);
  });

  it('all points within radius 1.1 and a thin disk', () => {
    for (let i = 0; i < N; i++) {
      expect(rad(i)).toBeLessThanOrEqual(1.1);
      expect(Math.abs(g.pos[i * 3 + 1])).toBeLessThan(0.2);
    }
  });

  it('bulge is warmer than the arms', () => {
    let wb = 0, nb = 0, wa = 0, na = 0;
    for (let i = 0; i < N; i++) {
      if (g.kind[i] !== KIND.star) continue;
      const r = rad(i);
      if (r < 0.12) { wb += warmth(i); nb++; }
      else if (r > 0.45 && r < 0.85) { wa += warmth(i); na++; }
    }
    expect(nb).toBeGreaterThan(100);
    expect(wb / nb).toBeGreaterThan(wa / na + 0.15);
  });

  it('dust sits on the inner (trailing) edge of the arms', () => {
    let sum = 0, n = 0;
    for (let i = 0; i < N; i++) {
      if (g.kind[i] !== KIND.dust) continue;
      const r = rad(i);
      const a = Math.atan2(g.pos[i * 3 + 2], g.pos[i * 3]);
      const d0 = wrap(a - armAngle(r, 0));
      const d1 = wrap(a - armAngle(r, 1));
      sum += Math.abs(d0) < Math.abs(d1) ? d0 : d1;
      n++;
    }
    expect(n).toBeGreaterThan(500);
    const mean = sum / n;
    expect(mean).toBeLessThan(-0.05);
    expect(mean).toBeGreaterThan(-0.4);
  });

  it('nebula knots are between 1% and 2% of points', () => {
    let k = 0;
    for (let i = 0; i < N; i++) if (g.kind[i] === KIND.nebula) k++;
    expect(k / N).toBeGreaterThan(0.01);
    expect(k / N).toBeLessThan(0.02);
  });

  it('is deterministic', () => {
    expect(Array.from(galaxyPoints(500, 3).pos)).toEqual(Array.from(galaxyPoints(500, 3).pos));
  });
});
