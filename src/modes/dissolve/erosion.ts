import type { Vec2 } from '../../types';
import { getAspect } from '../../handMath';

export const WAVE_MIN_SPEED = 0.6; // screen units / s
export const BURST_MS = 1500;
export const REASSEMBLE_MS = 1200;
const SHOULDER_Y = 0.62;
const FRONT_END_Y = -0.05;
const RISE_PER_MS = 1 / 150;

/**
 * How much of the person has turned to dust, as a screen-space grid (row 0 = top),
 * 0 = intact … 1 = gone. Waves erode where the palm passes; a burst sweeps a front
 * from the shoulders up over the head; reassemble decays everything back to 0.
 */
export function createErosion(w = 128, h = 228) {
  const d = new Float32Array(w * h);
  const jitter = new Float32Array(w * h);
  for (let i = 0; i < jitter.length; i++) jitter[i] = (Math.sin(i * 12.9898) * 43758.5453) % 1;
  let burstT: number | null = null;
  let reassembling = false;

  return {
    width: w,
    height: h,
    wave(at: Vec2, vel: Vec2, r: number) {
      const speed = Math.hypot(vel.x, vel.y);
      if (speed < WAVE_MIN_SPEED || reassembling) return;
      const strength = Math.min(1, (speed - WAVE_MIN_SPEED) / 1.0);
      const a = getAspect();
      const x0 = Math.max(0, Math.floor((at.x - r / a) * w));
      const x1 = Math.min(w - 1, Math.ceil((at.x + r / a) * w));
      const y0 = Math.max(0, Math.floor((at.y - r) * h));
      const y1 = Math.min(h - 1, Math.ceil((at.y + r) * h));
      for (let j = y0; j <= y1; j++) {
        for (let i = x0; i <= x1; i++) {
          const dx = ((i + 0.5) / w - at.x) * a;
          const dy = (j + 0.5) / h - at.y;
          const dd = Math.hypot(dx, dy) / r;
          if (dd >= 1) continue;
          const k = j * w + i;
          d[k] = Math.min(1, d[k] + strength * (1 - dd * dd));
        }
      }
    },
    burstFromShoulders() {
      if (reassembling) return;
      burstT = 0;
    },
    reassemble() {
      burstT = null;
      reassembling = true;
    },
    step(dtMs: number) {
      if (reassembling) {
        const dec = dtMs / REASSEMBLE_MS;
        let any = false;
        for (let k = 0; k < d.length; k++) {
          if (d[k] > 0) {
            d[k] = Math.max(0, d[k] - dec);
            if (d[k] > 0) any = true;
          }
        }
        if (!any) reassembling = false;
        return;
      }
      if (burstT !== null) {
        burstT += dtMs;
        const k01 = Math.min(1, burstT / BURST_MS);
        const front = SHOULDER_Y + (FRONT_END_Y - SHOULDER_Y) * k01;
        for (let j = 0; j < h; j++) {
          const y = (j + 0.5) / h;
          for (let i = 0; i < w; i++) {
            const k = j * w + i;
            if (y >= front + (jitter[k] - 0.5) * 0.04) d[k] = Math.min(1, d[k] + dtMs * RISE_PER_MS);
          }
        }
        if (burstT > BURST_MS + 400) burstT = null;
      }
    },
    data: () => d,
    isReassembling: () => reassembling,
    amount(): number {
      let s = 0;
      for (let k = 0; k < d.length; k++) s += d[k];
      return s / d.length;
    },
  };
}

export type Erosion = ReturnType<typeof createErosion>;
