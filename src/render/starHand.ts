import * as THREE from 'three';
import type { Frame } from '../types';
import { FINGERTIPS, HAND_CONNECTIONS } from '../types';
import type { Layer, Stage } from './stage';
import { BONE, MODE_HALO, STAR_GLSL } from './palette';
import { handSize } from '../handMath';

const MAX_HANDS = 2;
const STARS = 21 * MAX_HANDS;
const BONES = HAND_CONNECTIONS.length * MAX_HANDS;
const TIP = new Set<number>(FINGERTIPS);

/** Hands drawn as constellations: a star per landmark, glowing lines along the bones. */
export function createStarHand(stage: Stage): Layer & {
  setTint(c: THREE.Color): void;
  setVisibility(v: number): void;
  /** Extra size/brightness per landmark (hand*21 + index), e.g. the recording countdown on the thumb. */
  boost: Float32Array;
} {
  const group = new THREE.Group();
  const halo = { value: MODE_HALO.dissolve.clone() };
  const vis = { value: 1 };
  const time = { value: 0 };
  const dpr = { value: stage.renderer.getPixelRatio() };

  // --- stars ---
  const sPos = new Float32Array(STARS * 3);
  const sSize = new Float32Array(STARS);
  const sAlpha = new Float32Array(STARS);
  const sSeed = new Float32Array(STARS).map((_, i) => (i * 0.6180339) % 1);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sg.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  sg.setAttribute('aAlpha', new THREE.BufferAttribute(sAlpha, 1));
  sg.setAttribute('aSeed', new THREE.BufferAttribute(sSeed, 1));
  const starMat = new THREE.ShaderMaterial({
    uniforms: { uHalo: halo, uVis: vis, uTime: time, uDpr: dpr },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute float aAlpha; attribute float aSeed;
      uniform float uDpr; uniform float uTime;
      varying float vAlpha; varying float vTw;
      void main(){
        vAlpha = aAlpha;
        vTw = 0.5 + 0.5 * sin(uTime * 3.0 + aSeed * 40.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uDpr;
      }`,
    fragmentShader: /* glsl */ `
      ${STAR_GLSL}
      uniform vec3 uHalo; uniform float uVis;
      varying float vAlpha; varying float vTw;
      void main(){
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        vec4 c = starSprite(p, uHalo, vTw);
        gl_FragColor = c * vAlpha * uVis;
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const stars = new THREE.Points(sg, starMat);
  stars.frustumCulled = false;
  stars.renderOrder = 20;

  // --- bones: one quad per bone, soft profile across its width ---
  const bPos = new Float32Array(BONES * 4 * 3);
  const bSide = new Float32Array(BONES * 4);
  const bAlpha = new Float32Array(BONES * 4);
  const bIdx: number[] = [];
  for (let b = 0; b < BONES; b++) {
    bSide.set([-1, 1, -1, 1], b * 4);
    const o = b * 4;
    bIdx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  bg.setAttribute('aSide', new THREE.BufferAttribute(bSide, 1));
  bg.setAttribute('aAlpha', new THREE.BufferAttribute(bAlpha, 1));
  bg.setIndex(bIdx);
  const boneMat = new THREE.ShaderMaterial({
    uniforms: { uHalo: halo, uBone: { value: BONE }, uVis: vis },
    vertexShader: /* glsl */ `
      attribute float aSide; attribute float aAlpha;
      varying float vSide; varying float vAlpha;
      void main(){ vSide = aSide; vAlpha = aAlpha;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uHalo; uniform vec3 uBone; uniform float uVis;
      varying float vSide; varying float vAlpha;
      void main(){
        float d = abs(vSide);
        float core = smoothstep(0.32, 0.0, d);
        float glow = exp(-d * d * 3.5) * 0.6;
        vec3 col = uBone * core + uHalo * glow;
        float a = clamp(core * 0.9 + glow, 0.0, 1.0);
        vec3 sh = vec3(0.14, 0.08, 0.02) * (1.0 - a) * smoothstep(1.0, 0.4, d) * 0.5;
        gl_FragColor = vec4(col + sh, a + (1.0 - a) * smoothstep(1.0, 0.4, d) * 0.12) * vAlpha * uVis;
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const bones = new THREE.Mesh(bg, boneMat);
  bones.frustumCulled = false;
  bones.renderOrder = 19;

  group.add(bones, stars);
  const boost = new Float32Array(MAX_HANDS * 21);

  // presence fades hands in and out so they never pop
  const presence = [0, 0];
  const lastLm: ({ x: number; y: number }[] | null)[] = [null, null];

  return {
    object3d: group,
    boost,
    setTint(c) {
      halo.value.copy(c);
    },
    setVisibility(v) {
      vis.value = v;
    },
    update(frame: Frame, dt: number) {
      time.value += dt / 1000;
      dpr.value = stage.renderer.getPixelRatio();
      const W = stage.width;
      const H = stage.height;
      for (let h = 0; h < MAX_HANDS; h++) {
        const hand = frame.hands[h];
        const target = hand ? 1 : 0;
        presence[h] += (target - presence[h]) * Math.min(1, dt / 120);
        if (hand) lastLm[h] = hand.lm;
        const lm = lastLm[h];
        const sizePx = hand ? handSize(hand) * H : 80;
        const tipPx = Math.max(34, Math.min(96, sizePx * 0.62));
        for (let i = 0; i < 21; i++) {
          const k = h * 21 + i;
          if (!lm) {
            sAlpha[k] = 0;
            continue;
          }
          sPos[k * 3] = lm[i].x * W;
          sPos[k * 3 + 1] = lm[i].y * H;
          const tip = TIP.has(i);
          const b = boost[k];
          sSize[k] = (tip ? tipPx : tipPx * 0.42) * (1 + b * (tip ? 0.7 : 2.2));
          sAlpha[k] = presence[h] * Math.min(1, (tip ? 1 : 0.7) + b);
        }
        for (let b = 0; b < HAND_CONNECTIONS.length; b++) {
          const o = (h * HAND_CONNECTIONS.length + b) * 4;
          if (!lm) {
            bAlpha.fill(0, o, o + 4);
            continue;
          }
          const [i0, i1] = HAND_CONNECTIONS[b];
          const ax = lm[i0].x * W;
          const ay = lm[i0].y * H;
          const bx = lm[i1].x * W;
          const by = lm[i1].y * H;
          let nx = -(by - ay);
          let ny = bx - ax;
          const len = Math.hypot(nx, ny) || 1;
          const w = Math.max(2.5, sizePx * 0.035);
          nx = (nx / len) * w;
          ny = (ny / len) * w;
          bPos.set([ax - nx, ay - ny, 0, ax + nx, ay + ny, 0, bx - nx, by - ny, 0, bx + nx, by + ny, 0], o * 3);
          bAlpha.fill(presence[h] * 0.85, o, o + 4);
        }
      }
      sg.attributes.position.needsUpdate = true;
      sg.attributes.aSize.needsUpdate = true;
      sg.attributes.aAlpha.needsUpdate = true;
      bg.attributes.position.needsUpdate = true;
      bg.attributes.aAlpha.needsUpdate = true;
    },
  };
}
