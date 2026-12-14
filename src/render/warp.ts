import * as THREE from 'three';
import type { Frame, ModeId, Vec2 } from '../types';
import type { Layer, Stage } from './stage';

export const SPACE_DIM = 0.8;
const isSpace = (m: ModeId) => m !== 'membrane';
const smooth = (a: number, b: number, t: number) => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export interface TransitionCurves {
  warp: number; // streak strength 0..1
  warpDir: 1 | -1; // 1 = streaks fly outward (into space), -1 = converge (into membrane)
  presFrom: number;
  presTo: number;
  scaleFrom: number;
  scaleTo: number;
  spaceDim: number; // how dark the camera image is
}

/** How a mode change plays out over t = 0..1 (pure). */
export function transitionCurves(t: number, from: ModeId, to: ModeId): TransitionCurves {
  const warp = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 2);
  const spaceDim = SPACE_DIM * ((isSpace(from) ? 1 - smooth(0, 1, t) : 0) + (isSpace(to) ? smooth(0, 1, t) : 0));
  if (from === 'solar' && to === 'galaxy') {
    // the system shrinks to a point; that point becomes the galaxy's core
    return {
      warp,
      warpDir: 1,
      presFrom: 1 - smooth(0.4, 0.55, t),
      presTo: smooth(0.4, 0.55, t),
      scaleFrom: Math.max(0.02, 1 - smooth(0, 0.5, t) * 1.0),
      scaleTo: 0.05 + 0.95 * smooth(0.5, 1, t),
      spaceDim,
    };
  }
  if (from === 'galaxy' && to === 'solar') {
    // dive into one star of the galaxy; it opens into the Sun and its planets
    return {
      warp,
      warpDir: 1,
      presFrom: 1 - smooth(0.4, 0.55, t),
      presTo: smooth(0.4, 0.55, t),
      scaleFrom: 1 + smooth(0, 0.5, t) * 2.5,
      scaleTo: 0.05 + 0.95 * smooth(0.45, 1, t),
      spaceDim,
    };
  }
  return {
    warp,
    warpDir: isSpace(to) ? 1 : -1,
    presFrom: 1 - smooth(0, 0.6, t),
    presTo: smooth(0.35, 1, t),
    scaleFrom: 1 + smooth(0, 1, t) * 0.3,
    scaleTo: 0.6 + 0.4 * smooth(0.35, 1, t),
    spaceDim,
  };
}

/**
 * Radial star streaks ("lightspeed"), drawn in the recorded canvas. Strength 0..1;
 * dir 1 = rushing outward from `center`, -1 = converging into it.
 */
export function createWarp(stage: Stage): Layer & { set(strength: number, dir: 1 | -1, center: Vec2): void } {
  const u = {
    uStrength: { value: 0 },
    uDir: { value: 1 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uAspect: { value: 0.46 },
    uTime: { value: 0 },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uStrength; uniform float uDir; uniform vec2 uCenter; uniform float uAspect; uniform float uTime;
        varying vec2 vUv;
        float hash(float n){ return fract(sin(n * 91.345) * 47453.5453); }
        void main(){
          vec2 s = vec2(vUv.x, 1.0 - vUv.y);
          vec2 d = (s - uCenter) * vec2(uAspect, 1.0);
          float r = length(d);
          float a = atan(d.y, d.x);
          float bins = 220.0;
          float id = floor((a / 6.2831853 + 0.5) * bins);
          float h = hash(id);
          float off = abs(fract((a / 6.2831853 + 0.5) * bins) - 0.5);
          float thin = smoothstep(0.5, 0.0, off * (2.0 + h * 3.0));
          // a streak segment sliding along its ray
          float speed = 0.9 + h * 1.6;
          float head = fract(h * 7.0 + uDir * uTime * speed);
          float len = 0.06 + uStrength * 0.35 * (0.4 + h);
          float pos = r * 1.4;
          float seg = smoothstep(head - len, head, pos) * (1.0 - smoothstep(head, head + 0.01, pos));
          float vis = step(0.62, h) * thin * seg * smoothstep(0.06, 0.25, r);
          vec3 col = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.92, 0.8), hash(id + 3.0));
          float aOut = vis * uStrength * 0.75;
          gl_FragColor = vec4(col * aOut, 0.0);
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 15;
  return {
    object3d: mesh,
    set(strength, dir, center) {
      u.uStrength.value = strength;
      u.uDir.value = dir;
      u.uCenter.value.set(center.x, center.y);
    },
    update(_f: Frame, dt: number) {
      u.uTime.value += dt / 1000;
      u.uAspect.value = stage.width / stage.height;
      mesh.visible = u.uStrength.value > 0.003;
    },
  };
}
