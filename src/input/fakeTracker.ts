import type { FaceFrame, Frame, Hand } from '../types';
import { FACE_IDX } from '../face/anchors';
import { poseHand } from './handPose';

/** Scripted input for desktop development and automated screenshots (?fake=<script>). */
export type FakeScript =
  | 'idle'
  | 'open'
  | 'victory-hold'
  | 'ily-hold'
  | 'two-hands-spread'
  | 'fist'
  | 'wave'
  | 'burst'
  | 'record'
  | 'showcase'
  | 'noface'
  | 'throw'
  | 'bunny-reenter'
  | 'bunny-colors'
  | 'bunny-break'
  | 'solar-grab'
  | 'solar-throw'
  | 'demo';

const sway = (t: number, a: number, p: number) => Math.sin((t / 1000) * p) * a;

/** A hand posed so its thumb–index pinch point sits at `at` (normalized). */
function handAt(at: { x: number; y: number }, pose: 'open' | 'pinch', side: 'Left' | 'Right' = 'Right') {
  const probe = poseHand({ x: 0.5, y: 0.5 }, 0.1, pose, side);
  const px = (probe.lm[4].x + probe.lm[8].x) / 2;
  const py = (probe.lm[4].y + probe.lm[8].y) / 2;
  return poseHand({ x: 0.5 + at.x - px, y: 0.5 + at.y - py }, 0.1, pose, side);
}
/** Live planet positions published by the solar mode (tests only). */
const planetAt = (id: string) => ((globalThis as any).__solarTargets?.[id] as { x: number; y: number }) ?? { x: 0.5, y: 0.45 };
const captured: Record<string, { x: number; y: number }> = {};

function scriptHands(script: string, t: number): Hand[] {
  switch (script) {
    case 'idle':
      return [];
    case 'open':
      return [poseHand({ x: 0.38 + sway(t, 0.01, 1.3), y: 0.66 }, 0.11, 'open', 'Right', -0.1)];
    case 'victory-hold':
      return [poseHand({ x: 0.36, y: 0.68 }, 0.11, 'victory', 'Right', -0.05)];
    case 'ily-hold':
      return [poseHand({ x: 0.36, y: 0.68 }, 0.11, 'ily', 'Right', -0.05)];
    case 'fist':
      return [poseHand({ x: 0.4, y: 0.66 }, 0.11, 'fist', 'Right')];
    case 'two-hands-spread': {
      // Fingertips start touching, then the hands pull apart over 1.5 s (fingers facing each other).
      const k = Math.min(1, t / 1500);
      const ease = 1 - Math.pow(1 - k, 3);
      const gap = 0.36 + ease * 0.34;
      return [
        poseHand({ x: 0.5 - gap / 2, y: 0.6 + sway(t, 0.01, 2) }, 0.085, 'open', 'Left', 1.15),
        poseHand({ x: 0.5 + gap / 2, y: 0.6 - sway(t, 0.01, 2) }, 0.085, 'open', 'Right', -1.15),
      ];
    }
    case 'burst': {
      // fist for 0.5 s, then burst open and hold
      const pose = t < 500 ? 'fist' : 'open';
      return [poseHand({ x: 0.3, y: 0.66 }, 0.1, pose, 'Right', -0.1)];
    }
    case 'record': {
      // 👎 0–1.2 s starts the countdown (recording from ~4.2 s), 👎 again 6–7.2 s stops it
      const down = t < 1200 || (t > 6000 && t < 7200);
      return [poseHand({ x: 0.4, y: 0.62 }, 0.1, down ? 'thumbDown' : 'open', 'Right')];
    }
    case 'throw':
      if (t >= 500 && t < 540) throw new Error('fake tracker failure');
      return [poseHand({ x: 0.4, y: 0.62 }, 0.1, 'open', 'Right')];
    case 'bunny-reenter': {
      // bunny → (✌️) solar → (🤟) bunny again, then an open palm
      const s = t / 1000;
      const pose = s < 1 ? 'open' : s < 2 ? 'victory' : s < 3.2 ? 'open' : s < 4.2 ? 'ily' : 'open';
      return [poseHand({ x: 0.4, y: 0.64 }, 0.1, pose as any, 'Right')];
    }
    case 'bunny-colors': {
      // 🖐 → 👍 → 🤟 → 👌 → 🤙, 0.9 s each, hand held still
      const poses = ['open', 'thumbUp', 'ily', 'ok', 'shaka'] as const;
      return [poseHand({ x: 0.4, y: 0.66 }, 0.11, poses[Math.min(4, Math.floor(t / 900))], 'Right', -0.05)];
    }
    case 'bunny-break': {
      // still open palm, a fast sweep to the right (~0.9 screen heights/s), then still again
      const k = Math.min(1, Math.max(0, (t - 800) / 250));
      return [poseHand({ x: 0.25 + 0.5 * k, y: 0.66 }, 0.1, 'open', 'Right', -0.1)];
    }
    case 'solar-grab': {
      // hover over Earth, pinch it at 0.7 s, lift it toward the middle of the screen
      if (t < 700) return [handAt({ x: planetAt('earth').x + 0.05, y: planetAt('earth').y + 0.03 }, 'open')];
      if (!captured.grab || t < 733) captured.grab = planetAt('earth');
      const k = Math.min(1, Math.max(0, (t - 1000) / 800));
      const g = captured.grab;
      return [handAt({ x: g.x + (0.5 - g.x) * k, y: g.y + (0.42 - g.y) * k }, 'pinch')];
    }
    case 'solar-throw': {
      // pinch Earth, then fling it hard toward Mars and let go
      if (t < 700) return [handAt({ x: planetAt('earth').x + 0.05, y: planetAt('earth').y + 0.03 }, 'open')];
      if (!captured.throwFrom || t < 733) {
        captured.throwFrom = planetAt('earth');
        captured.throwTo = planetAt('mars');
      }
      const a = captured.throwFrom;
      const b = captured.throwTo!;
      if (t < 1100) return [handAt(a, 'pinch')];
      const k = Math.min(1, (t - 1100) / 150);
      const at = { x: a.x + (b.x - a.x) * 1.6 * k, y: a.y + (b.y - a.y) * 1.6 * k };
      return [handAt(at, t < 1250 ? 'pinch' : 'open')];
    }
    case 'wave': {
      const x = 0.55 + Math.sin(t / 220) * 0.25;
      return [poseHand({ x, y: 0.55 }, 0.1, 'open', 'Right')];
    }
    case 'showcase': {
      // tour for preview videos: membrane (two hands) → ✌️ solar (grab Earth, throw it) → 🤟 bunny (colour signs, sweep, five tiles)
      const s = t / 1000;
      const L = (x: number, y: number, pose: any, rot = 0) => poseHand({ x, y }, 0.085, pose, 'Left', rot);
      const R = (x: number, y: number, pose: any, rot = 0) => poseHand({ x, y }, 0.085, pose, 'Right', rot);
      if (s < 4.5) {
        const k = Math.min(1, Math.max(0, (s - 0.5) / 2));
        const gap = 0.36 + (1 - Math.pow(1 - k, 3)) * 0.3;
        const wob = Math.sin(s * 3) * 0.02;
        return [L(0.5 - gap / 2, 0.6 + wob, 'open', 1.15), R(0.5 + gap / 2, 0.6 - wob, 'open', -1.15)];
      }
      if (s < 5.6) return [R(0.4, 0.68, 'victory')];
      const e = planetAt('earth');
      if (s < 7.2) return [handAt({ x: e.x + 0.05, y: e.y + 0.04 }, 'open')];
      if (!captured.showGrab || s < 7.25) {
        captured.showGrab = planetAt('earth');
        captured.showTo = planetAt('jupiter');
      }
      const g = captured.showGrab;
      const to = captured.showTo!;
      if (s < 9.4) {
        const k = Math.min(1, Math.max(0, (s - 7.4) / 1.2));
        return [handAt({ x: g.x + (0.5 - g.x) * k, y: g.y + (0.5 - g.y) * k }, 'pinch')];
      }
      if (s < 9.6) {
        const k = (s - 9.4) / 0.2;
        return [handAt({ x: 0.5 + (to.x - 0.5) * 1.4 * k, y: 0.5 + (to.y - 0.5) * 1.4 * k }, 'pinch')];
      }
      if (s < 11.4) return [handAt({ x: 0.5 + (to.x - 0.5) * 1.5, y: 0.5 + (to.y - 0.5) * 1.5 }, 'open')];
      if (s < 12.6) return [R(0.4, 0.68, 'ily')];
      // bunny: colour signs, a fast sweep that breaks the tile, stillness, then five tiles
      if (s < 14.2) return [R(0.42, 0.72, 'open', -0.1)];
      if (s < 15.4) return [R(0.42, 0.72, 'thumbUp', -0.05)];
      if (s < 16.6) return [R(0.42, 0.72, 'ok', -0.05)];
      if (s < 17.8) return [R(0.42, 0.72, 'shaka', -0.05)];
      if (s < 18.6) return [R(0.42, 0.72, 'ily', -0.05)];
      if (s < 20.6) {
        const k = Math.min(1, Math.max(0, (s - 18.8) / 0.3));
        const back = Math.min(1, Math.max(0, (s - 19.6) / 0.8));
        return [R(0.42 + 0.3 * k - 0.3 * back * back, 0.72, 'ily', -0.05)];
      }
      if (s < 23) {
        const k = Math.min(1, (s - 20.6) / 1.2);
        const gap = 0.3 + (1 - Math.pow(1 - k, 3)) * 0.4;
        return [L(0.5 - gap / 2, 0.7, 'open', 1.15), R(0.5 + gap / 2, 0.7, 'open', -1.15)];
      }
      return [R(0.42, 0.72, 'open', -0.1)];
    }
    case 'demo': {
      // A slow loop through the signs: open 0-2s, victory 2-3.5s, open, ily, open, pointing.
      const s = (t / 1000) % 12;
      const pose = s < 2 ? 'open' : s < 3.5 ? 'victory' : s < 5.5 ? 'open' : s < 7 ? 'ily' : s < 9 ? 'fist' : s < 10.5 ? 'pointing' : 'open';
      return [poseHand({ x: 0.38 + sway(t, 0.03, 0.9), y: 0.64 + sway(t, 0.01, 1.7) }, 0.11, pose as any, 'Right', -0.08)];
    }
    default:
      return [];
  }
}

/** A face matching the painted head in the fake background (screen space after cover crop). */
function fakeFace(t: number): FaceFrame {
  const cx = 0.5 + Math.sin(t / 900) * 0.006;
  const cy = 0.4;
  const lm = Array.from({ length: 478 }, () => ({ x: cx, y: cy }));
  const roll = Math.sin(t / 1300) * 0.05;
  const a = 390 / 844;
  const put = (i: number, ox: number, oy: number) => {
    lm[i] = { x: cx + (ox * Math.cos(roll) - oy * Math.sin(roll)) / a, y: cy + ox * Math.sin(roll) + oy * Math.cos(roll) };
  };
  const e = 0.032; // half eye distance, screen heights
  put(FACE_IDX.eyeA, -e, -0.012);
  put(FACE_IDX.eyeB, e, -0.012);
  put(FACE_IDX.forehead, 0, -0.065);
  put(FACE_IDX.chin, 0, 0.085);
  put(FACE_IDX.cheekA, -e * 1.25, 0.03);
  put(FACE_IDX.cheekB, e * 1.25, 0.03);
  put(FACE_IDX.nose, 0, 0.015);
  return { lm };
}

export function createFakeTracker(script: string) {
  let t0: number | null = null;
  return {
    next(t: number): Frame {
      if (t0 === null) t0 = t;
      return { t, hands: scriptHands(script, t - t0), face: script === 'noface' ? null : fakeFace(t - t0) };
    },
  };
}

/** A painted stand-in for the camera: a plain bright room with a person. */
export function createFakeBackground(w = 720, h = 1280): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#c9c4ba');
  g.addColorStop(1, '#8d877d');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 12; i++) x.fillRect(0, h * 0.08 + i * h * 0.06, w, 2);
  x.fillStyle = '#5f5a54';
  x.fillRect(w * 0.78, h * 0.42, w * 0.16, h * 0.1);
  x.filter = 'blur(10px)';
  x.fillStyle = '#b89a85';
  x.beginPath();
  x.ellipse(w * 0.5, h * 0.4, w * 0.15, h * 0.095, 0, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#2b2522';
  x.beginPath();
  x.ellipse(w * 0.5, h * 0.33, w * 0.16, h * 0.05, 0, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#ece8e0';
  x.beginPath();
  x.moveTo(w * 0.1, h);
  x.bezierCurveTo(w * 0.15, h * 0.62, w * 0.35, h * 0.56, w * 0.5, h * 0.55);
  x.bezierCurveTo(w * 0.65, h * 0.56, w * 0.85, h * 0.62, w * 0.9, h);
  x.fill();
  return c;
}
