import type { GestureLabel, Hand, Vec2 } from '../types';

/** Finger extension 0 (curled into palm) .. 1 (straight): thumb, index, middle, ring, pinky. */
export type Extension = [number, number, number, number, number];

export const POSES: Record<string, { ext: Extension; label: GestureLabel; thumbDown?: boolean }> = {
  open: { ext: [1, 1, 1, 1, 1], label: 'Open_Palm' },
  fist: { ext: [0.15, 0, 0, 0, 0], label: 'Closed_Fist' },
  victory: { ext: [0.1, 1, 1, 0, 0], label: 'Victory' },
  pointing: { ext: [0.1, 1, 0, 0, 0], label: 'Pointing_Up' },
  ily: { ext: [1, 1, 0, 0, 1], label: 'ILoveYou' },
  thumbDown: { ext: [1, 0, 0, 0, 0], label: 'Thumb_Down', thumbDown: true },
  /** thumb tip pressed on the index tip, other fingers relaxed open */
  pinch: { ext: [1, 0.85, 0.7, 0.65, 0.6], label: 'None' },
  thumbUp: { ext: [1, 0, 0, 0, 0], label: 'Thumb_Up' },
  /** 👌 thumb tip on the index tip, middle/ring/pinky straight */
  ok: { ext: [1, 0.85, 1, 1, 1], label: 'None' },
  /** 🤙 thumb and pinky out */
  shaka: { ext: [1, 0, 0, 0, 1], label: 'None' },
};

// Hand-local canonical geometry for a right hand seen palm-on, wrist at origin, fingers up (−y).
// Units: hand size (wrist→middle MCP) = 1.
const MCP: Vec2[] = [
  { x: -0.38, y: -0.32 }, // thumb CMC-ish base
  { x: -0.3, y: -0.95 },
  { x: 0, y: -1 },
  { x: 0.26, y: -0.95 },
  { x: 0.48, y: -0.82 },
];
const DIR = [-0.9, -0.12, 0, 0.1, 0.25]; // finger direction angle offset from straight up (rad)
const SEG = [
  [0.38, 0.32, 0.28],
  [0.42, 0.26, 0.22],
  [0.46, 0.29, 0.24],
  [0.43, 0.27, 0.22],
  [0.34, 0.21, 0.19],
];

/** Build 21 MediaPipe-order landmarks for a synthetic hand. */
export function poseHand(
  center: Vec2,
  size: number,
  pose: keyof typeof POSES,
  side: 'Left' | 'Right' = 'Right',
  rot = 0,
  aspect = 390 / 844,
): Hand {
  const p = POSES[pose];
  const mirror = side === 'Left' ? -1 : 1;
  const local: Vec2[] = [{ x: 0, y: 0 }];
  for (let f = 0; f < 5; f++) {
    const e = p.ext[f];
    let a = DIR[f] - Math.PI / 2;
    if (f === 0 && p.thumbDown) a = Math.PI / 2 + 0.2; // thumb pointing down
    let pt = { ...MCP[f] };
    if (f === 0) {
      // thumb has CMC at index 1, then MCP, IP, TIP
      local.push({ ...pt });
    } else {
      local.push({ ...pt });
    }
    // curl: each joint bends by (1-e)*1.4 rad toward the palm (+y in local)
    const bend = (1 - e) * (f === 0 ? 1.0 : 1.5);
    for (let j = 0; j < 3; j++) {
      a += j === 0 ? bend * 0.6 : bend;
      pt = { x: pt.x + Math.cos(a) * SEG[f][j], y: pt.y + Math.sin(a) * SEG[f][j] };
      local.push(pt);
    }
  }
  // local has 1 + 5*4 = 21 points in MediaPipe order (wrist, thumb1..4, index5..8, ...)
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  // Place wrist below the palm center so `center` is roughly the palm center.
  const lm = local.map((q) => {
    const lx = q.x * mirror;
    const ly = q.y + 0.55;
    const rx = lx * c - ly * s;
    const ry = lx * s + ly * c;
    return { x: center.x + (rx * size) / aspect, y: center.y + ry * size };
  });
  if (pose === 'pinch' || pose === 'ok') lm[4] = { x: lm[8].x + 0.002, y: lm[8].y + 0.003 };
  return { side, lm, depth: lm.map(() => 0), label: p.label, score: 0.95 };
}
