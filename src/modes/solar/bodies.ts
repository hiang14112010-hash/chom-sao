import * as THREE from 'three';
import { glowSprite, glowTexture, tex } from '../../render/space';
import { BELT, SUN_RADIUS, type PlanetData } from './data';
import { rng } from '../../rng';

const PLANET_VERT = /* glsl */ `
  varying vec3 vN; varying vec3 vW; varying vec2 vUv;
  void main(){
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

/** A textured planet lit by the Sun at the origin, with optional night lights and atmosphere rim. */
export function createPlanet(p: PlanetData) {
  const night = p.id === 'earth' ? tex('earth_night.webp') : null;
  const u = {
    uMap: { value: tex(p.texture) },
    uNight: { value: night ?? tex(p.texture) },
    uHasNight: { value: night ? 1 : 0 },
    uSun: { value: new THREE.Vector3(0, 0, 0) },
    uAtm: { value: new THREE.Color(p.atmosphere ?? '#000000') },
    uHasAtm: { value: p.atmosphere ? 1 : 0 },
    uAlpha: { value: 1 },
    uFlash: { value: 0 },
    /** 0 = lit by the Sun, 1 = lit by a studio key light from the viewer's upper left (held planets). */
    uStudio: { value: 0 },
    uGain: { value: 1 },
    uStudioDir: { value: new THREE.Vector3(-0.5, 0.4, 0.75).normalize() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: PLANET_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform sampler2D uNight; uniform float uHasNight;
      uniform vec3 uSun; uniform vec3 uAtm; uniform float uHasAtm; uniform float uAlpha; uniform float uFlash;
      uniform float uStudio; uniform vec3 uStudioDir; uniform float uGain;
      varying vec3 vN; varying vec3 vW; varying vec2 vUv;
      void main(){
        vec3 N = normalize(vN);
        vec3 L = normalize(mix(normalize(uSun - vW), uStudioDir, uStudio));
        vec3 V = normalize(cameraPosition - vW);
        float ndl = dot(N, L);
        float day = smoothstep(-0.08, 0.35, ndl);
        vec3 base = texture2D(uMap, vUv).rgb;
        // key light from the Sun + a soft cinematic fill from the viewer so night sides read
        vec3 col = base * (day * 1.18 + 0.04 + max(dot(N, V), 0.0) * 0.26);
        if (uHasNight > 0.5) col += texture2D(uNight, vUv).rgb * vec3(1.0, 0.85, 0.6) * (1.0 - smoothstep(-0.2, 0.08, ndl)) * 1.3;
        float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6);
        if (uHasAtm > 0.5) col += uAtm * fres * (0.15 + 0.85 * smoothstep(-0.35, 0.5, ndl)) * 0.9;
        col *= uGain;
        col += vec3(1.0, 0.8, 0.5) * uFlash;
        gl_FragColor = vec4(col, uAlpha);
      }`,
    transparent: true,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  // the planet's own frame: tilt the spin axis, spin about local Y
  const tilt = new THREE.Group();
  tilt.rotation.z = THREE.MathUtils.degToRad(p.tiltDeg);
  tilt.add(mesh);
  const holder = new THREE.Group();
  holder.add(tilt);
  holder.scale.setScalar(p.radius);

  let ring: THREE.Mesh | null = null;
  if (p.id === 'saturn') {
    const inner = 1.25;
    const outer = 2.3;
    const g = new THREE.RingGeometry(inner, outer, 128, 1);
    // radial uv: u goes inner→outer across the ring strip texture
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      uv.setXY(i, (r - inner) / (outer - inner), 0.5);
    }
    const ru = { uRing: { value: tex('saturn_ring.png') }, uSun: u.uSun, uR: { value: p.radius }, uAlpha: u.uAlpha };
    ring = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: ru,
        vertexShader: `varying vec2 vUv; varying vec3 vW; varying vec3 vC; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vC = (modelMatrix * vec4(0.0,0.0,0.0,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uRing; uniform vec3 uSun; uniform float uR; uniform float uAlpha;
          varying vec2 vUv; varying vec3 vW; varying vec3 vC;
          void main(){
            vec4 t = texture2D(uRing, vUv);
            // planet shadow: is the planet (at the ring's center) between this point and the Sun?
            vec3 center = vC;
            vec3 toSun = normalize(uSun - vW);
            vec3 oc = center - vW;
            float along = dot(oc, toSun);
            float dist = length(oc - toSun * along);
            float shadow = (along > 0.0 && dist < uR) ? 0.18 : 1.0;
            gl_FragColor = vec4(t.rgb * 1.1 * shadow, t.a * 0.95 * uAlpha);
          }`,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    tilt.add(ring);
  }
  return { holder, spin: mesh, uniforms: u, ring };
}

/** The Sun: scrolling plasma surface, limb glow, two additive halos and a flickering corona. */
export function createSun() {
  const group = new THREE.Group();
  const u = { uMap: { value: tex('sun.webp') }, uTime: { value: 0 }, uFlare: { value: 0 }, uAlpha: { value: 1 } };
  const surface = new THREE.Mesh(
    new THREE.SphereGeometry(SUN_RADIUS, 64, 32),
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uTime; uniform float uFlare; uniform float uAlpha;
        varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main(){
          vec2 uv1 = vUv + vec2(uTime * 0.004, 0.0);
          vec2 uv2 = vUv * 1.7 + vec2(-uTime * 0.007, uTime * 0.002);
          vec3 a = texture2D(uMap, uv1).rgb;
          vec3 b = texture2D(uMap, uv2).rgb;
          vec3 c = mix(a, b, 0.35);
          float mu = max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0);
          // limb: centre white-hot, rim deeper orange
          c = mix(c * vec3(1.15, 0.6, 0.25), c * 1.5 + vec3(0.35, 0.25, 0.1), pow(mu, 0.6));
          gl_FragColor = vec4(c * (1.0 + uFlare), uAlpha);
        }`,
      transparent: true,
    }),
  );
  group.add(surface);
  const halo1 = glowSprite('#ffb547', SUN_RADIUS * 5.2, 0.85);
  const halo2 = glowSprite('#ff7a1a', SUN_RADIUS * 16, 0.42);
  // warm light spilling across the orbital plane
  const spill = new THREE.Mesh(
    new THREE.PlaneGeometry(SUN_RADIUS * 16, SUN_RADIUS * 16),
    new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#ff8a2a', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  spill.rotation.x = -Math.PI / 2;
  group.add(spill);
  const halo3 = glowSprite('#fff1cc', SUN_RADIUS * 3.1, 0.9);
  group.add(halo2, halo1, halo3);
  // corona: billboard with radial flames
  const cu = { uTime: u.uTime, uFlare: u.uFlare, uAlpha: u.uAlpha };
  const corona = new THREE.Mesh(
    new THREE.PlaneGeometry(SUN_RADIUS * 4.4, SUN_RADIUS * 4.4),
    new THREE.ShaderMaterial({
      uniforms: cu,
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy; vec4 mv = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); mv.xy += position.xy; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uFlare; uniform float uAlpha; varying vec2 vP;
        float hash(float n){ return fract(sin(n) * 43758.5453); }
        float noise(float x){ float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
        void main(){
          float r = length(vP) / ${SUN_RADIUS.toFixed(3)};
          float a = atan(vP.y, vP.x);
          float n = noise(a * 6.0 + uTime * 0.4) * 0.6 + noise(a * 17.0 - uTime * 0.9) * 0.4;
          float edge = 1.0 + 0.22 * n + uFlare * 0.4;
          float flame = smoothstep(edge + 0.55, 1.0, r) * step(0.98, r);
          vec3 col = mix(vec3(1.0, 0.45, 0.1), vec3(1.0, 0.85, 0.5), smoothstep(1.4, 1.0, r));
          gl_FragColor = vec4(col * flame * 0.9 * uAlpha, 0.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    }),
  );
  group.add(corona);
  const halos: [THREE.Sprite | THREE.Mesh, number][] = [
    [halo1, 0.85],
    [halo2, 0.42],
    [halo3, 0.9],
    [spill, 0.35],
  ];
  function setAlpha(a: number) {
    u.uAlpha.value = a;
    for (const [h, base] of halos) ((h as THREE.Mesh).material as THREE.Material & { opacity: number }).opacity = base * a;
  }
  return { group, uniforms: u, surface, setAlpha };
}

/** Thin elliptical orbit line (a circle in the orbital plane). */
export function createOrbit(radius: number, opacity = 0.22) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 256; i++) {
    const a = (i / 256) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: '#c9d6ff', transparent: true, opacity, depthWrite: false }),
  );
  return line;
}

/** Asteroid belt: instanced low-poly rocks between Mars and Jupiter, lit by the Sun. */
export function createBelt(count = 700) {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  // roughen
  const p = geo.attributes.position;
  const r = rng(3);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.75 + r() * 0.5), p.getY(i) * (0.7 + r() * 0.5), p.getZ(i) * (0.75 + r() * 0.5));
  geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: new THREE.Vector3() }, uAlpha: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uSun; uniform float uAlpha; varying vec3 vN; varying vec3 vW; void main(){ float d = max(dot(normalize(vN), normalize(uSun - vW)), 0.0); vec3 c = vec3(0.66, 0.62, 0.58) * (d * 1.05 + 0.22); gl_FragColor = vec4(c, uAlpha); }`,
    transparent: true,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const data: { rad: number; ang: number; y: number; s: number; spin: THREE.Euler; speed: number }[] = [];
  for (let i = 0; i < count; i++) {
    data.push({
      rad: BELT.inner + r() * (BELT.outer - BELT.inner),
      ang: r() * Math.PI * 2,
      y: (r() - 0.5) * 0.35,
      s: 0.012 + Math.pow(r(), 3) * 0.06,
      spin: new THREE.Euler(r() * 6, r() * 6, r() * 6),
      speed: 0.012 + r() * 0.01,
    });
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const e = new THREE.Euler();
  function update(tSec: number) {
    for (let i = 0; i < count; i++) {
      const d = data[i];
      const a = d.ang + tSec * d.speed;
      v.set(Math.cos(a) * d.rad, d.y, -Math.sin(a) * d.rad);
      q.setFromEuler(e.set(d.spin.x + tSec * 0.3, d.spin.y + tSec * 0.2, d.spin.z));
      sc.setScalar(d.s);
      m.compose(v, q, sc);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return {
    mesh,
    update,
    uniforms: mat.uniforms,
    setCount(n: number) {
      mesh.count = Math.max(0, Math.min(count, n));
    },
  };
}
