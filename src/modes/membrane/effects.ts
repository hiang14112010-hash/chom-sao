import { CAM_UV_GLSL } from '../../render/stage';

/**
 * GLSL for the ten "other worlds" seen through the membrane. Every effect reads the live
 * camera via cam(s), where s is the screen uv (0..1, y down). uRes = screen px.
 * Order matches EFFECTS: 0 holo, 1 bw-film, 2 thermal, 3 xray, 4 matrix, 5 pixel8,
 * 6 glitch, 7 halftone, 8 nightvision, 9 kaleido.
 */
export const EFFECTS_GLSL = /* glsl */ `
${CAM_UV_GLSL}
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uCenter; // membrane centroid, screen uv
uniform float uEnergy;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 hue(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }

vec3 fxHolo(vec2 s){
  vec2 px = 1.0 / uRes;
  float l = luma(cam(s));
  float h = l * 1.6 + s.y * 0.8 - uTime * 0.25;
  vec3 rainbow = hue(fract(h));
  vec3 split = vec3(cam(s + vec2(px.x * 3.0, 0.0)).r, cam(s).g, cam(s - vec2(px.x * 3.0, 0.0)).b);
  float scan = 0.85 + 0.15 * sin(s.y * uRes.y * 1.4 - uTime * 6.0);
  return mix(split, rainbow * (0.35 + l), 0.55) * scan + vec3(0.05, 0.1, 0.15);
}

vec3 fxFilm(vec2 s){
  float j = (hash(vec2(floor(uTime * 24.0), 1.0)) - 0.5) * 0.003;
  vec3 c = cam(s + vec2(0.0, j));
  float l = luma(c);
  l = smoothstep(0.05, 0.95, l);
  float grain = (hash(s * uRes + floor(uTime * 24.0)) - 0.5) * 0.16;
  float scratch = step(0.997, hash(vec2(floor(s.x * uRes.x / 2.0), floor(uTime * 12.0)))) * 0.35;
  float flicker = 0.92 + 0.08 * hash(vec2(floor(uTime * 18.0), 3.0));
  return vec3(l + grain + scratch) * flicker * vec3(1.0, 0.97, 0.9);
}

vec3 fxThermal(vec2 s){
  float l = luma(cam(s));
  l = clamp(l * 1.15 + 0.03 * sin(uTime * 2.0 + s.y * 10.0), 0.0, 1.0);
  vec3 a = vec3(0.02, 0.0, 0.25), b = vec3(0.55, 0.0, 0.7), c = vec3(1.0, 0.15, 0.1), d = vec3(1.0, 0.85, 0.1), e = vec3(1.0);
  vec3 col = l < 0.25 ? mix(a, b, l / 0.25) : l < 0.5 ? mix(b, c, (l - 0.25) / 0.25) : l < 0.75 ? mix(c, d, (l - 0.5) / 0.25) : mix(d, e, (l - 0.75) / 0.25);
  return col;
}

vec3 fxXray(vec2 s){
  vec2 px = 1.5 / uRes;
  float tl = luma(cam(s + vec2(-px.x, -px.y))), t = luma(cam(s + vec2(0.0, -px.y))), tr = luma(cam(s + vec2(px.x, -px.y)));
  float l = luma(cam(s + vec2(-px.x, 0.0))), r = luma(cam(s + vec2(px.x, 0.0)));
  float bl = luma(cam(s + vec2(-px.x, px.y))), b = luma(cam(s + vec2(0.0, px.y))), br = luma(cam(s + vec2(px.x, px.y)));
  float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br;
  float gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
  float edge = clamp(length(vec2(gx, gy)) * 2.2, 0.0, 1.0);
  float inv = 1.0 - luma(cam(s));
  return vec3(0.05, 0.12, 0.2) + vec3(0.55, 0.85, 1.0) * (inv * 0.55 + edge);
}

vec3 fxMatrix(vec2 s){
  float cell = 9.0;
  vec2 g = floor(s * uRes / cell);
  vec2 f = fract(s * uRes / cell);
  vec2 cs = (g + 0.5) * cell / uRes;
  float l = luma(cam(cs));
  float colSpeed = 2.0 + hash(vec2(g.x, 7.0)) * 6.0;
  float rain = fract(-uTime * colSpeed * 0.12 + hash(vec2(g.x, 2.0)) + g.y * 0.035);
  float head = smoothstep(0.92, 1.0, rain);
  // a procedural "glyph": a few lit sub-cells chosen by hash, more of them when brighter
  vec2 sub = floor(f * vec2(3.0, 4.0));
  float on = step(hash(g + sub * 7.0 + floor(uTime * 3.0 + hash(g) * 10.0)), 0.35 + l * 0.6);
  float mask = on * step(0.12, f.x) * step(0.1, f.y) * step(f.x, 0.9) * step(f.y, 0.92);
  float b = mask * (0.25 + l * 0.9) * (0.4 + rain * 0.8);
  return vec3(0.1, 1.0, 0.35) * b + vec3(0.8, 1.0, 0.85) * head * mask + vec3(0.0, 0.04, 0.0);
}

vec3 fxPixel(vec2 s){
  float cell = 11.0;
  vec2 cs = (floor(s * uRes / cell) + 0.5) * cell / uRes;
  vec3 c = cam(cs);
  c = floor(c * 4.0 + 0.5) / 4.0;
  vec2 f = fract(s * uRes / cell);
  float bevel = 0.88 + 0.12 * step(0.1, f.x) * step(0.1, f.y);
  return c * bevel * vec3(1.05, 1.0, 1.1);
}

vec3 fxGlitch(vec2 s){
  float t = floor(uTime * 14.0);
  float band = floor(s.y * 22.0);
  float shift = (hash(vec2(band, t)) - 0.5) * step(0.72, hash(vec2(band, t + 3.0))) * 0.08;
  vec2 q = s + vec2(shift, 0.0);
  float k = 0.006 + 0.01 * hash(vec2(t, 9.0));
  vec3 c = vec3(cam(q + vec2(k, 0.0)).r, cam(q).g, cam(q - vec2(k, 0.0)).b);
  float blockOn = step(0.93, hash(floor(s * vec2(8.0, 14.0)) + t));
  c = mix(c, vec3(c.g, c.b, c.r) * 1.3, blockOn);
  return c + (hash(s * uRes + t) - 0.5) * 0.08;
}

vec3 fxHalftone(vec2 s){
  vec3 c = cam(s);
  vec2 p = s * uRes;
  float ang = 0.785;
  mat2 R = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  vec2 q = R * p / 7.0;
  vec2 f = fract(q) - 0.5;
  float l = luma(c);
  float dotR = sqrt(1.0 - l) * 0.62;
  float ink = 1.0 - smoothstep(dotR - 0.06, dotR + 0.06, length(f));
  vec3 paper = vec3(1.0, 0.96, 0.86);
  vec3 tone = floor(c * 3.0 + 0.5) / 3.0;
  vec3 col = mix(paper, tone * 0.8, 0.35);
  col = mix(col, vec3(0.08, 0.05, 0.12), ink);
  // bold outlines
  vec2 px = 1.0 / uRes;
  float e = abs(luma(cam(s + vec2(px.x * 2.0, 0.0))) - luma(cam(s - vec2(px.x * 2.0, 0.0)))) +
            abs(luma(cam(s + vec2(0.0, px.y * 2.0))) - luma(cam(s - vec2(0.0, px.y * 2.0))));
  return mix(col, vec3(0.0), smoothstep(0.15, 0.3, e));
}

vec3 fxNight(vec2 s){
  float l = luma(cam(s));
  l = pow(clamp(l * 1.6, 0.0, 1.0), 0.75);
  float noise = (hash(s * uRes + floor(uTime * 30.0)) - 0.5) * 0.22;
  float scan = 0.9 + 0.1 * sin(s.y * uRes.y * 2.0);
  vec2 d = (s - uCenter) * vec2(uRes.x / uRes.y, 1.0);
  float vig = 1.0 - smoothstep(0.15, 0.6, length(d));
  return vec3(0.15, 1.0, 0.3) * (l + noise) * scan * (0.55 + 0.45 * vig);
}

vec3 fxKaleido(vec2 s){
  vec2 d = (s - uCenter) * vec2(uRes.x / uRes.y, 1.0);
  float r = length(d);
  float a = atan(d.y, d.x) + uTime * 0.25;
  float seg = 6.2831853 / 6.0;
  a = mod(a, seg);
  a = abs(a - seg * 0.5);
  vec2 q = vec2(cos(a), sin(a)) * r;
  q /= vec2(uRes.x / uRes.y, 1.0);
  vec3 c = cam(clamp(uCenter + q, 0.001, 0.999));
  return c * (1.05 + 0.1 * sin(r * 40.0 - uTime * 3.0));
}

vec3 effect(float id, vec2 s){
  if (id < 0.5) return fxHolo(s);
  if (id < 1.5) return fxFilm(s);
  if (id < 2.5) return fxThermal(s);
  if (id < 3.5) return fxXray(s);
  if (id < 4.5) return fxMatrix(s);
  if (id < 5.5) return fxPixel(s);
  if (id < 6.5) return fxGlitch(s);
  if (id < 7.5) return fxHalftone(s);
  if (id < 8.5) return fxNight(s);
  return fxKaleido(s);
}
`;
