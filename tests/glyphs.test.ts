import { describe, expect, it } from 'vitest';
import { glyphPoints } from '../src/render/glyphs';

describe('glyphPoints', () => {
  for (const mode of ['membrane', 'solar', 'bunny'] as const) {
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
    const b = Array.from(glyphPoints('bunny', 100));
    expect(a).not.toEqual(b);
  });

  it('bunny glyph has two ears', () => {
    const p = glyphPoints('bunny', 4000);
    let left = 0;
    let right = 0;
    for (let i = 0; i < p.length; i += 2) {
      if (p[i + 1] < -0.55) (p[i] < 0 ? left++ : right++);
    }
    expect(left).toBeGreaterThan(40);
    expect(right).toBeGreaterThan(40);
  });
});
