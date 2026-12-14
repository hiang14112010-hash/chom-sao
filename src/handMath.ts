import type { Hand, Vec2 } from './types';

export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Palm center: mean of wrist and the four finger MCPs. */
export function palmCenter(h: Hand): Vec2 {
  const ids = [0, 5, 9, 13, 17];
  let x = 0;
  let y = 0;
  for (const i of ids) {
    x += h.lm[i].x;
    y += h.lm[i].y;
  }
  return { x: x / ids.length, y: y / ids.length };
}

/** Hand size: wrist → middle MCP distance (screen units). */
export function handSize(h: Hand): number {
  return Math.max(1e-4, dist(h.lm[0], h.lm[9]));
}
