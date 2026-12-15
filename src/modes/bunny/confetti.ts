import * as THREE from 'three';
import { MEMBER_COLORS } from './colorSign';
import { makeConfetti, stepConfetti, type Piece } from './confettiMath';
import { PREMULT } from './tile';

/** Soft confetti in the five member colours, slowly falling, swaying and flipping. */
export function createConfetti(n = 70) {
  let pieces: Piece[] | null = null;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const info = new Float32Array(n * 3); // kind, flip phase, size
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
  const u = { uAlpha: { value: 0 }, uDpr: { value: 2 } };
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: /* glsl */ `attribute vec3 aColor; attribute vec3 aInfo; uniform float uDpr;
        varying vec3 vCol; varying vec3 vInfo;
        void main(){ vCol = aColor; vInfo = aInfo;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aInfo.z * uDpr; }`,
      fragmentShader: /* glsl */ `uniform float uAlpha; varying vec3 vCol; varying vec3 vInfo;
        void main(){
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float flip = cos(vInfo.y);                       // -1..1: paper turning over
          float a;
          if (vInfo.x < 0.5) {
            float c = cos(vInfo.y * 0.5), s = sin(vInfo.y * 0.5);
            vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
            a = step(abs(q.x), 0.28 * max(0.15, abs(flip))) * step(abs(q.y), 0.8);   // strip
          } else {
            a = 1.0 - smoothstep(0.35, 0.5, length(vec2(p.x / max(0.2, abs(flip)), p.y)));  // dot
          }
          vec3 c = vCol * (0.55 + 0.45 * abs(flip));
          a *= uAlpha;
          gl_FragColor = vec4(c * a, a);
        }`,
      ...PREMULT,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 18;
  const tmp = new THREE.Color();

  return {
    points,
    count: () => n,
    update(dt: number, w: number, h: number, alpha: number, dpr: number) {
      if (!pieces) pieces = makeConfetti(n, w, h);
      stepConfetti(pieces, dt, w, h);
      u.uAlpha.value = alpha * 0.6;
      u.uDpr.value = dpr;
      pieces.forEach((p, i) => {
        pos[i * 3] = p.x;
        pos[i * 3 + 1] = p.y;
        tmp.set(MEMBER_COLORS[p.color]);
        col[i * 3] = tmp.r;
        col[i * 3 + 1] = tmp.g;
        col[i * 3 + 2] = tmp.b;
        info[i * 3] = p.kind;
        info[i * 3 + 1] = p.phase * p.spin * 2;
        info[i * 3 + 2] = p.kind === 0 ? 11 : 7;
      });
      g.getAttribute('position').needsUpdate = true;
      g.getAttribute('aColor').needsUpdate = true;
      g.getAttribute('aInfo').needsUpdate = true;
      points.visible = alpha > 0.003;
    },
  };
}
