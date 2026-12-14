import type { Vec2 } from '../../types';

/**
 * A jelly film over a star-shaped boundary. Vertices sit on rings (0 = center … n-1 = rim)
 * and spokes (n around). Each vertex has a rest position on the straight line from the
 * centroid to the boundary; it springs toward it with damping and is smoothed against
 * its neighbours, so the film wobbles and lags when the hands move. The rim is pinned.
 * Units: px.
 */
export function createCloth(n = 24) {
  const N = n * n;
  const pos = new Float32Array(N * 2);
  const vel = new Float32Array(N * 2);
  const rest = new Float32Array(N * 2);
  let initialized = false;
  const K = 260; // spring 1/s²
  const DAMP = 0.9; // per 1/60 s
  const SMOOTH = 0.18;

  /** Resample the boundary loop at n evenly spaced angles around its centroid. */
  function resample(b: Vec2[]): { c: Vec2; rim: Vec2[] } {
    const c = { x: 0, y: 0 };
    for (const p of b) {
      c.x += p.x;
      c.y += p.y;
    }
    c.x /= b.length;
    c.y /= b.length;
    const ang = b.map((p) => Math.atan2(p.y - c.y, p.x - c.x));
    const rim: Vec2[] = [];
    for (let j = 0; j < n; j++) {
      const th = -Math.PI + ((j + 0.5) / n) * Math.PI * 2;
      // find the boundary edge crossing this angle; interpolate along it
      let hit: Vec2 | null = null;
      for (let k = 0; k < b.length; k++) {
        const a0 = ang[k];
        const a1 = ang[(k + 1) % b.length];
        let span = a1 - a0;
        if (span < 0) span += Math.PI * 2;
        let off = th - a0;
        if (off < 0) off += Math.PI * 2;
        if (off <= span && span > 0) {
          const t = off / span;
          const p = b[k];
          const q = b[(k + 1) % b.length];
          hit = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
          break;
        }
      }
      rim.push(hit ?? b[0]);
    }
    return { c, rim };
  }

  return {
    n,
    pin(boundary: Vec2[]) {
      if (boundary.length < 3) return;
      const { c, rim } = resample(boundary);
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        for (let j = 0; j < n; j++) {
          const k = (i * n + j) * 2;
          rest[k] = c.x + (rim[j].x - c.x) * t;
          rest[k + 1] = c.y + (rim[j].y - c.y) * t;
        }
      }
      if (!initialized) {
        pos.set(rest);
        vel.fill(0);
        initialized = true;
      }
      // rim follows exactly
      for (let j = 0; j < n; j++) {
        const k = ((n - 1) * n + j) * 2;
        pos[k] = rest[k];
        pos[k + 1] = rest[k + 1];
      }
    },
    step(dtMs: number) {
      if (!initialized) return;
      const dt = Math.min(0.05, dtMs / 1000);
      const damp = Math.pow(DAMP, dt * 60);
      for (let i = 0; i < n - 1; i++) {
        for (let j = 0; j < n; j++) {
          const k = (i * n + j) * 2;
          // laplacian smoothing toward neighbours (ring ±1, spoke ±1, wrapping spokes)
          const jl = ((j + n - 1) % n) * 2;
          const jr = ((j + 1) % n) * 2;
          const inner = i > 0 ? ((i - 1) * n + j) * 2 : k;
          const outer = ((i + 1) * n + j) * 2;
          for (let d = 0; d < 2; d++) {
            const avg = (pos[i * n * 2 + jl + d] + pos[i * n * 2 + jr + d] + pos[inner + d] + pos[outer + d]) / 4;
            const a = (rest[k + d] - pos[k + d]) * K + (avg - pos[k + d]) * K * SMOOTH * 4;
            vel[k + d] = (vel[k + d] + a * dt) * damp;
            pos[k + d] += vel[k + d] * dt;
            if (!Number.isFinite(pos[k + d])) {
              pos[k + d] = rest[k + d];
              vel[k + d] = 0;
            }
          }
        }
      }
    },
    positions: () => pos,
    reset() {
      initialized = false;
    },
    /** Mean speed of the film (px/s): drives the rim shimmer. */
    energy(): number {
      let s = 0;
      for (let k = 0; k < N * 2; k += 2) s += Math.hypot(vel[k], vel[k + 1]);
      return s / N;
    },
  };
}

export type Cloth = ReturnType<typeof createCloth>;
