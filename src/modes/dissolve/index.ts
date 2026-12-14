import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Frame, Hand, Vec2 } from '../../types';
import { CAM_UV_GLSL, type Stage } from '../../render/stage';
import { createParticleField, type ParticleField } from '../../render/particles';
import { MODE_ACCENT } from '../../render/palette';
import { palmCenter } from '../../handMath';
import { waveVelocity } from '../../gesture/actions';
import { createErosion } from './erosion';
import type { ModeEvents, ModeLayer, SfxLike } from '../mode';
import { rng } from '../../rng';

const EW = 128;
const EH = 228;

/**
 * Dissolve: the person turns into drifting amber dust where the hand waves, all at once on
 * a fist→open burst, and flies back together on a clap (or a fist held 1 s). Where the body
 * is gone the wall behind shows through, remembered from frames where it was uncovered.
 */
export function createDissolveMode(
  stage: Stage,
  sfx: SfxLike,
  capacity = 40000,
): ModeLayer & { field: ParticleField; erosion: ReturnType<typeof createErosion>; burstNow(): void } {
  const group = new THREE.Group();
  const erosion = createErosion(EW, EH);
  const renderer = stage.renderer;

  // ---- textures ----
  // 8-bit single-channel textures: always linearly filterable, unlike float on some phones
  let maskBytes = new Uint8Array(4);
  const maskTex = new THREE.DataTexture(maskBytes, 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
  maskTex.minFilter = maskTex.magFilter = THREE.LinearFilter;
  maskTex.unpackAlignment = 1;
  const releaseData = new Uint8Array(EW * EH);
  const releaseTex = new THREE.DataTexture(releaseData, EW, EH, THREE.RedFormat, THREE.UnsignedByteType);
  releaseTex.unpackAlignment = 1;
  releaseTex.minFilter = releaseTex.magFilter = THREE.LinearFilter;
  releaseTex.needsUpdate = true;
  let mask: Frame['mask'] = null;

  // ---- background plate (what's behind the person) ----
  const plateOpts = {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
  };
  let plateA = new THREE.WebGLRenderTarget(2, 2, plateOpts);
  let plateB = new THREE.WebGLRenderTarget(2, 2, plateOpts);
  const plateMat = new THREE.ShaderMaterial({
    uniforms: { ...stage.camUniforms, tPrev: { value: null as THREE.Texture | null }, tMask: { value: maskTex }, uHasMask: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      ${CAM_UV_GLSL}
      uniform sampler2D tPrev; uniform sampler2D tMask; uniform float uHasMask;
      varying vec2 vUv;
      void main(){
        vec2 s = vec2(vUv.x, 1.0 - vUv.y);
        vec4 prev = texture2D(tPrev, vUv);
        float m = uHasMask > 0.5 ? texture2D(tMask, s).r : 1.0;
        float k = (1.0 - smoothstep(0.1, 0.3, m)) * 0.25;
        gl_FragColor = mix(prev, vec4(cam(s), 1.0), k);
      }`,
  });
  const plateQuad = new FullScreenQuad(plateMat);

  // ---- overlay: replaces eroded person pixels with the plate, burning amber edge ----
  const ou = {
    ...stage.camUniforms,
    tMask: { value: maskTex },
    tErosion: { value: releaseTex },
    tPlate: { value: plateA.texture },
    uRes: { value: new THREE.Vector2(1, 1) },
    uAlpha: { value: 0 },
    uEdge: { value: MODE_ACCENT.dissolve.clone() },
  };
  const overlayMat = new THREE.ShaderMaterial({
    uniforms: ou,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      ${CAM_UV_GLSL}
      uniform sampler2D tMask; uniform sampler2D tErosion; uniform sampler2D tPlate;
      uniform vec2 uRes; uniform float uAlpha; uniform vec3 uEdge;
      varying vec2 vUv;
      // plate is premultiplied by 'seen'; coarser mip levels spread seen wall into holes (push-pull fill)
      vec3 behind(vec2 s){
        vec2 uv = vec2(s.x, 1.0 - s.y);
        for (int l = 0; l < 9; l++) {
          vec4 p = textureLod(tPlate, uv, float(l));
          if (p.a > 0.3) return p.rgb / p.a;
        }
        return cam(s) * 0.5;
      }
      void main(){
        vec2 s = vec2(vUv.x, 1.0 - vUv.y);
        float m = smoothstep(0.35, 0.65, texture2D(tMask, s).r);
        float e = texture2D(tErosion, s).r;
        float amt = m * smoothstep(0.05, 0.55, e);
        float edge = m * smoothstep(0.02, 0.2, e) * (1.0 - smoothstep(0.2, 0.6, e));
        vec3 col = behind(s);
        float a = amt * uAlpha;
        vec3 ember = uEdge * edge * 1.6 * uAlpha;
        gl_FragColor = vec4(col * a + ember, a);
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const overlay = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), overlayMat);
  overlay.frustumCulled = false;
  overlay.renderOrder = 1;

  // ---- dust ----
  const field = createParticleField(stage, capacity, 77);
  field.setPointSize(3.0);
  field.setColor(MODE_ACCENT.dissolve, { camMix: 0.7, white: 0.3 });
  field.setForces({ spring: 26, damping: 0.9, noise: 150, wind: { x: 40, y: -55 }, swirl: null });
  let homesFor = { w: 0, h: 0 };
  function layHomes() {
    // jittered grid over the whole screen; only homes on the person ever release
    const r = rng(5);
    const n = field.capacity;
    const cols = Math.ceil(Math.sqrt((n * stage.width) / stage.height));
    const rows = Math.ceil(n / cols);
    const rel = new Float32Array(n * 2);
    // particle i takes grid slot (i·P) mod n: any prefix (lower quality = fewer particles
    // drawn) still covers the whole screen evenly
    const P = 7919;
    for (let i = 0; i < n; i++) {
      const slot = (i * P) % n;
      const c = slot % cols;
      const rr = Math.floor(slot / cols) % rows;
      rel[i * 2] = ((c + r()) / cols) * stage.width;
      rel[i * 2 + 1] = ((rr + r()) / rows) * stage.height;
    }
    field.setTargets(rel, 1);
    field.setTargetTransform({ x: 0, y: 0 }, 0, 1);
    field.place(rel);
    homesFor = { w: stage.width, h: stage.height };
  }
  field.setReleaseMap(releaseTex);
  group.add(overlay, field.object3d);

  let presence = 0;
  const prevHands = new Map<string, { h: Hand; t: number }>();
  let wind: Vec2 = { x: 40, y: -55 };

  function uploadMask(m: NonNullable<Frame['mask']>) {
    const n = m.width * m.height;
    if (maskBytes.length !== n) maskBytes = new Uint8Array(n);
    for (let k = 0; k < n; k++) maskBytes[k] = Math.max(0, Math.min(255, m.data[k] * 255));
    if (maskTex.image.width !== m.width || maskTex.image.height !== m.height) {
      maskTex.dispose();
      maskTex.image = { data: maskBytes, width: m.width, height: m.height } as any;
    } else (maskTex.image as any).data = maskBytes;
    maskTex.needsUpdate = true;
  }

  return {
    id: 'dissolve',
    object3d: group,
    field,
    erosion,
    burstNow() {
      erosion.burstFromShoulders();
    },
    setPresence(p) {
      presence = p;
      group.visible = p > 0.002 || erosion.amount() > 0;
    },
    enter(_frame, from) {
      if (from === 'membrane') {
        // the torn film's shards hit the shoulders: they start to crumble
        for (const x of [0.3, 0.5, 0.7]) erosion.wave({ x, y: 0.64 }, { x: 2.2, y: -0.4 }, 0.13);
        sfx.crackle();
      }
    },
    exit() {
      erosion.reassemble();
    },
    seedPoints() {
      // points on the person (from the mask) for the next mode to emerge from
      if (!mask) return null;
      const pts: number[] = [];
      const { width: mw, height: mh, data } = mask;
      for (let k = 0; k < data.length && pts.length < 8000; k += 3) {
        if (data[k] > 0.5) pts.push(((k % mw) + 0.5) / mw * stage.width, (Math.floor(k / mw) + 0.5) / mh * stage.height);
      }
      return pts.length ? new Float32Array(pts) : null;
    },
    update(frame: Frame, dt: number, ev: ModeEvents) {
      if (!group.visible) return;
      if (homesFor.w !== stage.width || homesFor.h !== stage.height) layHomes();
      if (frame.mask) {
        mask = frame.mask;
        uploadMask(mask);
      }
      // gestures
      if (presence > 0.5) {
        if (ev.burst) {
          erosion.burstFromShoulders();
          sfx.whoosh();
        }
        if (ev.clap || ev.fistHeld) {
          erosion.reassemble();
          sfx.chime();
        }
        for (const h of frame.fresh === false ? [] : frame.hands) {
          const prev = prevHands.get(h.side);
          if (prev && frame.t > prev.t) {
            const v = waveVelocity(prev.h, h, frame.t - prev.t);
            const before = erosion.amount();
            erosion.wave(palmCenter(h), v, 0.1);
            if (Math.hypot(v.x, v.y) > 0.6) {
              wind = { x: v.x * stage.width * 0.35, y: v.y * stage.height * 0.35 - 40 };
              if (erosion.amount() - before > 0.002) sfx.crackle();
            }
          }
          prevHands.set(h.side, { h, t: frame.t });
        }
      }
      erosion.step(dt);
      // release map = erosion × person mask
      const ed = erosion.data();
      if (mask) {
        const mw = mask.width;
        const mh = mask.height;
        for (let j = 0; j < EH; j++) {
          const my = Math.min(mh - 1, Math.floor(((j + 0.5) / EH) * mh));
          for (let i = 0; i < EW; i++) {
            const mx = Math.min(mw - 1, Math.floor(((i + 0.5) / EW) * mw));
            releaseData[j * EW + i] = mask.data[my * mw + mx] > 0.5 ? ed[j * EW + i] * 255 : 0;
          }
        }
      } else releaseData.fill(0);
      releaseTex.needsUpdate = true;

      // wind relaxes back to a gentle up-drift
      wind = { x: wind.x + (40 - wind.x) * Math.min(1, dt / 900), y: wind.y + (-55 - wind.y) * Math.min(1, dt / 900) };
      field.setForces({ wind });
      field.setOpacity(presence > 0 ? 1 : 0.999);
      field.update(frame, dt);

      // plate
      const pw = Math.max(2, Math.floor(stage.width / 2));
      const ph = Math.max(2, Math.floor(stage.height / 2));
      if (plateA.width !== pw || plateA.height !== ph) {
        plateA.setSize(pw, ph);
        plateB.setSize(pw, ph);
      }
      plateMat.uniforms.tPrev.value = plateA.texture;
      plateMat.uniforms.uHasMask.value = mask ? 1 : 0;
      const prevRT = renderer.getRenderTarget();
      renderer.setRenderTarget(plateB);
      plateQuad.render(renderer);
      renderer.setRenderTarget(prevRT);
      [plateA, plateB] = [plateB, plateA];
      ou.tPlate.value = plateA.texture;
      ou.uRes.value.set(stage.width, stage.height);
      ou.uAlpha.value = Math.max(presence, erosion.amount() > 0 ? 1 : 0);
    },
  };
}
