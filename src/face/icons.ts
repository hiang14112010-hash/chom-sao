import * as THREE from 'three';
import type { Frame, ModeId } from '../types';
import type { Layer, Stage } from '../render/stage';
import { STAR_GLSL } from '../render/palette';
import { tex } from '../render/space';
import { createFacePresence, faceAnchors } from './anchors';
import { rng } from '../rng';

const PREMULT = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;

/** A mini planet drawn as a lit sphere on a quad, sampling an equirectangular map. */
function miniPlanet(map: string, ringed = false) {
  const u = { uMap: { value: tex(map) }, uSpin: { value: 0 }, uAlpha: { value: 0 }, uRing: { value: ringed ? 1 : 0 } };
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uSpin; uniform float uAlpha; uniform float uRing;
        varying vec2 vP;
        void main(){
          vec2 p = vP * (uRing > 0.5 ? 2.0 : 1.0);
          float r2 = dot(p, p);
          vec4 o = vec4(0.0);
          if (r2 < 1.0) {
            float z = sqrt(1.0 - r2);
            vec3 n = vec3(p.x, -p.y, z);
            float lon = atan(n.x, n.z) + uSpin;
            float lat = asin(clamp(n.y, -1.0, 1.0));
            vec3 c = texture2D(uMap, vec2(lon / 6.2831853 + 0.5, lat / 3.14159265 + 0.5)).rgb;
            float light = clamp(dot(n, normalize(vec3(-0.5, 0.5, 0.75))), 0.0, 1.0) * 1.1 + 0.12;
            float edge = smoothstep(1.0, 0.94, r2);
            o = vec4(c * light, 1.0) * edge;
          }
          if (uRing > 0.5) {
            // flat ring: an ellipse band around the disc
            vec2 q = vec2(p.x, p.y / 0.32);
            float rr = length(q);
            float band = smoothstep(1.25, 1.32, rr) * (1.0 - smoothstep(1.85, 1.95, rr));
            bool behind = p.y < 0.0 && r2 < 1.0;
            if (!behind && band > 0.0) o = mix(o, vec4(vec3(0.85, 0.78, 0.62) * band, band), band * 0.85);
          }
          gl_FragColor = o * uAlpha;
        }`,
      ...PREMULT,
    }),
  );
  m.frustumCulled = false;
  return { mesh: m, uniforms: u };
}

/**
 * Face icons per mode, drawn in the recorded canvas and anchored to the head:
 * membrane = iridescent visor across the eyes; solar = three mini planets circling the crown;
 * galaxy = twinkling star freckles on the cheeks, a forehead constellation and shooting stars.
 */
export function createFaceIcons(stage: Stage): Layer & { setMode(mode: ModeId, weights: Record<ModeId, number>): void } {
  const group = new THREE.Group();
  const presence = createFacePresence();
  let weights: Record<ModeId, number> = { membrane: 1, solar: 0, galaxy: 0 };
  let t = 0;

  // ---- membrane: visor ----
  const vu = { uTime: { value: 0 }, uAlpha: { value: 0 } };
  const visor = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms: vu,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uAlpha; varying vec2 vUv;
        void main(){
          vec2 p = vUv * 2.0 - 1.0;
          // rounded band, slightly narrower in the middle (over the nose)
          float h = 0.75 - 0.25 * exp(-p.x * p.x * 18.0) * step(0.0, p.y);
          float shape = (1.0 - smoothstep(h - 0.12, h, abs(p.y))) * (1.0 - smoothstep(0.86, 1.0, abs(p.x)));
          float film = vUv.x * 2.2 + vUv.y * 0.8 + uTime * 0.25;
          vec3 irid = 0.5 + 0.5 * cos(6.2831 * (film + vec3(0.0, 0.33, 0.67)));
          float rim = shape * (1.0 - smoothstep(0.0, 0.14, h - abs(p.y)));
          float sheen = pow(max(0.0, 1.0 - abs(p.y + 0.35 - p.x * 0.2) * 5.0), 3.0) * 0.6;
          vec3 c = irid * 0.55 + vec3(1.0) * (rim * 0.6 + sheen);
          float a = shape * (0.4 + rim * 0.5) * uAlpha;
          gl_FragColor = vec4(c * a, a);
        }`,
      ...PREMULT,
    }),
  );
  visor.frustumCulled = false;
  group.add(visor);

  // ---- solar: crown of mini planets on an orbit ring ----
  const ringU = { uAlpha: { value: 0 } };
  const orbit = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms: ringU,
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uAlpha; varying vec2 vP; void main(){ float r = length(vP); float l = (1.0 - smoothstep(0.0, 0.025, abs(r - 0.96))); vec3 c = vec3(1.0, 0.9, 0.7); float a = l * 0.55 * uAlpha; gl_FragColor = vec4(c * a, a); }`,
      ...PREMULT,
    }),
  );
  orbit.frustumCulled = false;
  const minis = [miniPlanet('earth_day.webp'), miniPlanet('saturn.webp', true), miniPlanet('mars.webp')];
  group.add(orbit, ...minis.map((m) => m.mesh));

  // ---- galaxy: freckles + forehead constellation + shooting star ----
  const r = rng(77);
  const FRECKLES = 7;
  const freckleOffsets = Array.from({ length: FRECKLES * 2 }, () => ({ x: (r() - 0.5) * 1.1, y: (r() - 0.5) * 0.7, s: 0.5 + r() * 0.9 }));
  const constellation = [
    { x: -0.55, y: -0.15 }, { x: -0.2, y: -0.35 }, { x: 0.1, y: -0.2 }, { x: 0.35, y: -0.42 }, { x: 0.6, y: -0.25 },
  ];
  const NSTAR = FRECKLES * 2 + constellation.length;
  const sPos = new Float32Array(NSTAR * 3);
  const sSize = new Float32Array(NSTAR);
  const sSeed = new Float32Array(NSTAR).map(() => r());
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sg.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  sg.setAttribute('aSeed', new THREE.BufferAttribute(sSeed, 1));
  const starU = { uTime: { value: 0 }, uAlpha: { value: 0 }, uDpr: { value: 2 }, uHalo: { value: new THREE.Color('#8fa8ff') } };
  const stars = new THREE.Points(
    sg,
    new THREE.ShaderMaterial({
      uniforms: starU,
      vertexShader: `attribute float aSize; attribute float aSeed; uniform float uTime; uniform float uDpr; varying float vTw;
        void main(){ vTw = 0.5 + 0.5 * sin(uTime * (2.0 + aSeed * 4.0) + aSeed * 30.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uDpr * (0.75 + 0.35 * vTw); }`,
      fragmentShader: `${STAR_GLSL} uniform vec3 uHalo; uniform float uAlpha; varying float vTw;
        void main(){ vec4 c = starSprite(gl_PointCoord * 2.0 - 1.0, uHalo, vTw); gl_FragColor = c * uAlpha; }`,
      ...PREMULT,
    }),
  );
  stars.frustumCulled = false;
  const linePos = new Float32Array((constellation.length - 1) * 2 * 3);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: '#c8d4ff', transparent: true, opacity: 0, depthTest: false });
  const lines = new THREE.LineSegments(lg, lineMat);
  lines.frustumCulled = false;
  const shootU = { uAlpha: { value: 0 } };
  const shoot = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms: shootU,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uAlpha; varying vec2 vUv; void main(){ float head = smoothstep(0.0, 1.0, vUv.x); float w = exp(-pow((vUv.y - 0.5) * 9.0, 2.0)); float a = pow(head, 3.0) * w * uAlpha; gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * a, a); }`,
      ...PREMULT,
    }),
  );
  shoot.frustumCulled = false;
  group.add(lines, stars, shoot);
  [visor, orbit, stars, lines, shoot, ...minis.map((m) => m.mesh)].forEach((o) => (o.renderOrder = 25));

  const px = (v: { x: number; y: number }) => ({ x: v.x * stage.width, y: v.y * stage.height });

  return {
    object3d: group,
    setMode(_mode, w) {
      weights = w;
    },
    update(frame: Frame, dt: number) {
      t += dt / 1000;
      presence.update(!!frame.face, dt);
      const pv = presence.value();
      group.visible = pv > 0.003;
      if (!frame.face || !group.visible) {
        if (!group.visible) return;
      }
      const f = frame.face ? faceAnchors(frame.face) : null;
      if (!f) return;
      const H = stage.height;
      const s = f.scale * H; // eye distance in px
      const roll = f.roll;

      // visor
      const c = px(f.center);
      visor.position.set(c.x, c.y + s * 0.05, 0);
      visor.rotation.z = roll;
      visor.scale.set(s * 2.35, s * 0.62, 1);
      vu.uTime.value = t;
      vu.uAlpha.value = pv * weights.membrane;
      visor.visible = vu.uAlpha.value > 0.003;

      // solar crown
      const crown = px(f.crown);
      const rx = s * 1.25;
      const ry = s * 0.32;
      const wS = pv * weights.solar;
      orbit.position.set(crown.x, crown.y, 0);
      orbit.rotation.z = roll;
      orbit.scale.set(rx * 2, ry * 2, 1);
      ringU.uAlpha.value = wS;
      orbit.visible = wS > 0.003;
      minis.forEach((m, i) => {
        const a = t * 0.9 + (i / minis.length) * Math.PI * 2;
        const lx = Math.cos(a) * rx * 0.96;
        const ly = Math.sin(a) * ry * 0.96;
        const front = Math.sin(a) > 0; // lower half of the ellipse is in front of the head
        m.mesh.position.set(crown.x + lx * Math.cos(roll) - ly * Math.sin(roll), crown.y + lx * Math.sin(roll) + ly * Math.cos(roll), 0);
        const size = s * (i === 1 ? 0.8 : 0.46) * (front ? 1 : 0.85);
        m.mesh.scale.set(size, size, 1);
        m.uniforms.uSpin.value = t * 0.8;
        m.uniforms.uAlpha.value = wS * (front ? 1 : 0.35);
        m.mesh.visible = wS > 0.003;
      });

      // galaxy freckles + constellation + shooting star
      const wG = pv * weights.galaxy;
      starU.uTime.value = t;
      starU.uAlpha.value = wG;
      starU.uDpr.value = stage.renderer.getPixelRatio();
      stars.visible = wG > 0.003;
      const cheeks = [px(f.leftCheek), px(f.rightCheek)];
      const cr = Math.cos(roll);
      const sr = Math.sin(roll);
      const place = (k: number, base: { x: number; y: number }, ox: number, oy: number, size: number) => {
        sPos[k * 3] = base.x + ox * cr - oy * sr;
        sPos[k * 3 + 1] = base.y + ox * sr + oy * cr;
        sSize[k] = size;
      };
      for (let i = 0; i < FRECKLES * 2; i++) {
        const o = freckleOffsets[i];
        place(i, cheeks[i < FRECKLES ? 0 : 1], o.x * s * 0.55, o.y * s * 0.45, s * 0.26 * o.s);
      }
      const fh = px(f.forehead);
      constellation.forEach((p, j) => place(FRECKLES * 2 + j, fh, p.x * s * 0.9, p.y * s * 0.6 + s * 0.15, s * (j === 2 ? 0.42 : 0.3)));
      for (let j = 0; j < constellation.length - 1; j++) {
        const a = FRECKLES * 2 + j;
        linePos.set([sPos[a * 3], sPos[a * 3 + 1], 0, sPos[(a + 1) * 3], sPos[(a + 1) * 3 + 1], 0], j * 6);
      }
      sg.attributes.position.needsUpdate = true;
      sg.attributes.aSize.needsUpdate = true;
      lg.attributes.position.needsUpdate = true;
      lineMat.opacity = 0.45 * wG;
      lines.visible = wG > 0.003;
      // shooting star every ~4 s, 0.6 s long, across the forehead
      const cycle = t % 4;
      const k = cycle / 0.6;
      if (k < 1) {
        const from = { x: fh.x - s * 1.4, y: fh.y - s * 0.9 };
        const len = s * 1.4;
        shoot.position.set(from.x + k * s * 2.4, from.y + k * s * 0.9, 0);
        shoot.rotation.z = Math.atan2(0.9, 2.4);
        shoot.scale.set(len, s * 0.12, 1);
        shootU.uAlpha.value = wG * Math.sin(k * Math.PI);
      } else shootU.uAlpha.value = 0;
      shoot.visible = shootU.uAlpha.value > 0.003;
    },
  };
}
