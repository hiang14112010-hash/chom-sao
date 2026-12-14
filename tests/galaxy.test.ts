import { describe, expect, it } from 'vitest';
import { galaxyTargets, palmTilt } from '../src/modes/galaxy/shape';
import { hand } from './helpers';

describe('galaxyTargets', () => {
  it('n points around center', () => {
    const p = galaxyTargets(3000, { x: 200, y: 400 }, 100, 0, 0);
    expect(p.length).toBe(6000);
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < p.length; i += 2) {
      cx += p[i];
      cy += p[i + 1];
    }
    expect(cx / 3000).toBeCloseTo(200, -1);
    expect(cy / 3000).toBeCloseTo(400, -1);
  });

  it('points within radius*1.05', () => {
    const p = galaxyTargets(3000, { x: 0, y: 0 }, 100, 0, 0);
    for (let i = 0; i < p.length; i += 2) expect(Math.hypot(p[i], p[i + 1])).toBeLessThanOrEqual(105);
  });

  it('rotates with t, keeping radii', () => {
    const a = galaxyTargets(500, { x: 0, y: 0 }, 100, 0, 0);
    const b = galaxyTargets(500, { x: 0, y: 0 }, 100, 0, 1000);
    expect(Array.from(a)).not.toEqual(Array.from(b));
    for (let i = 0; i < a.length; i += 2)
      expect(Math.hypot(b[i], b[i + 1])).toBeCloseTo(Math.hypot(a[i], a[i + 1]), 3);
  });

  it('tilt squashes the disk vertically', () => {
    const p = galaxyTargets(3000, { x: 0, y: 0 }, 100, Math.PI / 3, 0);
    let maxY = 0;
    for (let i = 1; i < p.length; i += 2) maxY = Math.max(maxY, Math.abs(p[i]));
    expect(maxY).toBeLessThan(55);
  });
});

describe('palmTilt', () => {
  it('a palm facing the camera is barely tilted', () => {
    const t = palmTilt(hand('open'));
    expect(t.squash).toBeGreaterThan(0.75);
    expect(t.squash).toBeLessThanOrEqual(1);
    expect(Number.isFinite(t.roll)).toBe(true);
  });
});
