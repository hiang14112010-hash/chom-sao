import * as THREE from 'three';

const BASE = (import.meta as any).env?.BASE_URL ?? './';
const manager = new THREE.LoadingManager(() => {
  if (typeof window !== 'undefined') (window as any).__texturesReady = true;
});
const loader = new THREE.TextureLoader(manager);
const cache = new Map<string, THREE.Texture>();
let onTexLoaded: ((t: THREE.Texture) => void) | null = null;
/** Upload each map to the GPU as soon as it loads, not on the first frame it is drawn. */
export function setTextureUploader(fn: (t: THREE.Texture) => void) {
  onTexLoaded = fn;
  for (const t of cache.values()) if ((t.image as any)?.width) fn(t);
}

/** Load a texture from public/textures, cached. Colour maps are used as raw sRGB values. */
export function tex(name: string): THREE.Texture {
  let t = cache.get(name);
  if (!t) {
    t = loader.load(`${BASE}textures/${name}`, (loaded) => onTexLoaded?.(loaded));
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    cache.set(name, t);
  }
  return t;
}

/** Full-screen darkening of the camera image (drawn first in a 3D pass). */
export function createDimmer() {
  const u = { uAmount: { value: 0.8 }, uTint: { value: new THREE.Color('#02030a') } };
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `uniform float uAmount; uniform vec3 uTint; void main(){ gl_FragColor = vec4(uTint * uAmount, uAmount); }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = -100;
  return { mesh: m, uniforms: u };
}

/** Inside-out sky sphere with the Milky Way + star field, added (light only) over the dimmed camera. */
export function createSky(radius = 80) {
  const u = {
    uMilky: { value: tex('milky_way.webp') },
    uStars: { value: tex('stars.webp') },
    uGain: { value: 0.7 },
    uAlpha: { value: 1 },
  };
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMilky; uniform sampler2D uStars; uniform float uGain; uniform float uAlpha;
        varying vec2 vUv;
        void main(){
          vec3 c = texture2D(uMilky, vUv).rgb * uGain;
          gl_FragColor = vec4(c * uAlpha, 0.0);
        }`,
      side: THREE.BackSide,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = -90;
  return { mesh: m, uniforms: u };
}

/** Soft radial glow sprite texture (white, alpha = falloff). */
let glowTex: THREE.Texture | null = null;
export function glowTexture(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.15, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.14)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

export function glowSprite(color: THREE.ColorRepresentation, size: number, opacity = 1) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  s.scale.set(size, size, 1);
  return s;
}

/** Crisp point stars on a sphere (sharp at any zoom, unlike an upscaled star map). */
export function createStarfield(count = 2600, radius = 60) {
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const tint = new Float32Array(count);
  let seed = 9;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i++) {
    const u = r() * 2 - 1;
    const th = r() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    pos.set([Math.cos(th) * s * radius, u * radius, Math.sin(th) * s * radius], i * 3);
    size[i] = 0.6 + Math.pow(r(), 6) * 3.2;
    tint[i] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aTint', new THREE.BufferAttribute(tint, 1));
  const u = { uTime: { value: 0 }, uDpr: { value: 2 }, uAlpha: { value: 1 } };
  const pts = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `attribute float aSize; attribute float aTint; uniform float uTime; uniform float uDpr; varying float vTint; varying float vTw;
        void main(){ vTint = aTint; vTw = 0.7 + 0.3 * sin(uTime * (1.0 + aTint * 3.0) + aTint * 50.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uDpr; }`,
      fragmentShader: `uniform float uAlpha; varying float vTint; varying float vTw;
        void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q,q); if (d > 1.0) discard;
          vec3 c = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), vTint);
          float a = exp(-d * 3.0) * vTw * uAlpha; gl_FragColor = vec4(c * a, 0.0); }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    }),
  );
  pts.frustumCulled = false;
  pts.renderOrder = -80;
  return { points: pts, uniforms: u };
}

/**
 * The shared space background for Solar System and Galaxy: darkened camera, Milky Way and
 * crisp stars, drawn as the first 3D pass with a wide lens. `setAmount(a)`: a = camera darkening
 * (0 = off, 0.8 = full space).
 */
export function createBackdrop(stage: { width: number; height: number; renderer: THREE.WebGLRenderer; addPass(s: THREE.Scene, c: THREE.Camera, v?: () => boolean): void }) {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(80, 1, 0.1, 200);
  const dimmer = createDimmer();
  const sky = createSky();
  const stars = createStarfield();
  scene.add(dimmer.mesh, sky.mesh, stars.points);
  let amount = 0;
  stage.addPass(scene, cam, () => amount > 0.002);
  let t = 0;
  return {
    setAmount(a: number) {
      amount = a;
      dimmer.uniforms.uAmount.value = a;
      const k = Math.min(1, a / 0.8);
      sky.uniforms.uAlpha.value = k;
      stars.uniforms.uAlpha.value = k;
    },
    /** Follow a scene camera's orientation so the sky turns with it. */
    update(dtMs: number, orient?: THREE.Quaternion) {
      t += dtMs / 1000;
      cam.aspect = stage.width / stage.height;
      cam.updateProjectionMatrix();
      if (orient) cam.quaternion.copy(orient);
      sky.mesh.rotation.y = t * 0.004;
      stars.points.rotation.y = t * 0.004;
      stars.uniforms.uTime.value = t;
      stars.uniforms.uDpr.value = stage.renderer.getPixelRatio();
    },
  };
}
