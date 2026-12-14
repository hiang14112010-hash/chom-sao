import { describe, expect, it } from 'vitest';
import { mapGestureResult, maskToScreen, videoToScreen } from '../src/input/trackerMap';

const lm21 = (x: number, y: number) => Array.from({ length: 21 }, (_, i) => ({ x: x + i * 0.001, y, z: -i * 0.01 }));
const noCrop = { scale: { x: 1, y: 1 }, offset: { x: 0, y: 0 } };

describe('mapGestureResult', () => {
  it('mirrors x and keeps 21 landmarks', () => {
    const hands = mapGestureResult(
      {
        landmarks: [lm21(0.2, 0.3)],
        handedness: [[{ categoryName: 'Left', score: 0.9 }]],
        gestures: [[{ categoryName: 'Victory', score: 0.8 }]],
      } as any,
      true,
      noCrop,
    );
    expect(hands).toHaveLength(1);
    expect(hands[0].lm).toHaveLength(21);
    expect(hands[0].lm[0].x).toBeCloseTo(0.8, 5);
    expect(hands[0].lm[0].y).toBeCloseTo(0.3, 5);
    expect(hands[0].label).toBe('Victory');
    expect(hands[0].side).toBe('Left');
    expect(hands[0].depth[20]).toBeCloseTo(-0.2, 5);
  });

  it('uses None when gestures empty', () => {
    const hands = mapGestureResult(
      { landmarks: [lm21(0.5, 0.5)], handedness: [[{ categoryName: 'Right', score: 1 }]], gestures: [[]] } as any,
      true,
      noCrop,
    );
    expect(hands[0].label).toBe('None');
  });

  it('drops low-confidence gesture labels', () => {
    const hands = mapGestureResult(
      {
        landmarks: [lm21(0.5, 0.5)],
        handedness: [[{ categoryName: 'Right', score: 1 }]],
        gestures: [[{ categoryName: 'Victory', score: 0.3 }]],
      } as any,
      true,
      noCrop,
    );
    expect(hands[0].label).toBe('None');
  });
});

describe('videoToScreen', () => {
  it('undoes cover crop: landscape video on portrait screen', () => {
    // screen aspect 0.462, video 16:9 → only the middle 0.26 of the video width is visible
    const k = (390 / 844) / (16 / 9);
    const cover = { scale: { x: k, y: 1 }, offset: { x: (1 - k) / 2, y: 0 } };
    const center = videoToScreen({ x: 0.5, y: 0.5 }, false, cover);
    expect(center.x).toBeCloseTo(0.5, 5);
    const edge = videoToScreen({ x: (1 - k) / 2, y: 0.25 }, false, cover);
    expect(edge.x).toBeCloseTo(0, 5);
    expect(edge.y).toBeCloseTo(0.25, 5);
    const mirrored = videoToScreen({ x: (1 - k) / 2, y: 0.25 }, true, cover);
    expect(mirrored.x).toBeCloseTo(1, 5);
  });
});

describe('maskToScreen', () => {
  it('resamples a mirrored mask into screen cells', () => {
    // 2x1 mask: left half person, right half background (video space)
    const m = maskToScreen(new Float32Array([1, 0]), 2, 1, 4, 2, true, noCrop);
    expect(m.width).toBe(4);
    expect(m.height).toBe(2);
    // mirrored: screen left shows video right (background)
    expect(Array.from(m.data)).toEqual([0, 0, 1, 1, 0, 0, 1, 1]);
  });
});
