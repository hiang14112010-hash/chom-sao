import * as THREE from 'three';
import type { Frame, Hand, Vec2 } from '../../types';
import { CAM_UV_GLSL, type Stage } from '../../render/stage';
import { createParticleField, type ParticleField } from '../../render/particles';
import { handSize, palmCenter } from '../../handMath';
import { galaxyTargets, palmTilt, SPIN } from './shape';
import type { ModeEvents, ModeLayer, SfxLike } from '../mode';

type GState = 'galaxy' | 'collapsing' | 'blackhole' | 'bang';
const COLLAPSE_MS = 600;
const BANG_MS = 900;
const REGROW_MS = 1500;
const INDIGO = new THREE.Color('#6b4dff');
const BLUE = new THREE.Color('#4fa8ff');

/**
 * Galaxy: a spiral galaxy turns on the open palm. A fist collapses it into a black hole that
 * bends the camera image around the hand; bursting the fist open sets off a Big Bang and a
 * new galaxy grows back.
 */
export function createGalaxyMode(
  stage: Stage,
  sfx: SfxLike,
  capacity = 40000,
): ModeLayer & { field: ParticleField; state(): GState; targetsOn(): boolean } {
  const group = new THREE.Group();
  const field = createParticleField(stage, capacity, 19);
  const UNIT = 100; // targets are laid out at radius 100 px, scaled by the transform
  field.setTargets(galaxyTargets(field.capacity, { x: 0, y: 0 }, UNIT, 0, 0), 1);
  field.setColor(INDIGO, { color2: BLUE, coreRadius: 14, camMix: 0, white: 0.45 });
  field.setPointSize(2.8);
  field.setForces({ spring: 55, damping: 0.86, noise: 0, wind: { x: 0, y: 0 }, swirl: null });
  field.setTrails(true);

  // ---- black hole lens: a full-screen pass that bends the camera around the fist ----
  const lu = {
    ...stage.camUniforms,
    uC: { value: new THREE.Vector2(0.5, 0.5) },
    uK: { value: 0 },
    uRh: { value: 0.03 },
    uAspect: { value: 0.46 },
    uTime: { value: 0 },
    uAlpha: { value: 0 },
  };
  const lensMat = new THREE.ShaderMaterial({
    uniforms: lu,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      ${CAM_UV_GLSL}
      uniform vec2 uC; uniform float uK; uniform float uRh; uniform float uAspect; uniform float uTime; uniform float uAlpha;
      varying vec2 vUv;
      void main(){
        vec2 s = vec2(vUv.x, 1.0 - vUv.y);
        vec2 d = (s - uC) * vec2(uAspect, 1.0);
        float r = length(d);
        // gravitational lensing: pull the sampled point toward the hole
        vec2 bend = d / (r * r + 0.0025) * uK;
        vec2 q = s - bend / vec2(uAspect, 1.0);
        vec3 col = cam(clamp(q, 0.001, 0.999));
        // photon ring + event horizon
        float ring = exp(-pow((r - uRh * 1.25) / (uRh * 0.12), 2.0));
        float swirl = 0.6 + 0.4 * sin(atan(d.y, d.x) * 3.0 - uTime * 6.0);
        col += vec3(0.55, 0.75, 1.0) * ring * 1.4 * swirl;
        col *= smoothstep(uRh * 0.95, uRh * 1.12, r);
        float influence = 1.0 - smoothstep(uRh * 2.0, uRh * 9.0, r);
        float a = uAlpha * max(influence, 0.0);
        gl_FragColor = vec4(col * a, a);
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lensMat);
  lens.frustumCulled = false;
  lens.renderOrder = 2;
  group.add(lens, field.object3d);

  let presence = 0;
  let state: GState = 'galaxy';
  let stateT = 0;
  let spin = 0;
  let scale = 1;
  let squash = 1;
  let roll = 0;
  let center: Vec2 = { x: stage.width * 0.5, y: stage.height * 0.6 };
  let radiusPx = 120;
  let handSeen = 0;
  let lastHand: Hand | null = null;
  let placed = false;
  let targetsOn = true;
  const restoreGalaxy = () => {
    field.setTargets(galaxyTargets(field.capacity, { x: 0, y: 0 }, UNIT, 0, 0), 1);
    field.setForces({ noise: 0, damping: 0.86, spring: 55 });
    targetsOn = true;
  };

  const setState = (s: GState) => {
    state = s;
    stateT = 0;
  };

  return {
    id: 'galaxy',
    object3d: group,
    field,
    state: () => state,
    targetsOn: () => targetsOn,
    setPresence(p) {
      presence = p;
      group.visible = p > 0.002;
    },
    enter(_frame, _from, seed) {
      // always start from a real spiral, even if the last exit's Big Bang never finished
      restoreGalaxy();
      setState('galaxy');
      scale = 0.15;
      if (seed && seed.length >= 2) {
        // stars rise out of whatever the last mode left behind and swirl into the palm
        const vel = new Float32Array(seed.length);
        for (let i = 0; i < seed.length; i += 2) {
          const dx = seed[i] - center.x;
          const dy = seed[i + 1] - center.y;
          vel[i] = -dy * 1.6;
          vel[i + 1] = dx * 1.6;
        }
        field.place(seed, vel);
        placed = true;
      }
    },
    exit() {
      // the galaxy goes out with a Big Bang
      field.burst(center, 900);
      field.setTargets(null);
      targetsOn = false;
      field.setForces({ noise: 90, damping: 0.975, spring: 0 });
      setState('bang');
    },
    update(frame: Frame, dt: number, ev: ModeEvents) {
      if (!group.visible) return;
      stateT += dt;
      lu.uTime.value += dt / 1000;
      const hand = frame.hands.find((h) => h.label !== 'None') ?? frame.hands[0];
      if (hand) {
        lastHand = hand;
        handSeen = Math.min(1, handSeen + dt / 200);
        const pc = palmCenter(hand);
        const target = { x: pc.x * stage.width, y: pc.y * stage.height };
        const k = Math.min(1, dt / 70);
        center = { x: center.x + (target.x - center.x) * k, y: center.y + (target.y - center.y) * k };
        radiusPx += (handSize(hand) * stage.height * 1.5 - radiusPx) * k;
        const tl = palmTilt(hand);
        squash += (tl.squash - squash) * k;
        let dr = tl.roll - roll;
        while (dr > Math.PI) dr -= Math.PI * 2;
        while (dr < -Math.PI) dr += Math.PI * 2;
        roll += dr * k;
      } else handSeen = Math.max(0, handSeen - dt / 600);
      if (!placed) {
        const start = new Float32Array([center.x, center.y]);
        field.place(start);
        placed = true;
      }

      const fist = hand?.label === 'Closed_Fist';
      if (presence > 0.5) {
        if (state === 'galaxy' && fist) {
          setState('collapsing');
          sfx.whoosh();
        } else if ((state === 'collapsing' || state === 'blackhole') && ev.burst) {
          setState('bang');
          field.burst(center, 950);
          field.setTargets(null);
      targetsOn = false;
          field.setForces({ noise: 90, damping: 0.975, spring: 0 });
          sfx.crackle();
        } else if (state === 'collapsing' && stateT >= COLLAPSE_MS) setState('blackhole');
        else if ((state === 'collapsing' || state === 'blackhole') && hand && hand.label === 'Open_Palm' && stateT > 400) {
          // opened gently (no burst): let it unfurl back
          setState('galaxy');
        }
      }
      if (state === 'bang' && stateT >= BANG_MS) {
        restoreGalaxy();
        scale = 0.1;
        setState('galaxy');
      }

      // shape parameters per state
      let spinRate = SPIN;
      let targetScale = 1;
      let lensK = 0;
      if (state === 'galaxy') targetScale = 1;
      if (state === 'collapsing') {
        const k = Math.min(1, stateT / COLLAPSE_MS);
        targetScale = 1 - k * 0.72;
        spinRate = SPIN * (1 + k * 7);
        lensK = k * 0.008;
      }
      if (state === 'blackhole') {
        targetScale = 0.28;
        spinRate = SPIN * 9;
        lensK = 0.008 + Math.min(1, stateT / 500) * 0.01;
      }
      const growRate = state === 'galaxy' ? dt / (REGROW_MS / 3) : dt / 120;
      scale += (targetScale - scale) * Math.min(1, growRate);
      spin += spinRate * dt;
      const squashNow = state === 'blackhole' || state === 'collapsing' ? Math.min(squash, 0.32) : squash;
      field.setTargetTransform(center, roll, (radiusPx / UNIT) * scale, spin, squashNow);
      if (state === 'blackhole' || state === 'collapsing') field.setColor(BLUE, { color2: new THREE.Color('#bfe0ff'), coreRadius: 0, camMix: 0, white: 0.6 });
      else field.setColor(INDIGO, { color2: BLUE, coreRadius: 14, camMix: 0, white: 0.45 });

      lu.uK.value += (lensK - lu.uK.value) * Math.min(1, dt / 120);
      lu.uC.value.set(center.x / stage.width, center.y / stage.height);
      lu.uAspect.value = stage.width / stage.height;
      lu.uRh.value = ((radiusPx / stage.height) * 0.27) * Math.min(1, lu.uK.value / 0.008);
      lu.uAlpha.value = presence * Math.min(1, lu.uK.value / 0.002);
      lens.visible = lu.uAlpha.value > 0.003;

      const visible = presence * (state === 'bang' ? 1 : Math.max(handSeen, lastHand ? 0.15 : 0));
      field.setOpacity(visible);
      field.update(frame, dt);
    },
  };
}
