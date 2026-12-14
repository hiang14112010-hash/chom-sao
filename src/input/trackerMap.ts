import type { GestureLabel, Hand, PersonMask, Vec2 } from '../types';

/** How the camera image is cropped to fill the screen (same numbers the Stage uses). */
export type Cover = { scale: Vec2; offset: Vec2 };

const LABELS = new Set<GestureLabel>([
  'Closed_Fist',
  'Open_Palm',
  'Pointing_Up',
  'Thumb_Down',
  'Thumb_Up',
  'Victory',
  'ILoveYou',
]);
const MIN_GESTURE_SCORE = 0.5;

/** Video-normalized point (0..1, y down, unmirrored) → screen-normalized point. */
export function videoToScreen(p: Vec2, mirror: boolean, c: Cover): Vec2 {
  const px = (p.x - c.offset.x) / c.scale.x;
  const sy = 1 - (1 - p.y - c.offset.y) / c.scale.y;
  return { x: mirror ? 1 - px : px, y: sy };
}

/** Screen-normalized point → video-normalized point. */
export function screenToVideo(s: Vec2, mirror: boolean, c: Cover): Vec2 {
  const px = mirror ? 1 - s.x : s.x;
  return { x: px * c.scale.x + c.offset.x, y: 1 - ((1 - s.y) * c.scale.y + c.offset.y) };
}

type Category = { categoryName: string; score: number };
type GestureLike = {
  landmarks: { x: number; y: number; z: number }[][];
  handedness: Category[][];
  gestures: Category[][];
};

export function mapGestureResult(r: GestureLike, mirror: boolean, c: Cover): Hand[] {
  return r.landmarks.map((pts, i) => {
    const g = r.gestures[i]?.[0];
    const label: GestureLabel =
      g && g.score >= MIN_GESTURE_SCORE && LABELS.has(g.categoryName as GestureLabel)
        ? (g.categoryName as GestureLabel)
        : 'None';
    const side = r.handedness[i]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right';
    return {
      side,
      lm: pts.map((p) => videoToScreen(p, mirror, c)),
      depth: pts.map((p) => p.z),
      label,
      score: g?.score ?? 0,
    };
  });
}

/** Nearest-neighbour resample of a video-space confidence mask into a screen-space grid. */
export function maskToScreen(
  src: Float32Array,
  sw: number,
  sh: number,
  w: number,
  h: number,
  mirror: boolean,
  c: Cover,
): PersonMask {
  const data = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const v = screenToVideo({ x: (i + 0.5) / w, y: (j + 0.5) / h }, mirror, c);
      const x = Math.min(sw - 1, Math.max(0, Math.floor(v.x * sw)));
      const y = Math.min(sh - 1, Math.max(0, Math.floor(v.y * sh)));
      data[j * w + i] = src[y * sw + x];
    }
  }
  return { width: w, height: h, data };
}
