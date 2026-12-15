import * as THREE from 'three';
import type { Crop } from './media';

export const PREMULT = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;

/** Shared halftone uniforms: one texture + crop, many tiles. */
export function createHalftoneSource() {
  return {
    uMap: { value: null as THREE.Texture | null },
    uCrop: { value: new THREE.Vector4(0, 0, 1, 1) }, // u0, v0(top), du, dv in texture uv
    uPan: { value: new THREE.Vector4(0, 0, 1, 0) }, // dx, dy, zoom, tilt
    uTime: { value: 0 },
    uDpr: { value: 2 },
  };
}
export type HalftoneSource = ReturnType<typeof createHalftoneSource>;

/** Crop (fractions of the media) → uv rect in the texture. */
export function cropToUv(c: Crop, w: number, h: number): THREE.Vector4 {
  const side = c.s * Math.min(w, h);
  return new THREE.Vector4(c.x, c.y, side / w, side / h);
}

// A continuous image under the dots keeps fine features visible even at the
// lowest particle count. Use the same pan, crop and y-down coordinates as the dots.
const PHOTO_VERT = /* glsl */ `
  uniform vec2 uCenter;
  uniform float uSide;
  uniform vec4 uPan;
  varying vec2 vPhoto;
  void main() {
    vec2 q = position.xy;
    float c = cos(uPan.w), s = sin(uPan.w);
    vPhoto = vec2(c * q.x - s * q.y, s * q.x + c * q.y) / uPan.z + uPan.xy + 0.5;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(uCenter + q * uSide, 0.0, 1.0);
  }`;

const PHOTO_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec4 uCrop;
  uniform vec3 uColor;
  uniform float uAlpha;
  uniform float uFly;
  varying vec2 vPhoto;
  void main() {
    vec2 p = uCrop.xy + clamp(vPhoto, 0.0, 1.0) * uCrop.zw;
    vec4 texel = texture2D(uMap, vec2(p.x, 1.0 - p.y));
    float luma = dot(texel.rgb, vec3(0.299, 0.587, 0.114));
    vec3 tint = mix(uColor, vec3(1.0), 0.58 * luma);
    vec3 rgb = mix(texel.rgb, tint * luma, 0.60);
    float a = texel.a * uAlpha * (1.0 - smoothstep(0.0, 0.52, uFly));
    gl_FragColor = vec4(rgb * a, a);
  }`;

const VERT = /* glsl */ `
  attribute vec2 aCell;   // cell centre in the tile, 0..1, y down
  attribute float aSeed;
  uniform sampler2D uMap; uniform vec4 uCrop; uniform vec4 uPan;
  uniform float uTime; uniform float uDpr; uniform float uCellPx; uniform float uFly; uniform float uCellUv;
  uniform float uStatic; uniform vec2 uCenter; uniform float uSide;
  uniform vec3 uColor;
  varying vec3 vCol; varying float vTw;
  void main(){
    // view inside the picture: slide, hop, tilt, zoom (stills); identity for video
    vec2 q = aCell - 0.5;
    float c = cos(uPan.w), s = sin(uPan.w);
    q = vec2(c * q.x - s * q.y, s * q.x + c * q.y) / uPan.z + uPan.xy;
    vec2 p = clamp(q + 0.5, 0.0, 1.0);
    vec2 uv = vec2(uCrop.x + p.x * uCrop.z, 1.0 - (uCrop.y + p.y * uCrop.w));
    // average over the cell: printed covers are halftones themselves, one tap would alias
    vec2 e = vec2(uCrop.z, uCrop.w) * uCellUv * 0.5;
    vec3 tx = texture2D(uMap, uv).rgb * 0.4
      + (texture2D(uMap, uv + vec2(e.x, e.y)).rgb + texture2D(uMap, uv - vec2(e.x, e.y)).rgb
       + texture2D(uMap, uv + vec2(e.x, -e.y)).rgb + texture2D(uMap, uv - vec2(e.x, -e.y)).rgb) * 0.15;
    float L = smoothstep(0.22, 0.85, dot(tx, vec3(0.299, 0.587, 0.114)));
    vTw = 0.5 + 0.5 * sin(uTime * (2.0 + aSeed * 5.0) + aSeed * 40.0);
    float tileSize = uCellPx * (0.25 + 0.75 * sqrt(L)) * (0.92 + 0.08 * vTw);
    float flySize = max(2.4, uCellPx * 0.9) * (0.7 + 0.6 * vTw);
    vec3 dark = uColor * 0.35;
    vec3 light = mix(uColor, vec3(1.0), 0.75);
    vCol = mix(mix(dark, light, L), light, uFly * 0.6);
    vec3 pos = position;
    if (uStatic > 0.5) pos = vec3(uCenter + (aCell - 0.5) * uSide, 0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = mix(tileSize, flySize, uFly) * uDpr;
  }`;

const FRAG = /* glsl */ `
  uniform float uAlpha; uniform float uFly;
  varying vec3 vCol; varying float vTw;
  void main(){
    float d = length(gl_PointCoord * 2.0 - 1.0);
    float core = 1.0 - smoothstep(0.72, 1.0, d);
    float glow = exp(-d * d * 3.0) * 0.35 * uFly * vTw;
    float strength = mix(0.21, 1.0, smoothstep(0.0, 0.52, uFly));
    float a = clamp(core + glow, 0.0, 1.0) * uAlpha * strength;
    gl_FragColor = vec4(vCol * a, a);
  }`;

/**
 * Halftone dots of a `grid`×`grid` tile. `pos` (px xyz) drives the moving tile; a static tile
 * (row of five) places its dots from `aCell` around a centre instead.
 */
export function createDotTile(src: HalftoneSource, grid: number) {
  const u = {
    ...src,
    uCellPx: { value: 3 },
    uCellUv: { value: 1 / 72 },
    uFly: { value: 0 },
    uStatic: { value: 0 },
    uCenter: { value: new THREE.Vector2() },
    uSide: { value: 100 },
    uColor: { value: new THREE.Color('#ff8fd0') },
    uAlpha: { value: 1 },
  };
  const plane = new THREE.PlaneGeometry(1, 1);
  function photo(uniforms: typeof u) {
    const mesh = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      uniforms, vertexShader: PHOTO_VERT, fragmentShader: PHOTO_FRAG,
      ...PREMULT, side: THREE.DoubleSide, forceSinglePass: true,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 19;
    return mesh;
  }

  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, ...PREMULT });
  let geo = makeGeometry(grid);
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  function makeGeometry(g: number) {
    const n = g * g;
    const gg = new THREE.BufferGeometry();
    const cell = new Float32Array(n * 2);
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      cell[i * 2] = ((i % g) + 0.5) / g;
      cell[i * 2 + 1] = (Math.floor(i / g) + 0.5) / g;
      seed[i] = (Math.sin(i * 91.7) * 43758.5) % 1;
    }
    gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    gg.setAttribute('aCell', new THREE.BufferAttribute(cell, 2));
    gg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    return gg;
  }

  return {
    points,
    image: photo(u),
    u,
    setGrid(g: number) {
      geo.dispose();
      geo = makeGeometry(g);
      points.geometry = geo;
    },
    /** Copy swarm positions (px xy pairs) into the geometry. */
    setPositions(xy: Float32Array) {
      const a = geo.getAttribute('position') as THREE.BufferAttribute;
      const arr = a.array as Float32Array;
      const n = Math.min(arr.length / 3, xy.length / 2);
      for (let i = 0; i < n; i++) {
        arr[i * 3] = xy[i * 2];
        arr[i * 3 + 1] = xy[i * 2 + 1];
      }
      a.needsUpdate = true;
    },
    /** A second tile drawing the same dots at a fixed place (shares geometry). */
    staticCopy() {
      const cu = { ...u, uStatic: { value: 1 }, uCenter: { value: new THREE.Vector2() }, uSide: { value: 60 }, uColor: { value: new THREE.Color() }, uAlpha: { value: 0 }, uCellPx: { value: 1 }, uCellUv: u.uCellUv, uFly: { value: 0 } };
      const m = new THREE.ShaderMaterial({ uniforms: cu, vertexShader: VERT, fragmentShader: FRAG, ...PREMULT });
      const p = new THREE.Points(geo, m);
      p.frustumCulled = false;
      return { points: p, image: photo(cu), u: cu, sync: () => (p.geometry = geo) };
    },
  };
}
