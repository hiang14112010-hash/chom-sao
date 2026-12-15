import { dist } from '../../handMath';
import type { Vec2 } from '../../types';

const BREAK_SPEED = 0.6; // screen heights per second
const STILL_SPEED = 0.25;
const REFORM_MS = 500;

/** Fast palm → 'broken'; ~0.5 s of a calm palm → 'tile' again. No palm → 'tile'. */
export function createBreakWatch() {
  let state: 'tile' | 'broken' = 'tile';
  let prev: { p: Vec2; t: number } | null = null;
  let calmSince: number | null = null;
  return {
    reset() {
      state = 'tile';
      prev = null;
      calmSince = null;
    },
    update(palm: Vec2 | null, t: number): 'tile' | 'broken' {
      if (!palm) {
        prev = null;
        calmSince = null;
        return (state = 'tile');
      }
      if (prev && t > prev.t) {
        const speed = dist(palm, prev.p) / ((t - prev.t) / 1000);
        if (speed > BREAK_SPEED) {
          state = 'broken';
          calmSince = null;
        } else if (speed < STILL_SPEED) {
          calmSince ??= t;
          if (state === 'broken' && t - calmSince >= REFORM_MS) state = 'tile';
        } else calmSince = null;
      }
      prev = { p: { ...palm }, t };
      return state;
    },
  };
}

export type SwarmMode = 'tile' | 'tips' | 'ball';
export interface TileBox {
  cx: number;
  cy: number;
  side: number;
}

const hash = (i: number) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * Dots of a `grid`×`grid` halftone tile (px, y down). Each dot springs toward its tile cell, its
 * fingertip (column fifths → tips 0..4, orbiting) or a small ball. Stiffness varies per dot so
 * moving dots stretch into streams.
 */
export function createSwarm(grid: number) {
  let g = grid;
  let pos = new Float32Array(g * g * 2);
  let vel = new Float32Array(g * g * 2);
  // Seeds depend only on the index, including the largest orbit offset (+11).
  const seedsFor = (n: number) => Float64Array.from({ length: n * n + 11 }, (_, i) => hash(i));
  let seeds = seedsFor(g);
  let time = 0;
  let fresh = true;

  function resize(n: number) {
    g = n;
    if (seeds.length < g * g + 11) seeds = seedsFor(g);
    pos = new Float32Array(g * g * 2);
    vel = new Float32Array(g * g * 2);
    fresh = true;
    api.pos = pos;
  }

  const api = {
    pos,
    grid: () => g,
    setGrid(n: number) {
      if (n !== g) resize(n);
    },
    /** Next update starts every dot on the tile again (mode re-entered). */
    reset() {
      vel.fill(0);
      fresh = true;
    },
    update(dt: number, mode: SwarmMode, tile: TileBox, tips: Vec2[], ball: Vec2 | null) {
      time += dt / 1000;
      const n = g * g;
      if (fresh) {
        // first frame: start on the tile, no fly-in from the corner
        for (let i = 0; i < n; i++) {
          pos[i * 2] = tile.cx + (((i % g) + 0.5) / g - 0.5) * tile.side;
          pos[i * 2 + 1] = tile.cy + ((Math.floor(i / g) + 0.5) / g - 0.5) * tile.side;
        }
        fresh = false;
      }
      const useTips = mode === 'tips' && tips.length >= 5;
      const useBall = mode === 'ball' && ball;
      if (dt <= 0) return;
      // Each spring is independent. Its orbit target stays fixed for all substeps.
      for (let i = 0; i < n; i++) {
        const col = i % g;
        const r = seeds[i];
        let tx: number;
        let ty: number;
        let w: number; // spring angular frequency (rad/s)
        if (useBall) {
          const a = r * 6.283 + time * (2 + r * 2);
          const rad = seeds[i + 7] * 0.035 * tile.side;
          tx = ball!.x + Math.cos(a) * rad;
          ty = ball!.y + Math.sin(a) * rad;
          w = 6 + r * 4;
        } else if (useTips) {
          const tip = tips[Math.min(4, Math.floor((col / g) * 5))];
          const a = r * 6.283 + time * (1.5 + seeds[i + 3] * 2.5) * (r < 0.5 ? 1 : -1);
          const rad = 6 + seeds[i + 11] * 22;
          tx = tip.x + Math.cos(a) * rad;
          ty = tip.y + Math.sin(a) * rad;
          w = 5 + r * 5;
        } else {
          tx = tile.cx + ((col + 0.5) / g - 0.5) * tile.side;
          ty = tile.cy + ((Math.floor(i / g) + 0.5) / g - 0.5) * tile.side;
          w = 7 + r * 4;
        }
        let left = dt / 1000;
        while (left > 0) {
          const h = Math.min(0.016, left);
          left -= h;
          if (!useBall && !useTips) {
            // far away: soft, varied springs (streams flowing home); near home: one stiff spring
            // for every dot so the grid stays crisp while the tile follows the hand
            const near = Math.abs(tx - pos[i * 2]) + Math.abs(ty - pos[i * 2 + 1]) < tile.side * 0.08;
            w = near ? 22 : 7 + r * 4;
          }
          const k = w * w;
          const c = 2 * w;
          const j = i * 2;
          vel[j] += (k * (tx - pos[j]) - c * vel[j]) * h;
          vel[j + 1] += (k * (ty - pos[j + 1]) - c * vel[j + 1]) * h;
          pos[j] += vel[j] * h;
          pos[j + 1] += vel[j + 1] * h;
        }
      }
    },
  };
  return api;
}
