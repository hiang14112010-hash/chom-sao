import { gauss, rng } from '../../rng';

export const KIND = { star: 0, dust: 1, nebula: 2 } as const;

const R0 = 0.06;
const PITCH_B = 0.3; // tan(pitch) of the logarithmic spiral (~17°)

/** Angle of a main spiral arm (0 or 1) at radius r, in the disk plane (atan2(z, x)). */
export function armAngle(r: number, arm: number): number {
  return Math.log(Math.max(r, R0) / R0) / PITCH_B + arm * Math.PI;
}

/**
 * A grand-design spiral galaxy as points in the XZ plane (disk radius ~1, thin in Y):
 * a warm gold bulge, two blue-white main arms with two fainter minor arms, a dim yellowish
 * disk between them, dark dust lanes along the inner edge of the arms and pink nebula knots.
 */
export function galaxyPoints(n: number, seed = 1) {
  const r = rng(seed);
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const kind = new Uint8Array(n);

  const put = (i: number, rad: number, th: number, y: number, c: [number, number, number], s: number, k: number) => {
    rad = Math.min(rad, 1.05);
    pos[i * 3] = Math.cos(th) * rad;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = Math.sin(th) * rad;
    col.set(c, i * 3);
    size[i] = s;
    kind[i] = k;
  };
  const jitter = (c: [number, number, number], a: number): [number, number, number] => {
    const k = 1 + (r() - 0.5) * a;
    return [c[0] * k, c[1] * k, c[2] * k];
  };

  for (let i = 0; i < n; i++) {
    const u = r();
    if (u < 0.015) {
      // nebula knot on an arm
      const rad = 0.25 + r() * 0.65;
      const arm = r() < 0.5 ? 0 : 1;
      put(i, rad, armAngle(rad, arm) + gauss(r) * 0.05, gauss(r) * 0.01, jitter([1.0, 0.42, 0.66], 0.3), 2.6 + r() * 2.2, KIND.nebula);
    } else if (u < 0.135) {
      // dust lane: trailing (inner) edge of the main arms
      const rad = 0.12 + Math.pow(r(), 0.9) * 0.83;
      const arm = r() < 0.5 ? 0 : 1;
      put(i, rad, armAngle(rad, arm) - 0.2 + gauss(r) * 0.045, gauss(r) * 0.008, [0.12, 0.08, 0.06], 1.4 + r() * 1.6, KIND.dust);
    } else if (u < 0.275) {
      // bulge
      const rad = Math.abs(gauss(r)) * 0.055;
      const warm: [number, number, number] = r() < 0.7 ? [1.0, 0.88, 0.66] : [1.0, 0.95, 0.85];
      put(i, rad, r() * Math.PI * 2, gauss(r) * 0.035 * (1 - rad * 4), jitter(warm, 0.25), 1.3 + r() * 1.6, KIND.star);
    } else if (u < 0.775) {
      // arm stars: main arms (70%) and fainter minor arms between them
      const minor = r() < 0.3;
      const rad = 0.08 + Math.pow(r(), 0.85) * 0.92;
      const arm = (r() < 0.5 ? 0 : 1) + (minor ? 0.5 : 0);
      const spread = (minor ? 0.32 : 0.22) * (0.6 + rad * 0.6);
      const young = r() < 0.12;
      const hazy = !young && r() < 0.1;
      const c: [number, number, number] = young ? [0.62, 0.76, 1.0] : hazy ? [0.2, 0.25, 0.4] : [0.76, 0.84, 1.0];
      // hazy = large faint glow puffs that turn the arms into soft clouds of light
      const sz = hazy ? 7 + r() * 6 : (young ? 1.6 : 1.0) + r() * (young ? 1.8 : 1.0);
      put(i, rad, armAngle(rad, arm) + gauss(r) * spread * (hazy ? 0.7 : 1), gauss(r) * 0.012, jitter(c, 0.3), sz, KIND.star);
    } else {
      // old disk stars between the arms
      const rad = Math.min(1, -Math.log(Math.max(1e-4, r())) * 0.28);
      put(i, rad, r() * Math.PI * 2, gauss(r) * 0.018, jitter([0.75, 0.68, 0.55], 0.35), 0.7 + r() * 0.8, KIND.star);
    }
  }
  return { pos, col, size, kind };
}
