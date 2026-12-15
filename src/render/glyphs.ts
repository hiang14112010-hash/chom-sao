import type { ModeId, Vec2 } from '../types';
import { gauss, rng } from '../rng';
import { createParticleField } from './particles';
import type { Frame } from '../types';
import type { Layer, Stage } from './stage';
import { MODE_ACCENT } from './palette';

const clampUnit = (v: number) => Math.max(-1, Math.min(1, v));

/**
 * The little constellation each mode is announced with, as n points in [-1,1]²:
 * membrane = hexagon of stars with spokes, solar = a sun with three orbits,
 * bunny = a bunny head with two tall ears.
 */
export function glyphPoints(mode: ModeId, n: number): Float32Array {
  const r = rng(mode === 'membrane' ? 11 : mode === 'solar' ? 23 : 37);
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    let x = 0;
    let y = 0;
    if (mode === 'membrane') {
      const pick = r();
      if (pick < 0.3) {
        // star clusters at the 6 vertices + center
        const k = Math.floor(r() * 7);
        const a = (k / 6) * Math.PI * 2 - Math.PI / 2;
        const cx = k === 6 ? 0 : Math.cos(a) * 0.78;
        const cy = k === 6 ? 0 : Math.sin(a) * 0.78;
        x = cx + gauss(r) * 0.03;
        y = cy + gauss(r) * 0.03;
      } else if (pick < 0.75) {
        // hexagon edges
        const k = Math.floor(r() * 6);
        const t = r();
        const a0 = (k / 6) * Math.PI * 2 - Math.PI / 2;
        const a1 = ((k + 1) / 6) * Math.PI * 2 - Math.PI / 2;
        x = (Math.cos(a0) * (1 - t) + Math.cos(a1) * t) * 0.78 + gauss(r) * 0.008;
        y = (Math.sin(a0) * (1 - t) + Math.sin(a1) * t) * 0.78 + gauss(r) * 0.008;
      } else {
        // spokes, a film stretched across
        const k = Math.floor(r() * 6);
        const t = r();
        const a = (k / 6) * Math.PI * 2 - Math.PI / 2;
        x = Math.cos(a) * 0.78 * t + gauss(r) * 0.01;
        y = Math.sin(a) * 0.78 * t + gauss(r) * 0.01;
      }
    } else if (mode === 'solar') {
      // a sun with three tilted orbits, a planet bead on each
      const pick = r();
      if (pick < 0.22) {
        x = gauss(r) * 0.07;
        y = gauss(r) * 0.07;
      } else if (pick < 0.3) {
        const k = Math.floor(r() * 3);
        const a = [0.6, 2.4, 4.3][k];
        const rad = [0.38, 0.62, 0.9][k];
        x = Math.cos(a) * rad + gauss(r) * 0.025;
        y = Math.sin(a) * rad * 0.38 + gauss(r) * 0.025;
      } else {
        const rad = [0.38, 0.62, 0.9][Math.floor(r() * 3)];
        const a = r() * Math.PI * 2;
        x = Math.cos(a) * rad + gauss(r) * 0.006;
        y = Math.sin(a) * rad * 0.38 + gauss(r) * 0.006;
      }
    } else {
      // a bunny head: round face, two tall ears, two eye dots
      const pick = r();
      if (pick < 0.5) {
        const a = r() * Math.PI * 2;
        x = Math.cos(a) * 0.42 + gauss(r) * 0.012;
        y = 0.28 + Math.sin(a) * 0.36 + gauss(r) * 0.012;
      } else if (pick < 0.92) {
        const side = r() < 0.5 ? -1 : 1;
        const a = r() * Math.PI * 2;
        const ex = Math.cos(a) * 0.13;
        const ey = Math.sin(a) * 0.42;
        const tilt = side * 0.18;
        x = side * 0.2 + ex * Math.cos(tilt) - ey * Math.sin(tilt) + gauss(r) * 0.01;
        y = -0.45 + ex * Math.sin(tilt) + ey * Math.cos(tilt) + gauss(r) * 0.01;
      } else {
        x = (r() < 0.5 ? -0.16 : 0.16) + gauss(r) * 0.03;
        y = 0.24 + gauss(r) * 0.03;
      }
    }
    out[i * 2] = clampUnit(x);
    out[i * 2 + 1] = clampUnit(y);
  }
  return out;
}

export const GLYPH_MS = { gather: 380, hold: 380, scatter: 300 };

/**
 * Announces a mode: a small dedicated particle swarm bursts from `center`, gathers
 * into the mode's glyph, holds, then scatters and fades. ≈ 1.06 s in total.
 */
export function createGlyphFlash(stage: Stage, capacity = 3600): Layer & { play(mode: ModeId, center: Vec2, sizePx: number): void } {
  const field = createParticleField(stage, capacity, 101);
  field.setOpacity(0);
  field.setPointSize(3.4);
  let t = -1;
  let center: Vec2 = { x: 0, y: 0 };
  let started = false;
  return {
    object3d: field.object3d,
    play(mode, c, sizePx) {
      center = c;
      const pts = glyphPoints(mode, field.capacity);
      const rel = new Float32Array(pts.length);
      for (let i = 0; i < pts.length; i++) rel[i] = pts[i] * sizePx;
      field.setTargets(rel, 1);
      field.setColor(MODE_ACCENT[mode], { camMix: 0, white: 0.6 });
      const px = stage.toPx(c);
      field.setTargetTransform({ x: px.x, y: px.y }, 0, 1);
      const start = new Float32Array([px.x, px.y]);
      field.place(start);
      field.setForces({ spring: 70, damping: 0.84, noise: 0, wind: { x: 0, y: 0 }, swirl: null });
      field.burst({ x: px.x - 0.01, y: px.y - 0.01 }, 260);
      t = 0;
      started = true;
    },
    update(f: Frame, dt: number) {
      if (!started) return;
      t += dt;
      const { gather, hold, scatter } = GLYPH_MS;
      if (t < gather) field.setOpacity(Math.min(1, t / 120));
      else if (t < gather + hold) field.setOpacity(1);
      else if (t < gather + hold + scatter) {
        if (t - dt < gather + hold) {
          field.setTargets(null);
          const px = stage.toPx(center);
          field.burst({ x: px.x, y: px.y }, 220);
          field.setForces({ noise: 120 });
        }
        field.setOpacity(1 - (t - gather - hold) / scatter);
      } else {
        field.setOpacity(0);
        started = false;
      }
      field.update(f, dt);
    },
  };
}
