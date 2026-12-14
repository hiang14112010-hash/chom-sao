import type { FaceFrame, Vec2 } from '../types';
import { getAspect } from '../handMath';

/** MediaPipe face-mesh landmark indices used for anchoring. */
export const FACE_IDX = { eyeA: 33, eyeB: 263, cheekA: 50, cheekB: 280, forehead: 10, chin: 152, nose: 1 } as const;

export interface FaceAnchors {
  center: Vec2;
  /** head roll (radians, isotropic screen space; 0 = upright) */
  roll: number;
  /** distance between the eyes in screen heights */
  scale: number;
  leftEye: Vec2;
  rightEye: Vec2;
  leftCheek: Vec2;
  rightCheek: Vec2;
  forehead: Vec2;
  crown: Vec2;
  /** unit "up" direction of the head, in normalized screen units per screen height */
  up: Vec2;
}

/** Head pose from face landmarks: eye line gives roll and scale, the rest gives anchor points. */
export function faceAnchors(f: FaceFrame): FaceAnchors {
  const a = getAspect();
  const A = f.lm[FACE_IDX.eyeA];
  const B = f.lm[FACE_IDX.eyeB];
  const [leftEye, rightEye] = A.x <= B.x ? [A, B] : [B, A];
  const ca = f.lm[FACE_IDX.cheekA];
  const cb = f.lm[FACE_IDX.cheekB];
  const [leftCheek, rightCheek] = ca.x <= cb.x ? [ca, cb] : [cb, ca];
  const dx = (rightEye.x - leftEye.x) * a;
  const dy = rightEye.y - leftEye.y;
  const roll = Math.atan2(dy, dx);
  const scale = Math.hypot(dx, dy);
  const up = { x: Math.sin(roll) / a, y: -Math.cos(roll) };
  const forehead = f.lm[FACE_IDX.forehead];
  const crown = { x: forehead.x + up.x * scale * 0.9, y: forehead.y + up.y * scale * 0.9 };
  const center = { x: (leftEye.x + rightEye.x) / 2, y: (leftEye.y + rightEye.y) / 2 };
  return { center, roll, scale, leftEye, rightEye, leftCheek, rightCheek, forehead, crown, up };
}

/** Smooth 0..1 visibility for face icons: in over ~150 ms, out within 250 ms. */
export function createFacePresence() {
  let v = 0;
  return {
    update(hasFace: boolean, dtMs: number) {
      v = hasFace ? Math.min(1, v + dtMs / 150) : Math.max(0, v - dtMs / 250);
    },
    value: () => v,
  };
}
