import * as THREE from 'three';
import { STAR_GLSL } from '../../render/palette';
import { PREMULT } from './tile';
import type { TileBox } from './swarm';

/** Four-point stars twinkling around the tile, and riding on flying dots when it breaks. */
export function createSparkles(n = 40) {
  const pos = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const seed = new Float32Array(n).map((_, i) => (Math.sin(i * 12.9898) * 43758.5453) % 1);
  for (let i = 0; i < n; i++) seed[i] = Math.abs(seed[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const u = { uTime: { value: 0 }, uDpr: { value: 2 }, uAlpha: { value: 1 }, uHalo: { value: new THREE.Color('#ff8fd0') } };
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: /* glsl */ `attribute float aSize; attribute float aSeed; uniform float uTime; uniform float uDpr; varying float vTw;
        void main(){ vTw = pow(max(0.0, sin(uTime * (1.4 + aSeed * 3.0) + aSeed * 50.0)), 3.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uDpr * (0.3 + 0.9 * vTw); }`,
      fragmentShader: /* glsl */ `${STAR_GLSL} uniform vec3 uHalo; uniform float uAlpha; varying float vTw;
        void main(){ gl_FragColor = starSprite(gl_PointCoord * 2.0 - 1.0, uHalo, vTw) * uAlpha * vTw; }`,
      ...PREMULT,
    }),
  );
  points.frustumCulled = false;

  return {
    points,
    update(t: number, tile: TileBox, flying: Float32Array | null, fly: number, alpha: number, color: THREE.Color, dpr: number) {
      u.uTime.value = t;
      u.uDpr.value = dpr;
      u.uAlpha.value = alpha;
      u.uHalo.value.copy(color);
      const dots = flying ? flying.length / 2 : 0;
      for (let i = 0; i < n; i++) {
        const s = seed[i];
        let x: number;
        let y: number;
        if (fly > 0.5 && dots > 0) {
          // ride a dot; re-pick a dot each twinkle cycle
          const cyc = Math.floor(t * (0.5 + s) + s * 10);
          const k = Math.floor(Math.abs(Math.sin(cyc * 78.233 + i * 12.9)) * dots) % dots;
          x = flying![k * 2];
          y = flying![k * 2 + 1];
        } else {
          // drift on a ring just outside the tile
          const a = s * 6.283 + t * 0.15 * (s < 0.5 ? 1 : -1);
          const r = tile.side * (0.62 + 0.25 * Math.abs(Math.sin(s * 91 + t * 0.3)));
          x = tile.cx + Math.cos(a) * r;
          y = tile.cy + Math.sin(a) * r;
        }
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        size[i] = 10 + s * 16;
      }
      g.getAttribute('position').needsUpdate = true;
      g.getAttribute('aSize').needsUpdate = true;
    },
  };
}
