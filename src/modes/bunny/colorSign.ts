import { dist, handSize } from '../../handMath';
import type { Frame, Hand } from '../../types';

/** Member colours in order: green, white, pink, blue, yellow. */
export const MEMBER_COLORS = ['#6dff86', '#ffffff', '#ff8fd0', '#7fe3ff', '#fff07a'] as const;

const NOT_COLOR = new Set(['Pointing_Up', 'Victory', 'Thumb_Down', 'Closed_Fist']);
// [tip, pip] per finger; the thumb uses its MCP as the reference joint
const JOINTS: [number, number][] = [
  [4, 2],
  [8, 6],
  [12, 10],
  [16, 14],
  [20, 18],
];

/** How far a fingertip reaches past its middle joint, from the wrist, in hand sizes (≈0.5 straight, <0 curled). */
function reach(h: Hand, f: number): number {
  const [tip, pip] = JOINTS[f];
  return (dist(h.lm[tip], h.lm[0]) - dist(h.lm[pip], h.lm[0])) / handSize(h);
}

/** Which member colour a hand sign asks for (0..4), or null for any other pose. */
export function signColor(h: Hand): number | null {
  if (NOT_COLOR.has(h.label)) return null;
  const s = handSize(h);
  const r = [0, 1, 2, 3, 4].map((f) => reach(h, f));
  const ext = r.map((v) => v > 0.15);
  // 👌 before labels (the recognizer may call it an open palm); the other three fingers must be
  // really straight, unlike a relaxed pinch
  if (dist(h.lm[4], h.lm[8]) < 0.35 * s && r[2] + r[3] + r[4] > 1.2 && ext[2] && ext[3] && ext[4]) return 3;
  // 🤙 before labels: the recognizer may call it a thumbs-up
  if (ext[0] && ext[4] && !ext[1] && !ext[2] && !ext[3]) return 4;
  if (h.label === 'Open_Palm') return 0;
  if (h.label === 'Thumb_Up') return 1;
  if (h.label === 'ILoveYou') return 2;
  return null;
}

const CONTINUOUS_MS = 70;

/** Holds a colour; a colour sign shown for `holdMs` switches to it. Fist = gather into a ball. */
export function createColorPicker(holdMs = 300) {
  let color = 2;
  let cand: number | null = null;
  let held = 0;
  let last: number | null = null;
  return {
    update(f: Frame): { color: number; changed: boolean; ball: boolean } {
      const ball = f.hands.some((h) => h.label === 'Closed_Fist');
      let want: number | null = null;
      for (const h of f.hands) {
        want = signColor(h);
        if (want !== null) break;
      }
      let changed = false;
      if (want === null || want !== cand) {
        cand = want;
        held = 0;
      } else if (last !== null && f.t - last <= CONTINUOUS_MS) {
        held += f.t - last;
      }
      last = f.t;
      if (cand !== null && cand !== color && held >= holdMs) {
        color = cand;
        changed = true;
      }
      return { color, changed, ball };
    },
  };
}
