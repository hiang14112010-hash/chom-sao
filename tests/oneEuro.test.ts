import { describe, expect, it } from 'vitest';
import { OneEuro, createHandSmoother } from '../src/input/oneEuro';
import { hand } from './helpers';

const std = (a: number[]) => {
  const m = a.reduce((s, v) => s + v, 0) / a.length;
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length);
};

describe('OneEuro', () => {
  it('reduces jitter', () => {
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.01;
    const f = new OneEuro();
    const inp: number[] = [];
    const out: number[] = [];
    for (let i = 0; i < 200; i++) {
      const v = 0.5 + rnd();
      inp.push(v);
      out.push(f.filter(v, i * 33));
    }
    expect(std(out.slice(20))).toBeLessThan(std(inp.slice(20)) * 0.3);
  });

  it('follows a fast move without large lag', () => {
    const f = new OneEuro();
    let y = 0;
    for (let i = 0; i < 30; i++) y = f.filter(i < 10 ? 0 : 1, i * 33);
    expect(y).toBeGreaterThan(0.9);
  });

  it('hand smoother keeps 21 landmarks and label', () => {
    const s = createHandSmoother();
    const out = s.smooth([hand('victory')], 0);
    expect(out[0].lm).toHaveLength(21);
    expect(out[0].label).toBe('Victory');
  });
});
