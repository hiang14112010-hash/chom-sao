import * as THREE from 'three';
import type { EffectId, Frame, Vec2 } from '../../types';
import type { Stage } from '../../render/stage';
import { createParticleField } from '../../render/particles';
import { MODE_ACCENT } from '../../render/palette';
import { closestTips, createBoundary, createCloseWatch } from './geometry';
import { createCloth } from './cloth';
import { EFFECTS } from './effectList';
import { EFFECTS_GLSL } from './effects';
import type { ModeEvents, ModeLayer, SfxLike } from '../mode';

const N = 24;
const RIPPLE_MS = 600;

export function createMembraneMode(
  stage: Stage,
  sfx: SfxLike,
  opts: { initialEffect?: EffectId } = {},
): ModeLayer & { effect(): EffectId; tearNow(): void; filmPoints(): Float32Array | null } {
  const group = new THREE.Group();
  const boundary = createBoundary();
  const cloth = createCloth(N);
  const shards = createParticleField(stage, 6400, 53);
  shards.setOpacity(0);
  shards.setPointSize(3.2);
  shards.setColor(MODE_ACCENT.membrane, { camMix: 0.65, white: 0.5 });

  // ---- film mesh ----
  const positions = new Float32Array(N * N * 3);
  const ring = new Float32Array(N * N);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) ring[i * N + j] = i / (N - 1);
  const idx: number[] = [];
  for (let i = 0; i < N - 1; i++) {
    for (let j = 0; j < N; j++) {
      const a = i * N + j;
      const b = i * N + ((j + 1) % N);
      const c = (i + 1) * N + j;
      const d = (i + 1) * N + ((j + 1) % N);
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aRing', new THREE.BufferAttribute(ring, 1));
  geo.setIndex(idx);

  const startIdx = Math.max(0, EFFECTS.indexOf(opts.initialEffect ?? 'holo'));
  const u = {
    ...stage.camUniforms,
    uRes: { value: new THREE.Vector2(stage.width, stage.height) },
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uEnergy: { value: 0 },
    uEffect: { value: startIdx },
    uPrev: { value: startIdx },
    uSwitch: { value: 1 },
    uRipple: { value: new THREE.Vector2(0, 0) },
    uRippleMax: { value: 400 },
    uAlpha: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */ `
      attribute float aRing; varying float vRing; varying vec2 vPx;
      void main(){ vRing = aRing; vPx = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      ${EFFECTS_GLSL}
      uniform float uEffect; uniform float uPrev; uniform float uSwitch; uniform vec2 uRipple; uniform float uRippleMax;
      uniform float uAlpha;
      varying float vRing; varying vec2 vPx;
      void main(){
        vec2 s = vPx / uRes;
        float rr = length(vPx - uRipple);
        float front = uSwitch * uRippleMax;
        float useNew = step(rr, front);
        vec3 c = useNew > 0.5 ? effect(uEffect, s) : effect(uPrev, s);
        // ripple crest: a bright refracting ring at the switch front
        float crest = (1.0 - smoothstep(0.0, 18.0, abs(rr - front))) * (1.0 - uSwitch);
        c += crest * 0.6;
        // soap-film rim: iridescent bands near the edge, shimmering with movement
        float edge = smoothstep(0.72, 1.0, vRing);
        float thick = vRing * 3.0 + uTime * 0.35 + uEnergy * 0.004;
        vec3 film = 0.5 + 0.5 * cos(6.2831 * (thick + vec3(0.0, 0.33, 0.67)));
        c = mix(c, c * 0.55 + film * 0.75, edge * 0.85);
        float rim = smoothstep(0.93, 1.0, vRing);
        c += rim * 0.35;
        float a = uAlpha * (1.0 - smoothstep(0.985, 1.0, vRing) * 0.6);
        gl_FragColor = vec4(c * a, a);
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const film = new THREE.Mesh(geo, mat);
  film.frustumCulled = false;
  film.renderOrder = 5;
  group.add(film, shards.object3d);

  let presence = 0;
  let filmShown = 0;
  let current = startIdx;
  let switchT = 1;
  const closeWatch = createCloseWatch();
  let lastKind: 'none' | 'one' | 'two' = 'none';
  let shardsT = -1;

  /** Close the film: it rushes toward `toward` (px; default its own center) and breaks into sparkles. */
  function tear(toward?: { x: number; y: number }) {
    const p = cloth.positions();
    const pos = new Float32Array(p.length);
    pos.set(p);
    let cx = 0;
    let cy = 0;
    for (let k = 0; k < p.length; k += 2) {
      cx += p[k];
      cy += p[k + 1];
    }
    cx /= p.length / 2;
    cy /= p.length / 2;
    const tx = toward?.x ?? cx;
    const ty = toward?.y ?? cy;
    const vel = new Float32Array(p.length);
    for (let k = 0; k < p.length; k += 2) {
      // rush toward the touch point, with a little sideways scatter so it sparkles
      vel[k] = (tx - p[k]) * 3.2 + ((k * 7919) % 97 - 48) * 1.6;
      vel[k + 1] = (ty - p[k + 1]) * 3.2 + ((k * 104729) % 89 - 44) * 1.6;
    }
    shards.setTargets(null);
    shards.place(pos, vel);
    shards.setForces({ damping: 0.94, wind: { x: 0, y: 40 }, noise: 160, swirl: null, spring: 0 });
    shards.setOpacity(1);
    shardsT = 0;
    boundary.tear();
    closeWatch.reset();
    filmShown = 0;
    cloth.reset();
    sfx.tear();
  }

  return {
    id: 'membrane',
    object3d: group,
    effect: () => EFFECTS[current],
    tearNow: () => tear(),
    filmPoints: () => (filmShown > 0.2 ? cloth.positions() : null),
    setPresence(p) {
      presence = p;
      group.visible = p > 0.002 || shardsT >= 0;
    },
    exit() {
      if (filmShown > 0.2) tear();
    },
    seedPoints() {
      const p = cloth.positions();
      return filmShown > 0.2 || shardsT >= 0 ? new Float32Array(p) : null;
    },
    update(frame: Frame, dt: number, ev: ModeEvents) {
      u.uTime.value += dt / 1000;
      u.uRes.value.set(stage.width, stage.height);
      u.uRippleMax.value = Math.hypot(stage.width, stage.height);
      // shards live on even after the mode is left
      if (shardsT >= 0) {
        shardsT += dt;
        shards.setOpacity(Math.max(0, 1 - shardsT / 1400));
        if (shardsT > 1400) shardsT = -1;
      }
      shards.update(frame, dt);
      if (presence <= 0.002) {
        u.uAlpha.value = 0;
        return;
      }
      const b = boundary.update(frame.hands);
      if (b.kind !== 'none') {
        const px: Vec2[] = b.pts.map((p) => ({ x: p.x * stage.width, y: p.y * stage.height }));
        if (lastKind === 'none') cloth.reset();
        cloth.pin(px);
        filmShown += (1 - filmShown) * Math.min(1, dt / 140);
        const closest = b.kind === 'two' && frame.hands.length >= 2 ? closestTips(frame.hands[0], frame.hands[1]) : 1;
        if (closeWatch.update(b.kind, closest)) {
          const [ha, hb] = frame.hands;
          const touch = { x: ((ha.lm[8].x + hb.lm[8].x) / 2) * stage.width, y: ((ha.lm[8].y + hb.lm[8].y) / 2) * stage.height };
          tear(touch);
        }
      } else {
        filmShown += (0 - filmShown) * Math.min(1, dt / 160);
        closeWatch.update('none', 1);
      }
      lastKind = b.kind;
      cloth.step(dt);

      if (ev.tap && filmShown > 0.3) {
        u.uPrev.value = current;
        current = (current + 1) % EFFECTS.length;
        u.uEffect.value = current;
        switchT = 0;
        u.uRipple.value.set(ev.tap.at.x * stage.width, ev.tap.at.y * stage.height);
        sfx.chime();
      }
      if (switchT < 1) switchT = Math.min(1, switchT + dt / RIPPLE_MS);
      u.uSwitch.value = 1 - Math.pow(1 - switchT, 3);

      const p = cloth.positions();
      let cx = 0;
      let cy = 0;
      for (let k = 0; k < N * N; k++) {
        positions[k * 3] = p[k * 2];
        positions[k * 3 + 1] = p[k * 2 + 1];
        cx += p[k * 2];
        cy += p[k * 2 + 1];
      }
      geo.attributes.position.needsUpdate = true;
      u.uCenter.value.set(cx / (N * N) / stage.width, cy / (N * N) / stage.height);
      u.uEnergy.value = cloth.energy();
      u.uAlpha.value = filmShown * presence;
      film.visible = u.uAlpha.value > 0.002;
    },
  };
}
