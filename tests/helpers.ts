import { poseHand } from '../src/input/handPose';
import type { Frame, Hand } from '../src/types';

/** Frames every 33 ms from t0 to t1 (exclusive), with hands chosen per time. */
export function frames(t0: number, t1: number, hands: (t: number) => Hand[], step = 33): Frame[] {
  const out: Frame[] = [];
  for (let t = t0; t < t1; t += step) out.push({ t, hands: hands(t) });
  return out;
}

export const hand = (pose: Parameters<typeof poseHand>[2], x = 0.4, y = 0.6, side: 'Left' | 'Right' = 'Right', size = 0.1) =>
  poseHand({ x, y }, size, pose, side);
