import { describe, expect, it } from 'vitest';
import { poseHand } from '../src/input/handPose';
import { createColorPicker, MEMBER_COLORS, signColor } from '../src/modes/bunny/colorSign';
import type { Frame, Hand } from '../src/types';

const H = (pose: any, x = 0.4) => poseHand({ x, y: 0.6 }, 0.11, pose, 'Right', -0.05);
const frames = (from: number, to: number, hands: () => Hand[]) => {
  const out: Frame[] = [];
  for (let t = from; t <= to; t += 33) out.push({ t, hands: hands() });
  return out;
};

describe('signColor', () => {
  it('maps the five colour signs', () => {
    expect(signColor(H('open'))).toBe(0);
    expect(signColor(H('thumbUp'))).toBe(1);
    expect(signColor(H('ily'))).toBe(2);
    expect(signColor(H('ok'))).toBe(3);
    expect(signColor(H('shaka'))).toBe(4);
  });
  it('ignores mode signs, record, fist and pinch', () => {
    for (const p of ['pointing', 'victory', 'thumbDown', 'fist', 'pinch']) expect(signColor(H(p))).toBeNull();
  });
  it('has five member colours in spec order', () => {
    expect(MEMBER_COLORS).toEqual(['#6dff86', '#ffffff', '#ff8fd0', '#7fe3ff', '#fff07a']);
  });
});

describe('createColorPicker', () => {
  it('starts pink and needs ~300 ms of a sign', () => {
    const p = createColorPicker();
    let r = p.update({ t: 0, hands: [] });
    expect(r.color).toBe(2);
    for (const f of frames(0, 250, () => [H('ok')])) r = p.update(f);
    expect(r.color).toBe(2);
    let changes = 0;
    for (const f of frames(283, 600, () => [H('ok')])) {
      r = p.update(f);
      if (r.changed) changes++;
    }
    expect(r.color).toBe(3);
    expect(changes).toBe(1);
  });
  it('fist makes a ball and keeps the colour', () => {
    const p = createColorPicker();
    let r = p.update({ t: 0, hands: [H('fist')] });
    expect(r.ball).toBe(true);
    expect(r.color).toBe(2);
  });
  it('first hand wins when two hands show different signs', () => {
    const p = createColorPicker();
    const seen = new Set<number>();
    for (const f of frames(0, 400, () => [H('open', 0.3), H('shaka', 0.7)])) seen.add(p.update(f).color);
    expect(seen.has(4)).toBe(false);
    expect(p.update({ t: 433, hands: [H('open', 0.3), H('shaka', 0.7)] }).color).toBe(0);
  });
});
