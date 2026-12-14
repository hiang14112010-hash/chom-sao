import { describe, expect, it } from 'vitest';
import { palmTilt } from '../src/modes/galaxy/shape';
import { hand } from './helpers';

describe('palmTilt', () => {
  it('a palm facing the camera is barely tilted', () => {
    const t = palmTilt(hand('open'));
    expect(t.squash).toBeGreaterThan(0.75);
    expect(t.squash).toBeLessThanOrEqual(1);
    expect(Number.isFinite(t.roll)).toBe(true);
  });
});
