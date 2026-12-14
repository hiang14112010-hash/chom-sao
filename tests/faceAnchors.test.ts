import { describe, expect, it } from 'vitest';
import { createFacePresence, faceAnchors, FACE_IDX } from '../src/face/anchors';
import type { FaceFrame } from '../src/types';

/** A face with eyes at ±dx around (cx, cy), rotated by `roll` (radians, in isotropic screen space). */
function face(cx: number, cy: number, dx: number, roll = 0, aspect = 390 / 844): FaceFrame {
  const lm = Array.from({ length: 478 }, () => ({ x: cx, y: cy }));
  const put = (i: number, ox: number, oy: number) => {
    const rx = ox * Math.cos(roll) - oy * Math.sin(roll);
    const ry = ox * Math.sin(roll) + oy * Math.cos(roll);
    lm[i] = { x: cx + rx / aspect, y: cy + ry };
  };
  put(FACE_IDX.eyeA, -dx, 0);
  put(FACE_IDX.eyeB, dx, 0);
  put(FACE_IDX.forehead, 0, -dx * 1.6);
  put(FACE_IDX.chin, 0, dx * 2.6);
  put(FACE_IDX.cheekA, -dx * 1.2, dx * 0.9);
  put(FACE_IDX.cheekB, dx * 1.2, dx * 0.9);
  put(FACE_IDX.nose, 0, dx * 0.6);
  return { lm };
}

describe('faceAnchors', () => {
  it('roll follows the eye line', () => {
    expect(faceAnchors(face(0.5, 0.4, 0.03, 0)).roll).toBeCloseTo(0, 3);
    expect(faceAnchors(face(0.5, 0.4, 0.03, 0.3)).roll).toBeCloseTo(0.3, 2);
    expect(faceAnchors(face(0.5, 0.4, 0.03, -0.4)).roll).toBeCloseTo(-0.4, 2);
  });

  it('scale grows when the eyes are farther apart', () => {
    const near = faceAnchors(face(0.5, 0.4, 0.05)).scale;
    const far = faceAnchors(face(0.5, 0.4, 0.025)).scale;
    expect(near).toBeGreaterThan(far * 1.8);
  });

  it('left eye is the one on the left of the screen whatever the landmark order', () => {
    const a = faceAnchors(face(0.5, 0.4, 0.03, Math.PI)); // upside down swaps the landmarks
    expect(a.leftEye.x).toBeLessThan(a.rightEye.x);
  });

  it('crown sits above the forehead', () => {
    const a = faceAnchors(face(0.5, 0.4, 0.03));
    expect(a.crown.y).toBeLessThan(a.forehead.y);
  });
});

describe('facePresence', () => {
  it('icons fade out within 300ms when the face is lost', () => {
    const p = createFacePresence();
    for (let i = 0; i < 20; i++) p.update(true, 33);
    expect(p.value()).toBeCloseTo(1, 5);
    let t = 0;
    while (t < 300) {
      p.update(false, 33);
      t += 33;
    }
    expect(p.value()).toBe(0);
  });

  it('fades in, not pops in', () => {
    const p = createFacePresence();
    p.update(true, 33);
    expect(p.value()).toBeGreaterThan(0);
    expect(p.value()).toBeLessThan(1);
  });
});

import { createFaceTrack } from '../src/face/anchors';

describe('faceTrack', () => {
  it('keeps the last anchors while fading out after the face is lost (I1)', () => {
    const tr = createFaceTrack();
    for (let i = 0; i < 10; i++) tr.update(face(0.5, 0.4, 0.03), 33);
    tr.update(null, 33);
    expect(tr.anchors()).not.toBeNull();
    expect(tr.presence()).toBeGreaterThan(0);
    expect(tr.presence()).toBeLessThan(1);
    for (let i = 0; i < 10; i++) tr.update(null, 33);
    expect(tr.presence()).toBe(0);
  });

  it('smooths a sudden jump instead of snapping (I6)', () => {
    const tr = createFaceTrack();
    for (let i = 0; i < 10; i++) tr.update(face(0.5, 0.4, 0.03), 33);
    tr.update(face(0.6, 0.4, 0.03), 16);
    const x = tr.anchors()!.center.x;
    expect(x).toBeGreaterThan(0.5);
    expect(x).toBeLessThan(0.6);
  });
});
