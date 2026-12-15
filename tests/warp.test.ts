import { describe, expect, it } from 'vitest';
import { transitionCurves, SPACE_DIM } from '../src/render/warp';

describe('transitionCurves', () => {
  it('warp peaks mid-transition and is 0 at the ends', () => {
    for (const [a, b] of [['membrane', 'solar'], ['solar', 'bunny'], ['bunny', 'membrane']] as const) {
      expect(transitionCurves(0, a, b).warp).toBeCloseTo(0, 5);
      expect(transitionCurves(1, a, b).warp).toBeCloseTo(0, 5);
      const mid = transitionCurves(0.5, a, b).warp;
      expect(mid).toBeGreaterThan(transitionCurves(0.2, a, b).warp);
      expect(mid).toBeGreaterThan(transitionCurves(0.8, a, b).warp);
    }
  });

  it('streaks fly outward into space and inward into the membrane', () => {
    expect(transitionCurves(0.5, 'membrane', 'solar').warpDir).toBe(1);
    expect(transitionCurves(0.5, 'bunny', 'membrane').warpDir).toBe(-1);
  });

  it('darkness rises into space modes and falls into the membrane', () => {
    expect(transitionCurves(0, 'membrane', 'solar').spaceDim).toBeCloseTo(0, 5);
    expect(transitionCurves(1, 'membrane', 'solar').spaceDim).toBeCloseTo(SPACE_DIM, 5);
    expect(transitionCurves(0, 'solar', 'membrane').spaceDim).toBeCloseTo(SPACE_DIM, 5);
    expect(transitionCurves(1, 'solar', 'membrane').spaceDim).toBeCloseTo(0, 5);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) expect(transitionCurves(t, 'solar', 'bunny').spaceDim).toBeCloseTo(SPACE_DIM, 5);
  });

  it('solar→bunny uses the generic crossfade (no shrink-to-a-point)', () => {
    expect(transitionCurves(0.5, 'solar', 'bunny').scaleTo).toBeGreaterThan(0.6);
    expect(transitionCurves(1, 'solar', 'bunny').scaleTo).toBeCloseTo(1, 5);
  });

  it('presence crossfades: from fades out, to fades in', () => {
    const a = transitionCurves(0.1, 'membrane', 'bunny');
    const b = transitionCurves(0.9, 'membrane', 'bunny');
    expect(a.presFrom).toBeGreaterThan(b.presFrom);
    expect(a.presTo).toBeLessThan(b.presTo);
    expect(transitionCurves(1, 'membrane', 'bunny').presTo).toBeCloseTo(1, 5);
    expect(transitionCurves(1, 'membrane', 'bunny').presFrom).toBeCloseTo(0, 5);
  });
});
