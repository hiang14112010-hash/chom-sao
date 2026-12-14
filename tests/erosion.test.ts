import { describe, expect, it } from 'vitest';
import { createErosion } from '../src/modes/dissolve/erosion';

const W = 128;
const H = 228;
const at = (e: ReturnType<typeof createErosion>, x: number, y: number) =>
  e.data()[Math.floor(y * H) * W + Math.floor(x * W)];

describe('erosion', () => {
  it('wave erodes along path', () => {
    const e = createErosion(W, H);
    e.wave({ x: 0.5, y: 0.5 }, { x: 1.5, y: 0 }, 0.09);
    e.step(33);
    expect(at(e, 0.5, 0.5)).toBeGreaterThan(0.2);
    expect(at(e, 0.1, 0.1)).toBe(0);
  });

  it('slow wave erodes nothing', () => {
    const e = createErosion(W, H);
    e.wave({ x: 0.5, y: 0.5 }, { x: 0.3, y: 0 }, 0.09);
    e.step(33);
    expect(Math.max(...e.data())).toBe(0);
  });

  it('burst starts at the shoulders and reaches the head by 1500ms', () => {
    const e = createErosion(W, H);
    e.burstFromShoulders();
    for (let t = 0; t < 300; t += 33) e.step(33);
    expect(at(e, 0.5, 0.8)).toBeGreaterThan(0.5); // body
    expect(at(e, 0.5, 0.3)).toBeLessThan(0.1); // head not yet
    for (let t = 300; t <= 1530; t += 33) e.step(33);
    expect(at(e, 0.5, 0.3)).toBeGreaterThan(0.9);
    expect(at(e, 0.5, 0.05)).toBeGreaterThan(0.9);
  });

  it('reassemble returns to zero by 1200ms', () => {
    const e = createErosion(W, H);
    e.burstFromShoulders();
    for (let t = 0; t <= 1600; t += 33) e.step(33);
    e.reassemble();
    for (let t = 0; t <= 1210; t += 33) e.step(33);
    expect(Math.max(...e.data())).toBe(0);
  });

  it('reassemble cancels a running burst', () => {
    const e = createErosion(W, H);
    e.burstFromShoulders();
    for (let t = 0; t < 400; t += 33) e.step(33);
    e.reassemble();
    for (let t = 0; t <= 1300; t += 33) e.step(33);
    expect(Math.max(...e.data())).toBe(0);
  });

  it('erosion values clamped 0..1', () => {
    const e = createErosion(W, H);
    for (let i = 0; i < 50; i++) {
      e.wave({ x: 0.5, y: 0.5 }, { x: 5, y: 5 }, 0.2);
      e.step(33);
    }
    const d = e.data();
    expect(Math.max(...d)).toBeLessThanOrEqual(1);
    expect(Math.min(...d)).toBeGreaterThanOrEqual(0);
  });
});
