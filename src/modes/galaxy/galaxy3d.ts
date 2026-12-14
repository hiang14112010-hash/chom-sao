import * as THREE from 'three';
import { glowSprite } from '../../render/space';
import { galaxyPoints, KIND } from './galaxyPoints';
import { rng } from '../../rng';

const POINT_VERT = /* glsl */ `
  attribute vec3 aCol; attribute float aSize; attribute float aSeed;
  uniform float uScalePx; uniform float uCollapse; uniform float uExpand; uniform float uTime;
  varying vec3 vCol; varying float vSeed;
  void main(){
    vec3 p = position;
    float r = length(p.xz);
    // collapse: everything spirals into a small hot core
    float swirl = uCollapse * (1.6 / (r + 0.12));
    float c = cos(swirl), s = sin(swirl);
    p.xz = mat2(c, s, -s, c) * p.xz * mix(1.0, 0.1 + r * 0.18, uCollapse);
    p.y *= 1.0 - uCollapse;
    // big bang: fly outward at a per-star speed
    p *= 1.0 + uExpand * (1.2 + aSeed * 4.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScalePx / max(0.1, -mv.z) * (1.0 + uCollapse * 0.6);
    vCol = aCol;
    vSeed = aSeed;
  }`;

function pointsMaterial(dust: boolean, u: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: POINT_VERT,
    fragmentShader: dust
      ? /* glsl */ `
        uniform float uAlpha; varying vec3 vCol; varying float vSeed;
        void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard;
          float a = exp(-d * 2.5) * 0.28 * uAlpha; gl_FragColor = vec4(vCol, a); }`
      : /* glsl */ `
        uniform float uAlpha; uniform float uTime; varying vec3 vCol; varying float vSeed;
        void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard;
          float tw = 0.8 + 0.2 * sin(uTime * (1.5 + vSeed * 3.0) + vSeed * 60.0);
          float a = (exp(-d * 5.0) * 0.55 + exp(-d * 40.0) * 0.5) * tw * uAlpha;
          gl_FragColor = vec4(vCol * a, 0.0); }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: dust ? THREE.NormalBlending : THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });
}

/**
 * The galaxy as three point clouds drawn in order: glowing stars and nebulae (additive), then
 * dark dust lanes (normal blending) that obscure the light behind them; plus a bulge glow.
 * Disk lies in the group's XZ plane, radius ~1.
 */
export function createGalaxy3D(count = 60000) {
  const g = galaxyPoints(count, 7);
  const r = rng(13);
  const seeds = new Float32Array(count).map(() => r());
  const u = {
    uScalePx: { value: 400 },
    uCollapse: { value: 0 },
    uExpand: { value: 0 },
    uTime: { value: 0 },
    uAlpha: { value: 1 },
  };
  const group = new THREE.Group();

  const build = (want: number[], dust: boolean, sizeMul: number) => {
    const idx: number[] = [];
    for (let i = 0; i < count; i++) if (want.includes(g.kind[i])) idx.push(i);
    const pos = new Float32Array(idx.length * 3);
    const col = new Float32Array(idx.length * 3);
    const size = new Float32Array(idx.length);
    const seed = new Float32Array(idx.length);
    idx.forEach((i, k) => {
      pos.set(g.pos.subarray(i * 3, i * 3 + 3), k * 3);
      col.set(g.col.subarray(i * 3, i * 3 + 3), k * 3);
      size[k] = g.size[i] * sizeMul;
      seed[k] = seeds[i];
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const pts = new THREE.Points(geo, pointsMaterial(dust, u));
    pts.frustumCulled = false;
    return pts;
  };
  const stars = build([KIND.star], false, 0.0085);
  const nebula = build([KIND.nebula], false, 0.012);
  const dust = build([KIND.dust], true, 0.012);
  stars.renderOrder = 1;
  nebula.renderOrder = 2;
  dust.renderOrder = 3;
  const bulge = glowSprite('#ffd9a0', 0.55, 0.9);
  const bulge2 = glowSprite('#ffb96b', 1.4, 0.35);
  const haze = glowSprite('#8fb0ff', 2.6, 0.12);
  bulge.renderOrder = bulge2.renderOrder = haze.renderOrder = 4;
  group.add(haze, stars, nebula, dust, bulge2, bulge);

  return {
    group,
    uniforms: u,
    setCount(n: number) {
      // keep the same proportions: trim each cloud's draw range
      const f = Math.max(0.1, Math.min(1, n / count));
      for (const p of [stars, nebula, dust]) p.geometry.setDrawRange(0, Math.floor(p.geometry.attributes.position.count * f));
    },
    setGlow(a: number) {
      (bulge.material as THREE.SpriteMaterial).opacity = 0.9 * a;
      (bulge2.material as THREE.SpriteMaterial).opacity = 0.35 * a;
      (haze.material as THREE.SpriteMaterial).opacity = 0.12 * a;
    },
  };
}

/** Accretion disk: hot thin ring; the side moving toward the viewer is brighter (Doppler beaming). */
export function createAccretionDisk(count = 7000) {
  const r = rng(29);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const size = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const rad = 0.12 + Math.pow(r(), 1.6) * 0.3;
    const a = r() * Math.PI * 2;
    pos.set([Math.cos(a) * rad, (r() - 0.5) * 0.006, Math.sin(a) * rad], i * 3);
    const t = (rad - 0.12) / 0.3;
    const c = new THREE.Color().setRGB(1, 0.95 - t * 0.5, 0.85 - t * 0.75);
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = 0.5 + r() * 1.2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const u = { uScalePx: { value: 400 }, uAlpha: { value: 0 }, uTime: { value: 0 } };
  const pts = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: /* glsl */ `
        attribute vec3 aCol; attribute float aSize; uniform float uScalePx; uniform float uTime;
        varying vec3 vCol; varying float vBeam;
        void main(){
          vec3 p = position;
          float r = length(p.xz);
          float a = uTime * (0.9 / (r * r * 8.0 + 0.2));
          float c = cos(a), s = sin(a);
          p.xz = mat2(c, s, -s, c) * p.xz;
          vec3 tangent = normalize(vec3(-p.z, 0.0, p.x));
          vec4 w = modelMatrix * vec4(p, 1.0);
          vec3 toCam = normalize(cameraPosition - w.xyz);
          vBeam = 1.0 + 0.9 * dot(normalize(mat3(modelMatrix) * tangent), toCam);
          vCol = aCol;
          vec4 mv = viewMatrix * w;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * 0.008 * uScalePx / max(0.1, -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uAlpha; varying vec3 vCol; varying float vBeam;
        void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard;
          float a = exp(-d * 4.0) * uAlpha * vBeam; gl_FragColor = vec4(vCol * a, 0.0); }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    }),
  );
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  return { points: pts, uniforms: u };
}
