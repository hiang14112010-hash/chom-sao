import type { Hand } from '../types';

const alpha = (cutoff: number, dtS: number) => {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dtS);
};

/** One Euro filter (Casiez et al.). Defaults tuned for landmarks in normalized screen units. */
export class OneEuro {
  private x: number | null = null;
  private dx = 0;
  private t = 0;
  constructor(
    private minCutoff = 0.5,
    private beta = 2,
    private dCutoff = 1,
  ) {}

  filter(v: number, tMs: number): number {
    if (this.x === null) {
      this.x = v;
      this.t = tMs;
      return v;
    }
    const dt = Math.max(1e-3, (tMs - this.t) / 1000);
    this.t = tMs;
    const rawDx = (v - this.x) / dt;
    this.dx += alpha(this.dCutoff, dt) * (rawDx - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += alpha(cutoff, dt) * (v - this.x);
    return this.x;
  }
}

/** Smooths every landmark of each hand, keyed by handedness. Filters reset when a hand is lost. */
export function createHandSmoother() {
  const filters = new Map<string, OneEuro[]>();
  return {
    smooth(hands: Hand[], t: number): Hand[] {
      // MediaPipe sometimes labels both hands the same; then name them by screen position
      // (selfie view: the left hand is on the left) so each keeps its own filters.
      if (hands.length === 2 && hands[0].side === hands[1].side) {
        const ax = hands[0].lm[0].x;
        const bx = hands[1].lm[0].x;
        hands = [
          { ...hands[0], side: ax <= bx ? 'Left' : 'Right' },
          { ...hands[1], side: ax <= bx ? 'Right' : 'Left' },
        ];
      }
      const seen = new Set<string>();
      const out = hands.map((h) => {
        seen.add(h.side);
        let fs = filters.get(h.side);
        if (!fs) {
          fs = Array.from({ length: 42 }, () => new OneEuro());
          filters.set(h.side, fs);
        }
        const lm = h.lm.map((p, i) => ({ x: fs![i * 2].filter(p.x, t), y: fs![i * 2 + 1].filter(p.y, t) }));
        return { ...h, lm };
      });
      for (const k of [...filters.keys()]) if (!seen.has(k)) filters.delete(k);
      return out;
    },
  };
}
