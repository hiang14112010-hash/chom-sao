import { describe, expect, it } from 'vitest';
import { glyphPoints } from '../src/render/glyphs';

describe('glyphPoints', () => {
  for (const mode of ['membrane', 'solar', 'galaxy'] as const) {
    it(`${mode}: returns n points within unit box`, () => {
      const p = glyphPoints(mode, 500);
      expect(p.length).toBe(1000);
      for (const v of p) {
        expect(Number.isFinite(v)).toBe(true);
        expect(Math.abs(v)).toBeLessThanOrEqual(1);
      }
    });

    it(`${mode}: deterministic`, () => {
      expect(Array.from(glyphPoints(mode, 200))).toEqual(Array.from(glyphPoints(mode, 200)));
    });
  }

  it('glyphs differ between modes', () => {
    const a = Array.from(glyphPoints('membrane', 100));
    const b = Array.from(glyphPoints('galaxy', 100));
    expect(a).not.toEqual(b);
  });

  it('galaxy glyph has two arms', () => {
    const p = glyphPoints('galaxy', 4000);
    const angles: number[] = [];
    for (let i = 0; i < p.length; i += 2) {
      const r = Math.hypot(p[i], p[i + 1]);
      if (r > 0.5 && r < 0.56) angles.push(Math.atan2(p[i + 1], p[i]));
    }
    expect(angles.length).toBeGreaterThan(20);
    // fold by π: both arms land on the same angle, so the folded spread is small
    const folded = angles.map((a) => ((a % Math.PI) + Math.PI) % Math.PI);
    const ref = folded[0];
    const spread = folded.map((a) => {
      const d = Math.abs(a - ref);
      return Math.min(d, Math.PI - d);
    });
    expect(Math.max(...spread)).toBeLessThan(0.6);
  });
});
