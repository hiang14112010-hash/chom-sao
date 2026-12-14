import * as THREE from 'three';
import type { ModeId } from '../types';

/** Star core is always near-white; the halo carries the mode colour. */
export const CORE = new THREE.Color('#ffffff');
export const BONE = new THREE.Color('#ffe6a0');

export const MODE_HALO: Record<ModeId, THREE.Color> = {
  membrane: new THREE.Color('#dfe9ff'), // pearl
  solar: new THREE.Color('#ffb347'), // sunlight amber
  galaxy: new THREE.Color('#7a63ff'), // indigo-blue
};

export const MODE_ACCENT: Record<ModeId, THREE.Color> = {
  membrane: new THREE.Color('#bfe8ff'),
  solar: new THREE.Color('#ffc446'),
  galaxy: new THREE.Color('#4fa8ff'),
};

/**
 * GLSL: a 4-point star with a white core and coloured halo, plus a soft darker
 * under-shadow so it reads on bright walls. p = point-sprite coords in -1..1.
 * Returns premultiplied rgba.
 */
export const STAR_GLSL = /* glsl */ `
vec4 starSprite(vec2 p, vec3 halo, float twinkle) {
  float r = length(p);
  float core = exp(-r * r * 90.0);
  float spikes = (exp(-abs(p.y) * 40.0) * max(0.0, 1.0 - abs(p.x)) +
                  exp(-abs(p.x) * 40.0) * max(0.0, 1.0 - abs(p.y))) * (0.55 + 0.45 * twinkle);
  float glow = exp(-r * r * 6.0) * 0.9;
  float shadow = smoothstep(1.0, 0.15, r) * 0.22;
  vec3 col = vec3(1.0) * (core + spikes * 0.9) + halo * glow;
  float a = clamp(core + spikes + glow, 0.0, 1.0);
  // darken behind (premultiplied over): mix in a warm shadow where the light is faint
  vec3 sh = vec3(0.16, 0.09, 0.02) * shadow * (1.0 - a);
  return vec4(col + sh, clamp(a + shadow * (1.0 - a), 0.0, 1.0));
}
`;
