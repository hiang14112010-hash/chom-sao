import * as THREE from 'three';
import type { Frame } from '../../types';
import type { Layer, Stage } from '../../render/stage';
import type { PlanetData } from './data';

export interface HudTarget {
  data: PlanetData;
  /** screen center & radius, px */
  x: number;
  y: number;
  r: number;
  /** spin axis direction on screen (unit), from the tilted axis */
  axis: { x: number; y: number };
  /** 0..1 reveal progress */
  reveal: number;
}

const MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
const SYMBOL = '"Apple Symbols", "Segoe UI Symbol", "Noto Sans Symbols 2", "Noto Sans Symbols", serif';

/**
 * Scientific annotation drawn around a held planet, like a documentary overlay: symbol,
 * θ and T, spin-axis arrow with the tilt arc, equator ring, and facts in two columns.
 * Rendered to a canvas texture inside WebGL, so it is part of the recorded video.
 */
export function createHud(stage: Stage): Layer & { set(targets: HudTarget[]): void } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.premultiplyAlpha = true; // matches the One / OneMinusSrcAlpha blend
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { uTex: { value: texture } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `uniform sampler2D uTex; varying vec2 vUv; void main(){ gl_FragColor = texture2D(uTex, vUv); }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 40;
  let targets: HudTarget[] = [];
  let dirty = true;

  function line(x0: number, y0: number, x1: number, y1: number) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  function draw() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(stage.width * dpr);
    const h = Math.round(stage.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, stage.width, stage.height);
    for (const t of targets) {
      const a = Math.min(1, t.reveal);
      if (a <= 0) continue;
      const d = t.data;
      const W = stage.width;
      ctx.save();
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = `rgba(235,240,255,${0.6 * a})`;
      ctx.fillStyle = `rgba(235,240,255,${0.92 * a})`;
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 4;
      // spin axis through the planet, arrow at the north end
      const ax = t.axis.x;
      const ay = t.axis.y;
      const L = t.r * 1.28;
      line(t.x - ax * L, t.y - ay * L, t.x + ax * L * 1.1, t.y + ay * L * 1.1);
      const hx = t.x + ax * L * 1.1;
      const hy = t.y + ay * L * 1.1;
      line(hx, hy, hx - ax * 7 + ay * 4, hy - ay * 7 - ax * 4);
      line(hx, hy, hx - ax * 7 - ay * 4, hy - ay * 7 + ax * 4);
      // vertical reference (dashed) and tilt arc, amber
      ctx.setLineDash([3, 3]);
      line(t.x, t.y - L * 1.05, t.x, t.y + L * 1.05);
      ctx.setLineDash([]);
      const tilt = Math.atan2(ax, -ay);
      if (Math.abs(tilt) > 0.02) {
        ctx.strokeStyle = `rgba(255,196,90,${0.85 * a})`;
        ctx.beginPath();
        const r0 = L * 0.72;
        ctx.arc(t.x, t.y, r0, -Math.PI / 2, -Math.PI / 2 + tilt, tilt < 0);
        ctx.stroke();
        ctx.strokeStyle = `rgba(235,240,255,${0.75 * a})`;
      }
      // equator ring (ellipse perpendicular to the axis)
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(tilt);
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(0, 0, t.r * 1.04, t.r * 0.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
      // header: symbol, then θ and T
      const topY = t.y - L * 1.3;
      ctx.textAlign = 'center';
      ctx.font = `400 24px ${SYMBOL}`;
      ctx.fillText(d.symbol, t.x, topY - 30);
      ctx.font = `300 12px ${MONO}`;
      ctx.globalAlpha = Math.min(1, Math.max(0, (t.reveal - 0.25) * 2));
      ctx.fillText(`θ = ${d.tiltDeg.toFixed(1)}°   T = ${d.rotation}`, t.x, topY - 6);
      ctx.globalAlpha = 1;
      // name under the planet
      ctx.font = `400 13px ${MONO}`;
      ctx.fillText(d.name.toUpperCase(), t.x, t.y + L * 1.3 + 4);
      // facts, two columns near the bottom of the planet
      const by = t.y + L * 1.3 + 30;
      const colL = Math.max(16, t.x - W * 0.42);
      const colR = Math.min(W - 16, t.x + W * 0.42);
      ctx.globalAlpha = Math.min(1, Math.max(0, (t.reveal - 0.5) * 2));
      ctx.font = `300 11px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.fillText(`a = ${d.aAU} AU`, colL, by);
      ctx.fillText(`P = ${d.period}`, colL, by + 16);
      ctx.textAlign = 'right';
      ctx.fillText(`ø = ${d.diameterKm} km`, colR, by);
      ctx.fillText(`g = ${d.gravity} m/s²`, colR, by + 16);
      ctx.fillText(`☾ × ${d.moons}`, colR, by + 32);
      ctx.restore();
    }
    texture.needsUpdate = true;
  }

  return {
    object3d: mesh,
    set(t) {
      targets = t;
      dirty = true;
    },
    update(_f: Frame) {
      mesh.visible = targets.length > 0;
      if (dirty) {
        draw();
        dirty = false;
      }
    },
  };
}
