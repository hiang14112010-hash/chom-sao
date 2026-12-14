import * as THREE from 'three';
import type { Frame, Hand, Vec2 } from '../../types';
import { CAM_UV_GLSL, type Stage } from '../../render/stage';
import { createDimmer, createSky, createStarfield, glowSprite } from '../../render/space';
import { handSize, palmCenter } from '../../handMath';
import { palmTilt } from './shape';
import { createAccretionDisk, createGalaxy3D } from './galaxy3d';
import type { ModeEvents, ModeLayer, SfxLike } from '../mode';

type GState = 'galaxy' | 'collapsing' | 'blackhole' | 'bang';
const COLLAPSE_MS = 650;
const BANG_MS = 900;
const REGROW_MS = 1500;
const FOV = 38;
const DIST = 9; // galaxy distance from the camera (world units)
const DIM = 0.8;

/**
 * Galaxy: a cinematic spiral galaxy floats on the open palm, tilting with the hand. A fist
 * collapses it into a black hole (accretion disk with Doppler-bright side, bent light);
 * bursting the fist open sets off a Big Bang and a new galaxy forms.
 */
export function createGalaxyMode(stage: Stage, sfx: SfxLike, count = 60000) {
  // ---- backdrop pass: darkened camera + Milky Way + stars ----
  const backdrop = new THREE.Scene();
  const skyCam = new THREE.PerspectiveCamera(80, 1, 0.1, 200);
  const dimmer = createDimmer();
  const sky = createSky();
  const stars = createStarfield();
  backdrop.add(dimmer.mesh, sky.mesh, stars.points);

  // ---- galaxy pass ----
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
  const galaxy = createGalaxy3D(count);
  const disk = createAccretionDisk();
  const mount = new THREE.Group(); // positioned on the palm, tilted with it
  const spinner = new THREE.Group(); // spins in the disk plane
  spinner.add(galaxy.group, disk.points);
  mount.add(spinner);
  const flash = glowSprite('#ffffff', 4, 0);
  mount.add(flash);
  scene.add(mount);

  // gravitational lens: full-screen, drawn first in this pass, samples the (darkened) camera
  const lu = {
    ...stage.camUniforms,
    uC: { value: new THREE.Vector2(0.5, 0.5) },
    uK: { value: 0 },
    uRh: { value: 0.03 },
    uAspect: { value: 0.46 },
    uTime: { value: 0 },
    uAlpha: { value: 0 },
    uDim: { value: DIM },
  };
  const lens = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: lu,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        ${CAM_UV_GLSL}
        uniform vec2 uC; uniform float uK; uniform float uRh; uniform float uAspect; uniform float uTime; uniform float uAlpha; uniform float uDim;
        varying vec2 vUv;
        void main(){
          vec2 s = vec2(vUv.x, 1.0 - vUv.y);
          vec2 d = (s - uC) * vec2(uAspect, 1.0);
          float r = length(d);
          vec2 bend = d / (r * r + 0.0025) * uK;
          vec2 q = s - bend / vec2(uAspect, 1.0);
          vec3 col = cam(clamp(q, 0.001, 0.999)) * (1.0 - uDim) * 1.4;
          float ring = exp(-pow((r - uRh * 1.3) / (uRh * 0.1), 2.0));
          float swirl = 0.65 + 0.35 * sin(atan(d.y, d.x) * 3.0 - uTime * 6.0);
          col += vec3(1.0, 0.85, 0.6) * ring * 1.3 * swirl;
          col *= smoothstep(uRh * 0.95, uRh * 1.1, r);
          float influence = 1.0 - smoothstep(uRh * 2.5, uRh * 10.0, r);
          float a = uAlpha * max(influence, 0.0);
          gl_FragColor = vec4(col * a, a);
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  lens.frustumCulled = false;
  lens.renderOrder = -50;
  scene.add(lens);

  let presence = 0;
  stage.addPass(backdrop, skyCam, () => presence > 0.002);
  stage.addPass(scene, camera, () => presence > 0.002);

  let state: GState = 'galaxy';
  let stateT = 0;
  let t = 0;
  let spin = 0;
  let scale = 0.2;
  let center: Vec2 = { x: stage.width * 0.5, y: stage.height * 0.6 };
  let radiusPx = 140;
  let squash = 1;
  let roll = 0;
  let seen = 0;

  const setState = (s: GState) => {
    state = s;
    stateT = 0;
  };

  function frameCamera() {
    camera.aspect = skyCam.aspect = stage.width / stage.height;
    camera.updateProjectionMatrix();
    skyCam.updateProjectionMatrix();
  }

  function worldAt(px: Vec2, dist: number) {
    const ndc = new THREE.Vector3((px.x / stage.width) * 2 - 1, -(px.y / stage.height) * 2 + 1, 0.5).unproject(camera);
    return camera.position.clone().add(ndc.sub(camera.position).normalize().multiplyScalar(dist));
  }
  const pxPerUnitAt = (dist: number) => stage.height / (2 * dist * Math.tan(THREE.MathUtils.degToRad(FOV) / 2));

  const api: ModeLayer & { state(): GState; targetsOn(): boolean; setCount(n: number): void } = {
    id: 'galaxy',
    object3d: new THREE.Group(),
    state: () => state,
    targetsOn: () => state === 'galaxy' || state === 'collapsing' || state === 'blackhole',
    setCount: (n) => galaxy.setCount(n),
    setPresence(p) {
      presence = p;
      dimmer.uniforms.uAmount.value = DIM * p;
      sky.uniforms.uAlpha.value = p;
      stars.uniforms.uAlpha.value = p;
    },
    enter() {
      setState('galaxy');
      scale = 0.15;
      galaxy.uniforms.uExpand.value = 0;
      galaxy.uniforms.uCollapse.value = 0;
    },
    exit() {
      setState('bang');
      sfx.whoosh();
    },
    update(frame: Frame, dt: number, ev: ModeEvents) {
      if (presence <= 0.002) return;
      t += dt / 1000;
      stateT += dt;
      frameCamera();
      stars.uniforms.uTime.value = t;
      stars.uniforms.uDpr.value = stage.renderer.getPixelRatio();
      galaxy.uniforms.uTime.value = t;
      disk.uniforms.uTime.value = t;
      lu.uTime.value = t;

      const hand: Hand | undefined = frame.hands.find((h) => h.label !== 'None') ?? frame.hands[0];
      if (hand) {
        seen = Math.min(1, seen + dt / 200);
        const pc = palmCenter(hand);
        const k = Math.min(1, dt / 70);
        center = { x: center.x + (pc.x * stage.width - center.x) * k, y: center.y + (pc.y * stage.height - center.y) * k };
        radiusPx += (handSize(hand) * stage.height * 2.1 - radiusPx) * k;
        const tl = palmTilt(hand);
        squash += (tl.squash - squash) * k;
        let dr = tl.roll - roll;
        while (dr > Math.PI) dr -= Math.PI * 2;
        while (dr < -Math.PI) dr += Math.PI * 2;
        roll += dr * k;
      } else seen = Math.max(0, seen - dt / 700);

      // state machine
      const fist = hand?.label === 'Closed_Fist';
      if (presence > 0.5) {
        if (state === 'galaxy' && fist) {
          setState('collapsing');
          sfx.whoosh();
        } else if ((state === 'collapsing' || state === 'blackhole') && ev.burst) {
          setState('bang');
          sfx.crackle();
        } else if (state === 'collapsing' && stateT >= COLLAPSE_MS) setState('blackhole');
        else if ((state === 'collapsing' || state === 'blackhole') && hand?.label === 'Open_Palm' && stateT > 400) setState('galaxy');
      }
      if (state === 'bang' && stateT >= BANG_MS) {
        setState('galaxy');
        scale = 0.1;
      }

      // drive the look
      const u = galaxy.uniforms;
      let collapse = 0;
      let expand = 0;
      let diskA = 0;
      let lensK = 0;
      let flashA = 0;
      if (state === 'collapsing') {
        const k = Math.min(1, stateT / COLLAPSE_MS);
        collapse = k * k;
        diskA = k;
        lensK = k * 0.01;
      } else if (state === 'blackhole') {
        collapse = 1;
        diskA = 1;
        lensK = 0.01 + Math.min(1, stateT / 500) * 0.008;
      } else if (state === 'bang') {
        const k = Math.min(1, stateT / BANG_MS);
        expand = 1 - Math.pow(1 - k, 2);
        collapse = Math.max(0, 1 - k * 4) * u.uCollapse.value;
        flashA = Math.max(0, 1 - k * 2.5);
      } else {
        // a freshly formed galaxy settles: stars fall back in from the expansion
        expand = Math.max(0, u.uExpand.value - dt / REGROW_MS);
      }
      u.uCollapse.value += (collapse - u.uCollapse.value) * Math.min(1, dt / 90);
      u.uExpand.value = expand;
      disk.uniforms.uAlpha.value += (diskA * presence - disk.uniforms.uAlpha.value) * Math.min(1, dt / 120);
      galaxy.setGlow((1 - u.uCollapse.value) * presence);
      (flash.material as THREE.SpriteMaterial).opacity = flashA * presence;
      flash.scale.setScalar(4 + (1 - flashA) * 6);

      scale += (1 - scale) * Math.min(1, dt / (REGROW_MS / 3));
      spin += dt * 0.00012 * (1 + u.uCollapse.value * 8);

      // place on the palm
      const w = worldAt(center, DIST);
      mount.position.copy(w);
      mount.scale.setScalar((radiusPx / pxPerUnitAt(DIST)) * scale);
      const incl = Math.acos(Math.max(0.28, Math.min(1, squash)));
      mount.rotation.set(Math.PI / 2 - incl, 0, -roll, 'ZXY');
      spinner.rotation.y = spin;
      const pxScale = pxPerUnitAt(1);
      u.uScalePx.value = pxScale * stage.renderer.getPixelRatio() * (radiusPx / pxPerUnitAt(DIST)) * scale;
      disk.uniforms.uScalePx.value = u.uScalePx.value;
      // as it collapses the galaxy's light drains into the hole; the disk and lens take over
      u.uAlpha.value = presence * Math.max(seen, 0.2) * (1 - u.uCollapse.value * 0.92);

      lu.uK.value += (lensK - lu.uK.value) * Math.min(1, dt / 120);
      lu.uC.value.set(center.x / stage.width, center.y / stage.height);
      lu.uAspect.value = stage.width / stage.height;
      lu.uRh.value = (radiusPx / stage.height) * 0.1 * Math.min(1, lu.uK.value / 0.01);
      lu.uDim.value = DIM * presence;
      lu.uAlpha.value = presence * Math.min(1, lu.uK.value / 0.003);
      lens.visible = lu.uAlpha.value > 0.003;
    },
  };
  return api;
}
