import * as THREE from 'three';
import type { Frame, Vec2 } from '../types';
import type { Layer, Stage } from './stage';
import { MODE_HALO } from './palette';

/** Astrolabe ring: two circles, 72 ticks, 12 stars lit by hold progress, a bright arc. */
export function createHoldRing(stage: Stage): Layer & {
  set(progress: number, center: Vec2 | null, radius: number): void;
  setTint(c: THREE.Color): void;
} {
  const u = {
    uProgress: { value: 0 },
    uAlpha: { value: 0 },
    uHalo: { value: MODE_HALO.dissolve.clone() },
    uRadiusPx: { value: 100 },
    uTime: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uProgress; uniform float uAlpha; uniform vec3 uHalo; uniform float uRadiusPx; uniform float uTime;
      varying vec2 vP; // -1.2..1.2 in ring units (1 = ring radius)
      const float PI = 3.14159265;
      float line(float d, float w){ return smoothstep(w, 0.0, abs(d)); }
      void main(){
        float px = 1.0 / uRadiusPx; // one pixel in ring units
        float r = length(vP);
        // angle measured clockwise from 12 o'clock (y is down in our world)
        float ang = atan(vP.x, -vP.y);
        if (ang < 0.0) ang += 2.0 * PI;
        float f = ang / (2.0 * PI);
        float outer = line(r - 1.0, 1.4 * px);
        float inner = line(r - 0.935, 1.0 * px);
        // ticks between the two circles: 72, every 6th long
        float k72 = floor(f * 72.0 + 0.5);
        float tickDist = abs(f * 72.0 - k72) / 72.0 * 2.0 * PI * r; // ring units along the arc
        float isLong = 1.0 - step(0.5, mod(k72, 6.0));
        float tickLen = mix(0.03, 0.065, isLong);
        float tick = line(tickDist, 0.9 * px) * step(0.935 - tickLen, r) * step(r, 0.935);
        // progress arc on the outer circle
        float arc = line(r - 1.0, 2.6 * px) * step(f, uProgress);
        // 12 stars on the ring
        float n = floor(f * 12.0 + 0.5);
        float a12 = n / 12.0 * 2.0 * PI;
        vec2 sp = vec2(sin(a12), -cos(a12)) * 0.9675;
        float lit = step(n / 12.0 + 0.0001, uProgress + 0.0001) * step(0.5, 12.0 - n);
        float d = length(vP - sp) / (9.0 * px);
        float starCore = exp(-d * d * 4.0);
        float starSp = (exp(-abs((vP - sp).x) / (1.2*px)) + exp(-abs((vP - sp).y) / (1.2*px))) * exp(-d * 0.9) * 0.6;
        float star = (starCore + starSp) * mix(0.25, 1.0, lit);
        float glow = exp(-d * d * 0.6) * 0.5 * lit;
        vec3 col = vec3(1.0, 0.95, 0.82) * (outer * 0.55 + inner * 0.4 + tick * 0.5)
                 + vec3(1.0) * (arc * 0.95 + star)
                 + uHalo * (glow + arc * 0.5);
        float a = clamp(outer * 0.6 + inner * 0.45 + tick * 0.55 + arc + star + glow, 0.0, 1.0);
        float sh = (outer + inner + arc) * 0.18 * (1.0 - a);
        gl_FragColor = vec4(col + vec3(0.12, 0.07, 0.01) * sh, a + sh) * uAlpha;
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 30;
  let target = { progress: 0, center: null as Vec2 | null, radius: 0.1 };
  let shown = 0;
  let pos = new THREE.Vector2();
  let rad = 100;

  return {
    object3d: mesh,
    set(progress, center, radius) {
      target = { progress, center, radius };
    },
    setTint(c) {
      u.uHalo.value.copy(c);
    },
    update(_f: Frame, dt: number) {
      u.uTime.value += dt / 1000;
      const want = target.center && target.progress > 0 ? 1 : 0;
      shown += (want - shown) * Math.min(1, dt / 90);
      if (target.center) {
        const p = stage.toPx(target.center);
        const r = target.radius * stage.height;
        if (shown < 0.05) {
          pos.copy(p);
          rad = r;
        } else {
          pos.lerp(p, Math.min(1, dt / 60));
          rad += (r - rad) * Math.min(1, dt / 60);
        }
        // ease the visible progress toward the true progress
        u.uProgress.value += (target.progress - u.uProgress.value) * Math.min(1, dt / 50);
      }
      if (want === 0 && shown < 0.02) u.uProgress.value = 0;
      u.uAlpha.value = shown;
      u.uRadiusPx.value = rad;
      mesh.position.set(pos.x, pos.y, 0);
      mesh.scale.set(rad, rad, 1);
      mesh.visible = shown > 0.01;
    },
  };
}
