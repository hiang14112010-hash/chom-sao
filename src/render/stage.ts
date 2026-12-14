import * as THREE from 'three';
import type { Frame, Vec2 } from '../types';

export interface Layer {
  object3d: THREE.Object3D;
  update(frame: Frame, dt: number): void;
}

/** GLSL: map a screen uv (0..1, y down) to the camera texture uv, honouring cover-fit + mirror. */
export const CAM_UV_GLSL = /* glsl */ `
uniform sampler2D uCam;
uniform vec2 uCoverScale;
uniform vec2 uCoverOffset;
uniform float uMirror;
vec2 camUV(vec2 s) {
  vec2 p = vec2(mix(s.x, 1.0 - s.x, uMirror), 1.0 - s.y);
  return p * uCoverScale + uCoverOffset;
}
vec3 cam(vec2 s) { return texture2D(uCam, camUV(s)).rgb; }
`;

/**
 * The render stage. World units are CSS pixels with y pointing down, origin top-left,
 * so a normalized screen point v maps to (v.x * width, v.y * height).
 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  /** Camera image only; drawn first. */
  readonly bgScene = new THREE.Scene();
  /** 3D scenes drawn between the camera image and the 2D layers (hands, glyphs). */
  private passes: { scene: THREE.Scene; camera: THREE.Camera; visible: () => boolean }[] = [];
  readonly camera: THREE.OrthographicCamera;
  width = 1;
  height = 1;
  /** Shared uniforms for any shader that samples the camera image (include CAM_UV_GLSL). */
  readonly camUniforms = {
    uCam: { value: null as THREE.Texture | null },
    uCoverScale: { value: new THREE.Vector2(1, 1) },
    uCoverOffset: { value: new THREE.Vector2(0, 0) },
    uMirror: { value: 0 },
  };
  private layers: Layer[] = [];
  private bgSource: HTMLVideoElement | HTMLCanvasElement | null = null;
  private bgMesh: THREE.Mesh;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: true, // lets tests/recording read the canvas
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.autoClear = false;
    this.camera = new THREE.OrthographicCamera(0, 1, 0, 1, -100, 100);
    const bgMat = new THREE.ShaderMaterial({
      uniforms: this.camUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vS;
        void main(){ vS = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        ${CAM_UV_GLSL}
        varying vec2 vS;
        void main(){ gl_FragColor = vec4(cam(vec2(vS.x, 1.0 - vS.y)), 1.0); }`,
      depthTest: false,
      depthWrite: false,
    });
    this.bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
    this.bgMesh.frustumCulled = false;
    this.bgMesh.renderOrder = -1000;
    this.bgScene.add(this.bgMesh);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, true);
    this.camera.left = 0;
    this.camera.right = w;
    this.camera.top = 0;
    this.camera.bottom = h;
    this.camera.updateProjectionMatrix();
    this.updateCover();
  }

  setBackground(src: HTMLVideoElement | HTMLCanvasElement, mirror: boolean) {
    this.bgSource = src;
    const tex =
      src instanceof HTMLVideoElement ? new THREE.VideoTexture(src) : new THREE.CanvasTexture(src);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    this.camUniforms.uCam.value = tex;
    this.camUniforms.uMirror.value = mirror ? 1 : 0;
    this.updateCover();
  }

  private updateCover() {
    const s = this.bgSource;
    if (!s) return;
    const sw = s instanceof HTMLVideoElement ? s.videoWidth || 1280 : s.width;
    const sh = s instanceof HTMLVideoElement ? s.videoHeight || 720 : s.height;
    const screenAspect = this.width / this.height;
    const srcAspect = sw / sh;
    // cover: crop the source so it fills the screen
    if (srcAspect > screenAspect) {
      const k = screenAspect / srcAspect;
      this.camUniforms.uCoverScale.value.set(k, 1);
      this.camUniforms.uCoverOffset.value.set((1 - k) / 2, 0);
    } else {
      const k = srcAspect / screenAspect;
      this.camUniforms.uCoverScale.value.set(1, k);
      this.camUniforms.uCoverOffset.value.set(0, (1 - k) / 2);
    }
  }

  toPx(v: Vec2): THREE.Vector2 {
    return new THREE.Vector2(v.x * this.width, v.y * this.height);
  }

  addLayer(l: Layer) {
    this.layers.push(l);
    this.scene.add(l.object3d);
  }

  removeLayer(l: Layer) {
    this.layers = this.layers.filter((x) => x !== l);
    this.scene.remove(l.object3d);
  }

  /** Compile every pass's shaders up front so the first switch into a mode doesn't stall. */
  prewarm() {
    for (const p of this.passes) this.renderer.compile(p.scene, p.camera);
    this.renderer.compile(this.scene, this.camera);
  }

  addPass(scene: THREE.Scene, camera: THREE.Camera, visible: () => boolean = () => true) {
    this.passes.push({ scene, camera, visible });
  }

  render(frame: Frame, dt: number) {
    if (this.bgSource instanceof HTMLVideoElement && this.camUniforms.uCoverScale.value.x === 1)
      this.updateCover();
    for (const l of this.layers) l.update(frame, dt);
    const r = this.renderer;
    r.clear();
    r.render(this.bgScene, this.camera);
    for (const p of this.passes) {
      if (!p.visible()) continue;
      r.clearDepth();
      r.render(p.scene, p.camera);
    }
    r.clearDepth();
    r.render(this.scene, this.camera);
  }
}
