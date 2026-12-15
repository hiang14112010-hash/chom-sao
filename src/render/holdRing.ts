import * as THREE from 'three';
import type { Frame, Vec2 } from '../types';
import type { Layer, Stage } from './stage';
import { MODE_HALO } from './palette';

/**
 * Astrolabe ring shown while a sign is held: two circles, 72 ticks, 12 stars lit by
 * progress, a bright arc. Drawn on its own 2D overlay canvas above the WebGL stage, so
 * it is feedback for the performer only and never ends up in the recorded video.
 */
export function createHoldRing(stage: Stage, overlay: HTMLCanvasElement): Layer & {
  set(progress: number, center: Vec2 | null, radius: number): void;
  setTint(c: THREE.Color): void;
} {
  const ctx = overlay.getContext('2d')!;
  const tint = MODE_HALO.solar.clone();
  let target = { progress: 0, center: null as Vec2 | null, radius: 0.1 };
  let shown = 0;
  let shownProgress = 0;
  const pos = { x: 0, y: 0 };
  let rad = 100;
  let drawn = false;

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(stage.width * dpr);
    const h = Math.round(stage.height * dpr);
    if (overlay.width !== w || overlay.height !== h) {
      overlay.width = w;
      overlay.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function star(x: number, y: number, r: number, lit: boolean, col: string) {
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = lit ? col : 'transparent';
    ctx.shadowBlur = lit ? r * 3 : 0;
    ctx.fillStyle = lit ? '#ffffff' : 'rgba(255,240,210,0.45)';
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const rr = k % 2 ? r * 0.28 : r;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    if (!drawn && shown < 0.01) return;
    fit();
    ctx.clearRect(0, 0, stage.width, stage.height);
    drawn = false;
    if (shown < 0.01) return;
    drawn = true;
    const col = `#${tint.getHexString()}`;
    ctx.save();
    ctx.globalAlpha = shown;
    ctx.translate(pos.x, pos.y);
    // soft shadow so it reads on bright walls
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(40,24,4,0.18)';
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(255,244,218,0.6)';
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = 'rgba(255,244,218,0.45)';
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.935, 0, Math.PI * 2);
    ctx.stroke();
    // 72 ticks, every 6th long (clockwise from 12 o'clock)
    ctx.beginPath();
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * Math.PI * 2 - Math.PI / 2;
      const len = k % 6 === 0 ? 0.065 : 0.03;
      ctx.moveTo(Math.cos(a) * rad * 0.935, Math.sin(a) * rad * 0.935);
      ctx.lineTo(Math.cos(a) * rad * (0.935 - len), Math.sin(a) * rad * (0.935 - len));
    }
    ctx.stroke();
    // progress arc
    if (shownProgress > 0.001) {
      ctx.shadowColor = col;
      ctx.shadowBlur = 10;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#fffaf0';
      ctx.beginPath();
      ctx.arc(0, 0, rad, -Math.PI / 2, -Math.PI / 2 + shownProgress * Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    // 12 stars
    for (let n = 0; n < 12; n++) {
      const a = (n / 12) * Math.PI * 2 - Math.PI / 2;
      const lit = n / 12 < shownProgress - 1e-4 || (n === 0 && shownProgress > 0.02);
      star(Math.cos(a) * rad * 0.9675, Math.sin(a) * rad * 0.9675, lit ? 6.5 : 3.5, lit, col);
    }
    ctx.restore();
  }

  return {
    object3d: new THREE.Group(),
    set(progress, center, radius) {
      target = { progress, center, radius };
    },
    setTint(c) {
      tint.copy(c);
    },
    update(_f: Frame, dt: number) {
      const want = target.center && target.progress > 0 ? 1 : 0;
      shown += (want - shown) * Math.min(1, dt / 90);
      if (target.center) {
        const px = target.center.x * stage.width;
        const py = target.center.y * stage.height;
        const r = target.radius * stage.height;
        const k = shown < 0.05 ? 1 : Math.min(1, dt / 60);
        pos.x += (px - pos.x) * k;
        pos.y += (py - pos.y) * k;
        rad += (r - rad) * k;
        shownProgress += (target.progress - shownProgress) * Math.min(1, dt / 50);
      }
      if (want === 0 && shown < 0.02) shownProgress = 0;
      if (dt > 0 || !drawn) draw();
      if (typeof window !== 'undefined') (window as any).__ringDrawn = drawn || (window as any).__ringDrawn === true;
    },
  };
}
