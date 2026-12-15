import { describe, expect, it } from 'vitest';
import { makeConfetti, stepConfetti } from '../src/modes/bunny/confettiMath';
import { splitCaption } from '../src/modes/bunny/confettiMath';

describe('stepConfetti', () => {
  it('falls 30–70 px/s and sways at most ±20 px', () => {
    const ps = makeConfetti(70, 390, 844);
    const x0 = ps.map((p) => p.x0);
    const y0 = ps.map((p) => p.y);
    stepConfetti(ps, 1000, 390, 844, 1);
    ps.forEach((p, i) => {
      const dy = p.y - y0[i];
      if (p.y > y0[i]) {
        expect(dy).toBeGreaterThanOrEqual(30 - 1e-6);
        expect(dy).toBeLessThanOrEqual(70 + 1e-6);
      }
      expect(Math.abs(p.x - p.x0)).toBeLessThanOrEqual(20 + 1e-6);
      void x0;
    });
  });
  it('wraps to the top after passing the bottom', () => {
    const ps = makeConfetti(5, 390, 844);
    ps.forEach((p) => (p.y = 900));
    stepConfetti(ps, 16, 390, 844, 1);
    ps.forEach((p) => expect(p.y).toBeLessThan(0));
  });
});

describe('splitCaption', () => {
  it('uppercases and splits long captions into two balanced lines', () => {
    expect(splitCaption('Celebrating 1 billion listeners')).toEqual(['CELEBRATING 1', 'BILLION LISTENERS']);
    expect(splitCaption('Hello')).toEqual(['HELLO']);
    expect(splitCaption('   ')).toEqual([]);
  });
});
