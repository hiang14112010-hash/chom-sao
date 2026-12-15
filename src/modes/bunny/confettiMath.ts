/** Pure pieces for the bunny mode's caption and confetti. */

export interface Piece {
  x0: number; // sway centre
  x: number;
  y: number;
  vy: number; // px/s, 30..70
  amp: number; // sway px, ≤ 20
  phase: number;
  spin: number; // flips per second
  kind: number; // 0 strip, 1 dot
  color: number; // member colour index
}

const rnd = (s: number) => {
  const v = Math.sin(s * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

export function makeConfetti(n: number, w: number, h: number): Piece[] {
  return Array.from({ length: n }, (_, i) => {
    const x0 = rnd(i + 1) * w;
    return {
      x0,
      x: x0,
      y: rnd(i + 101) * h,
      vy: 30 + rnd(i + 201) * 40,
      amp: 6 + rnd(i + 301) * 14,
      phase: rnd(i + 401) * Math.PI * 2,
      spin: 0.6 + rnd(i + 501) * 1.6,
      kind: rnd(i + 601) < 0.6 ? 0 : 1,
      color: i % 5,
    };
  });
}

/** Advance by dt ms: fall, sway, wrap to just above the top after leaving the bottom. */
export function stepConfetti(ps: Piece[], dt: number, w: number, h: number, speed = 1) {
  const s = dt / 1000;
  for (const p of ps) {
    p.y += p.vy * s * speed;
    p.phase += s * 1.7;
    if (p.y > h + 10) {
      p.y = -10 - (p.y - h - 10) % 20;
      p.x0 = ((p.x0 + w * 0.37) % w + w) % w;
    }
    p.x = p.x0 + Math.sin(p.phase) * p.amp;
  }
}

/** Caption → upper-case lines; long captions split at the word break that balances two lines. */
export function splitCaption(text: string): string[] {
  const t = text.trim().replace(/\s+/g, ' ').toUpperCase();
  if (!t) return [];
  const words = t.split(' ');
  if (t.length <= 16 || words.length < 2) return [t];
  let best = [t];
  let bestLen = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const m = Math.max(a.length, b.length);
    if (m < bestLen) {
      bestLen = m;
      best = [a, b];
    }
  }
  return best;
}
