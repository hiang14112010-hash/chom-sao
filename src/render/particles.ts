import * as THREE from 'three';
import { GPUComputationRenderer } from 'three/examples/jsm/misc/GPUComputationRenderer.js';
import type { Frame, Vec2 } from '../types';
import { CAM_UV_GLSL, type Layer, type Stage } from './stage';
import { rng } from '../rng';

/**
 * GPU particle field. All positions are CSS pixels (y down). Each particle may have a
 * target ("home"); the target set is placed on screen by a transform (center, angle,
 * scale) so a shape can follow and spin with a hand without re-uploading targets.
 *
 * Optional release map: a screen-space texture (r = 0..1, row 0 = top of screen). A particle whose home lies
 * where the map exceeds its personal threshold is "released": it stops seeking home,
 * drifts with wind/noise and becomes visible. Used by Dissolve.
 */
export interface ParticleField extends Layer {
  capacity: number;
  count(): number;
  setCount(n: number): void;
  /** Target positions relative to the transform origin, px pairs; weight 0..1 = spring pull. */
  setTargets(rel: Float32Array | null, weight?: number): void;
  setTargetTransform(center: Vec2, angle?: number, scale?: number, spin?: number, squash?: number): void;
  /** Teleport every particle (px pairs, cycled if shorter); optional velocity pairs. */
  place(pos: Float32Array, vel?: Float32Array): void;
  setForces(f: Partial<Forces>): void;
  burst(centerPx: Vec2, speed: number): void;
  setColor(c: THREE.Color, opts?: { camMix?: number; white?: number; color2?: THREE.Color; coreRadius?: number }): void;
  setOpacity(a: number): void;
  setPointSize(px: number): void;
  setTrails(on: boolean): void;
  setReleaseMap(tex: THREE.Texture | null): void;
}

export interface Forces {
  spring: number; // 1/s² pull toward target
  damping: number; // velocity kept per 1/60 s
  wind: Vec2; // px/s²
  noise: number; // px/s² amplitude of swirling noise
  swirl: { c: Vec2; k: number } | null; // vortex around c (px)
  attract: { p: Vec2; k: number }[]; // up to 4 point attractors (px)
  hideWhenHome: boolean; // dissolve: invisible until released
}

const MAX_ATTRACT = 4;

export function createParticleField(stage: Stage, capacity = 40000, seed = 7): ParticleField {
  const side = Math.ceil(Math.sqrt(capacity));
  const N = side * side;
  const renderer = stage.renderer;
  const gpu = new GPUComputationRenderer(side, side, renderer);
  gpu.setDataType(THREE.FloatType);

  const r = rng(seed);
  const pos0 = gpu.createTexture();
  const vel0 = gpu.createTexture();
  {
    const p = pos0.image.data as unknown as Float32Array;
    for (let i = 0; i < N; i++) {
      p[i * 4] = r() * stage.width;
      p[i * 4 + 1] = r() * stage.height;
      p[i * 4 + 2] = 0; // released/visibility 0..1
      p[i * 4 + 3] = r(); // seed
    }
  }

  // target texture: xy = rel target (px), z = weight, w = has target
  const targetData = new Float32Array(N * 4);
  const targetTex = new THREE.DataTexture(targetData, side, side, THREE.RGBAFormat, THREE.FloatType);
  targetTex.needsUpdate = true;
  const blank = new THREE.DataTexture(new Float32Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  blank.needsUpdate = true;

  const common = /* glsl */ `
    uniform sampler2D tTarget;
    uniform vec2 uTCenter; uniform float uTAngle; uniform float uTScale; uniform float uTSpin; uniform float uTSquash;
    vec2 rot2(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
    // spin in the shape's own plane, foreshorten (tilt), then roll on screen
    vec2 targetPos(vec4 tg){
      vec2 q = rot2(tg.xy * uTScale, uTSpin);
      q.y *= uTSquash;
      return uTCenter + rot2(q, uTAngle);
    }
  `;

  const velShader = /* glsl */ `
    ${common}
    uniform float uDt; uniform float uTime;
    uniform float uSpring; uniform float uDamp; uniform vec2 uWind; uniform float uNoise;
    uniform vec3 uSwirl; uniform vec3 uAttract[${MAX_ATTRACT}];
    uniform vec4 uBurst;
    uniform sampler2D tRelease; uniform float uUseRelease; uniform vec2 uScreen;
    void main(){
      vec2 uv = gl_FragCoord.xy / resolution.xy;
      vec4 p = texture2D(texturePosition, uv);
      vec4 v = texture2D(textureVelocity, uv);
      vec4 tg = texture2D(tTarget, uv);
      vec2 acc = vec2(0.0);
      vec2 home = targetPos(tg);
      // with a release map: free while the map says so, otherwise fly home (even if still visible)
      float released = 1.0;
      if (uUseRelease > 0.5) released = step(0.06 + p.w * 0.9, texture2D(tRelease, home / uScreen).r);
      float seek = tg.w * tg.z * (1.0 - released * uUseRelease);
      acc += (home - p.xy) * uSpring * seek;
      float freeK = mix(1.0 - seek, released, uUseRelease);
      acc += uWind * freeK;
      float ph = p.w * 6.2831;
      acc += uNoise * freeK * vec2(sin(p.y * 0.013 + uTime * 1.3 + ph), cos(p.x * 0.011 + uTime * 1.1 + ph * 1.7));
      if (uSwirl.z != 0.0) {
        vec2 d = p.xy - uSwirl.xy; float rr = length(d) + 20.0;
        acc += uSwirl.z * (vec2(-d.y, d.x) / rr * 260.0 - d / rr * 160.0);
      }
      for (int i = 0; i < ${MAX_ATTRACT}; i++) {
        vec2 d = uAttract[i].xy - p.xy; float rr = length(d) + 30.0;
        acc += uAttract[i].z * d / (rr * rr) * 4000.0;
      }
      vec2 vel = v.xy + acc * uDt;
      vel *= pow(uDamp, uDt * 60.0);
      if (uBurst.w > 0.5) {
        vec2 d = p.xy - uBurst.xy; float l = length(d) + 0.001;
        vel += d / l * uBurst.z * (0.35 + p.w * 0.9);
      }
      gl_FragColor = vec4(vel, 0.0, 1.0);
    }
  `;

  const posShader = /* glsl */ `
    ${common}
    uniform float uDt; uniform sampler2D tRelease; uniform float uUseRelease; uniform vec2 uScreen;
    uniform float uRelaxBack;
    void main(){
      vec2 uv = gl_FragCoord.xy / resolution.xy;
      vec4 p = texture2D(texturePosition, uv);
      vec4 v = texture2D(textureVelocity, uv);
      vec4 tg = texture2D(tTarget, uv);
      float rel = p.z;
      if (uUseRelease > 0.5) {
        vec2 home = targetPos(tg);
        float e = texture2D(tRelease, vec2(home.x / uScreen.x, home.y / uScreen.y)).r;
        float want = step(0.06 + p.w * 0.9, e);
        // released particles come back home before becoming invisible again
        float atHome = 1.0 - smoothstep(4.0, 30.0, length(home - p.xy));
        float target = max(want, (1.0 - atHome) * step(0.5, rel) * uRelaxBack);
        rel += (target - rel) * min(1.0, uDt * (want > rel ? 12.0 : 3.0));
      } else rel = 1.0;
      gl_FragColor = vec4(p.xy + v.xy * uDt, rel, p.w);
    }
  `;

  const posVar = gpu.addVariable('texturePosition', posShader, pos0);
  const velVar = gpu.addVariable('textureVelocity', velShader, vel0);
  gpu.setVariableDependencies(posVar, [posVar, velVar]);
  gpu.setVariableDependencies(velVar, [posVar, velVar]);
  const tUniforms = {
    tTarget: { value: targetTex },
    uTCenter: { value: new THREE.Vector2(0, 0) },
    uTAngle: { value: 0 },
    uTScale: { value: 1 },
    uTSpin: { value: 0 },
    uTSquash: { value: 1 },
  };
  const releaseU = {
    tRelease: { value: blank as THREE.Texture },
    uUseRelease: { value: 0 },
    uScreen: { value: new THREE.Vector2(stage.width, stage.height) },
  };
  Object.assign(velVar.material.uniforms, tUniforms, releaseU, {
    uDt: { value: 0.016 },
    uTime: { value: 0 },
    uSpring: { value: 40 },
    uDamp: { value: 0.86 },
    uWind: { value: new THREE.Vector2(0, 0) },
    uNoise: { value: 0 },
    uSwirl: { value: new THREE.Vector3(0, 0, 0) },
    uAttract: { value: Array.from({ length: MAX_ATTRACT }, () => new THREE.Vector3()) },
    uBurst: { value: new THREE.Vector4() },
  });
  Object.assign(posVar.material.uniforms, tUniforms, releaseU, { uDt: { value: 0.016 }, uRelaxBack: { value: 1 } });
  const err = gpu.init();
  if (err) throw new Error(err);

  // ---- render ----
  const ref = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    ref[i * 2] = ((i % side) + 0.5) / side;
    ref[i * 2 + 1] = (Math.floor(i / side) + 0.5) / side;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  geo.setAttribute('aRef', new THREE.BufferAttribute(ref, 2));
  let active = Math.min(capacity, N);
  geo.setDrawRange(0, active);

  const renderUniforms = {
    ...stage.camUniforms,
    tPos: { value: null as THREE.Texture | null },
    tVel: { value: null as THREE.Texture | null },
    ...tUniforms,
    uColor: { value: new THREE.Color('#ffc446') },
    uColor2: { value: new THREE.Color('#ffc446') },
    uCoreR: { value: 0 },
    uCamMix: { value: 0 },
    uWhite: { value: 0.35 },
    uOpacity: { value: 1 },
    uSize: { value: 3.2 },
    uDpr: { value: renderer.getPixelRatio() },
    uScreen: releaseU.uScreen,
    uTime: { value: 0 },
    uTrail: { value: 0 },
    uHideHome: { value: 0 },
  };
  const makeMat = (trail: boolean) =>
    new THREE.ShaderMaterial({
      uniforms: renderUniforms,
      vertexShader: /* glsl */ `
        ${common}
        uniform sampler2D tPos; uniform sampler2D tVel; uniform float uSize; uniform float uDpr;
        uniform float uTime; uniform float uTrail; uniform float uHideHome; uniform vec2 uScreen;
        attribute vec2 aRef;
        uniform float uCoreR;
        varying float vVis; varying float vTw; varying vec2 vHomeUv; varying float vSpeed; varying float vTone; varying float vCore;
        void main(){
          vec4 p = texture2D(tPos, aRef);
          vec4 v = texture2D(tVel, aRef);
          vec4 tg = texture2D(tTarget, aRef);
          vec2 home = tg.w > 0.5 ? targetPos(tg) : p.xy;
          vHomeUv = home / uScreen;
          vVis = mix(1.0, p.z, uHideHome);
          vTw = 0.6 + 0.4 * sin(uTime * (2.0 + p.w * 3.0) + p.w * 40.0);
          vSpeed = length(v.xy);
          vTone = fract(p.w * 7.31);
          vCore = uCoreR > 0.0 ? 1.0 - smoothstep(0.0, uCoreR, length(tg.xy)) : 0.0;
          vec2 xy = p.xy - ${trail ? 'v.xy * 0.045' : 'vec2(0.0)'};
          gl_Position = projectionMatrix * modelViewMatrix * vec4(xy, 0.0, 1.0);
          float sz = uSize * (0.55 + p.w * 0.9) * ${trail ? '0.8' : '1.0'};
          gl_PointSize = max(1.0, sz * uDpr);
        }`,
      fragmentShader: /* glsl */ `
        ${CAM_UV_GLSL}
        uniform vec3 uColor; uniform vec3 uColor2; uniform float uCamMix; uniform float uWhite; uniform float uOpacity;
        varying float vVis; varying float vTw; varying vec2 vHomeUv; varying float vSpeed; varying float vTone; varying float vCore;
        void main(){
          vec2 q = gl_PointCoord * 2.0 - 1.0;
          float r2 = dot(q, q);
          if (r2 > 1.0) discard;
          float core = exp(-r2 * 6.0);
          vec3 tone = mix(mix(uColor, uColor2, vTone), vec3(1.0, 0.93, 0.8), vCore);
          vec3 base = mix(tone, cam(vHomeUv), uCamMix);
          vec3 col = mix(base, vec3(1.0), uWhite * core) * (0.75 + 0.5 * vTw);
          float a = core * uOpacity * vVis * ${trail ? '0.35' : '1.0'};
          gl_FragColor = vec4(col * a, a);
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
  const points = new THREE.Points(geo, makeMat(false));
  const trailPts = new THREE.Points(geo, makeMat(true));
  points.frustumCulled = false;
  trailPts.frustumCulled = false;
  points.renderOrder = 10;
  trailPts.renderOrder = 9;
  trailPts.visible = false;
  const group = new THREE.Group();
  group.add(trailPts, points);

  let pendingBurst: THREE.Vector4 | null = null;
  const vu = velVar.material.uniforms;

  const uploadTo = (variable: typeof posVar, data: Float32Array) => {
    const tex = gpu.createTexture();
    (tex.image.data as unknown as Float32Array).set(data);
    tex.needsUpdate = true;
    gpu.renderTexture(tex, variable.renderTargets[0]);
    gpu.renderTexture(tex, variable.renderTargets[1]);
    tex.dispose();
  };

  const api: ParticleField & { debug(): unknown } = {
    debug: () => ({ gpu, posVar, velVar, group, active, renderUniforms }),
    object3d: group,
    capacity: N,
    count: () => active,
    setCount(n) {
      active = Math.max(0, Math.min(N, Math.floor(n)));
      geo.setDrawRange(0, active);
    },
    setTargets(rel, weight = 1) {
      if (!rel || rel.length < 2) {
        for (let i = 0; i < N; i++) targetData[i * 4 + 3] = 0;
      } else {
        const m = rel.length / 2;
        for (let i = 0; i < N; i++) {
          const k = (i % m) * 2;
          targetData[i * 4] = rel[k];
          targetData[i * 4 + 1] = rel[k + 1];
          targetData[i * 4 + 2] = weight;
          targetData[i * 4 + 3] = 1;
        }
      }
      targetTex.needsUpdate = true;
    },
    setTargetTransform(center, angle = 0, scale = 1, spin = 0, squash = 1) {
      tUniforms.uTCenter.value.set(center.x, center.y);
      tUniforms.uTAngle.value = angle;
      tUniforms.uTScale.value = scale;
      tUniforms.uTSpin.value = spin;
      tUniforms.uTSquash.value = squash;
    },
    place(pos, vel) {
      const m = pos.length / 2;
      const rr = rng(seed + 1);
      const p = new Float32Array(N * 4);
      for (let i = 0; i < N; i++) {
        const k = (i % m) * 2;
        p[i * 4] = pos[k];
        p[i * 4 + 1] = pos[k + 1];
        p[i * 4 + 2] = 0;
        p[i * 4 + 3] = rr();
      }
      uploadTo(posVar, p);
      const v = new Float32Array(N * 4);
      if (vel) {
        const mv = vel.length / 2;
        for (let i = 0; i < N; i++) {
          v[i * 4] = vel[(i % mv) * 2];
          v[i * 4 + 1] = vel[(i % mv) * 2 + 1];
        }
      }
      uploadTo(velVar, v);
    },
    setForces(f) {
      if (f.spring != null) vu.uSpring.value = f.spring;
      if (f.damping != null) vu.uDamp.value = f.damping;
      if (f.wind) vu.uWind.value.set(f.wind.x, f.wind.y);
      if (f.noise != null) vu.uNoise.value = f.noise;
      if (f.swirl !== undefined) {
        if (f.swirl) vu.uSwirl.value.set(f.swirl.c.x, f.swirl.c.y, f.swirl.k);
        else vu.uSwirl.value.set(0, 0, 0);
      }
      if (f.attract) {
        for (let i = 0; i < MAX_ATTRACT; i++) {
          const a = f.attract[i];
          vu.uAttract.value[i].set(a?.p.x ?? 0, a?.p.y ?? 0, a?.k ?? 0);
        }
      }
      if (f.hideWhenHome != null) renderUniforms.uHideHome.value = f.hideWhenHome ? 1 : 0;
    },
    burst(c, speed) {
      pendingBurst = new THREE.Vector4(c.x, c.y, speed, 1);
    },
    setColor(c, o = {}) {
      renderUniforms.uColor.value.copy(c);
      renderUniforms.uColor2.value.copy(o.color2 ?? c);
      renderUniforms.uCoreR.value = o.coreRadius ?? 0;
      if (o.camMix != null) renderUniforms.uCamMix.value = o.camMix;
      if (o.white != null) renderUniforms.uWhite.value = o.white;
    },
    setOpacity(a) {
      renderUniforms.uOpacity.value = a;
      group.visible = a > 0.003;
    },
    setPointSize(px) {
      renderUniforms.uSize.value = px;
    },
    setTrails(on) {
      trailPts.visible = on;
    },
    setReleaseMap(tex) {
      releaseU.tRelease.value = tex ?? blank;
      releaseU.uUseRelease.value = tex ? 1 : 0;
      renderUniforms.uHideHome.value = tex ? 1 : 0;
    },
    update(_f: Frame, dt: number) {
      if (!group.visible || dt <= 0) {
        renderUniforms.tPos.value = gpu.getCurrentRenderTarget(posVar).texture;
        renderUniforms.tVel.value = gpu.getCurrentRenderTarget(velVar).texture;
        return;
      }
      const s = dt / 1000;
      releaseU.uScreen.value.set(stage.width, stage.height);
      renderUniforms.uDpr.value = renderer.getPixelRatio();
      vu.uDt.value = s;
      posVar.material.uniforms.uDt.value = s;
      vu.uTime.value += s;
      renderUniforms.uTime.value += s;
      vu.uBurst.value.set(0, 0, 0, 0);
      if (pendingBurst) {
        vu.uBurst.value.copy(pendingBurst);
        pendingBurst = null;
      }
      gpu.compute();
      renderUniforms.tPos.value = gpu.getCurrentRenderTarget(posVar).texture;
      renderUniforms.tVel.value = gpu.getCurrentRenderTarget(velVar).texture;
    },
  };
  return api;
}
