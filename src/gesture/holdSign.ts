import type { Frame, GestureLabel, Hand } from '../types';

/** Max frame spacing that still counts as continuous holding (ms). */
const CONTINUOUS_MS = 70;

/**
 * Held-sign detector. Time accumulates only across frames that show the sign; a gap of up
 * to `gapMs` without it pauses the count, a longer gap resets it. Fires once per hold.
 */
export function createHoldSign(cfg: { label: GestureLabel; holdMs: number; gapMs?: number }) {
  const gapMs = cfg.gapMs ?? 150;
  let held = 0;
  let lastSeen: number | null = null;
  let fired = false;

  return {
    update(f: Frame): { progress: number; fired: boolean; hand?: Hand } {
      const hand = f.hands.find((h) => h.label === cfg.label);
      if (hand) {
        if (lastSeen !== null) {
          const d = f.t - lastSeen;
          if (d <= CONTINUOUS_MS) held += d;
        }
        lastSeen = f.t;
        let justFired = false;
        if (!fired && held >= cfg.holdMs) {
          fired = true;
          justFired = true;
        }
        return { progress: fired ? 1 : Math.min(1, held / cfg.holdMs), fired: justFired, hand };
      }
      if (lastSeen === null || f.t - lastSeen > gapMs) {
        held = 0;
        lastSeen = null;
        fired = false;
        return { progress: 0, fired: false };
      }
      return { progress: fired ? 1 : Math.min(1, held / cfg.holdMs), fired: false };
    },
    reset() {
      held = 0;
      lastSeen = null;
      fired = false;
    },
  };
}
