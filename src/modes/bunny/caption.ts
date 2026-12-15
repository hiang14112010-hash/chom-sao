import * as THREE from 'three';
import { MEMBER_COLORS } from './colorSign';
import { splitCaption } from './confettiMath';
import { PREMULT } from './tile';

const CW = 1024;
const CH = 400;

/**
 * Caption in a tall condensed face (Anton), upper case, a vertical gradient from the member's
 * deep colour up to white, dissolving into halftone dots toward the bottom. Drawn in WebGL.
 */
export function createCaption() {
  const canvas = document.createElement('canvas');
  canvas.width = CW;
  canvas.height = CH;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.premultiplyAlpha = true;
  const u = { uTex: { value: texture }, uAlpha: { value: 0 } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D uTex; uniform float uAlpha; varying vec2 vUv;
        void main(){ gl_FragColor = texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y)) * uAlpha; }`,
      side: THREE.DoubleSide,
      ...PREMULT,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 22;

  let text = '';
  let color = -1;


  function draw() {
    ctx.clearRect(0, 0, CW, CH);
    const ls = splitCaption(text);

    if (!ls.length) {
      texture.needsUpdate = true;
      return;
    }
    const lineH = CH / 2;
    let size = lineH * 0.92;
    ctx.font = `${size}px Anton, Impact, 'Arial Narrow', sans-serif`;
    const widest = Math.max(...ls.map((l) => ctx.measureText(l).width));
    size = Math.min(size, (size * CW * 0.94) / widest);
    ctx.font = `${size}px Anton, Impact, 'Arial Narrow', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const top = (CH - ls.length * size * 1.02) / 2;
    const deep = new THREE.Color(MEMBER_COLORS[Math.max(0, color)]).multiplyScalar(0.55);
    ls.forEach((l, i) => {
      const y0 = top + i * size * 1.02;
      const grad = ctx.createLinearGradient(0, y0, 0, y0 + size);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, '#ffffff');
      grad.addColorStop(1, `#${deep.getHexString()}`);
      ctx.fillStyle = grad;
      ctx.shadowColor = 'rgba(0,0,0,0.75)'; // separates white letters from bright dots
      ctx.shadowBlur = size * 0.12;
      ctx.shadowOffsetY = size * 0.03;
      ctx.fillText(l, CW / 2, y0 + size * 0.92);
      ctx.shadowColor = 'transparent';
    });
    // halftone: punch holes that grow toward the bottom of each line, like a printed fade
    ctx.globalCompositeOperation = 'destination-out';
    const cell = 9;
    for (let i = 0; i < ls.length; i++) {
      const y0 = top + i * size * 1.02;
      for (let y = y0 + size * 0.45; y < y0 + size; y += cell) {
        const k = (y - (y0 + size * 0.45)) / (size * 0.55);
        const r = cell * 0.5 * k * 0.85;
        const off = (Math.round(y / cell) % 2) * cell * 0.5;
        for (let x = off; x < CW; x += cell) {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, 7);
          ctx.fill();
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    texture.needsUpdate = true;
  }

  return {
    mesh,
    text: () => text,
    setText(s: string) {
      if (s === text) return;
      text = s;
      draw();
    },
    setColor(i: number) {
      if (i === color) return;
      color = i;
      draw();
    },
    /** Redraw once the web font has arrived. */
    refresh: draw,
    /** Centre x, top y and width in px; height follows the text. */
    place(cx: number, top: number, width: number, alpha: number) {
      const h = width * (CH / CW);
      mesh.position.set(cx, top + h / 2, 0);
      mesh.scale.set(width, h, 1);
      u.uAlpha.value = alpha;
      mesh.visible = alpha > 0.003 && !!text.trim();
    },
  };
}
