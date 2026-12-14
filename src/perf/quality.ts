export interface QualityLevel {
  particles: number; // per particle field
  dprCap: number; // device pixel ratio cap (resolution)
  trails: boolean;
  beltRocks: number;
  galaxyParticles: number;
}

/** Order: particle counts (debris, belt, galaxy) → resolution → trails. Smoothness first. */
export const LEVELS: QualityLevel[] = [
  { particles: 40000, dprCap: 2, trails: true, beltRocks: 700, galaxyParticles: 60000 },
  { particles: 40000, dprCap: 2, trails: true, beltRocks: 700, galaxyParticles: 60000 },
  { particles: 24000, dprCap: 2, trails: true, beltRocks: 400, galaxyParticles: 40000 },
  { particles: 24000, dprCap: 1.5, trails: true, beltRocks: 400, galaxyParticles: 40000 },
  { particles: 16000, dprCap: 1.5, trails: false, beltRocks: 250, galaxyParticles: 25000 },
];

const WINDOW_MS = 2000;
const SLOW_AVG_MS = 18;
const FAST_FRAME_MS = 20; // a 60 Hz frame is 16.7 ms; anything above ~1.2× that is a hitch
const IGNORE_DT_MS = 250; // e.g. the first frame after returning from background
const RECOVER_MS = 8000;

/** Watches frame times; steps quality down when sustained slow, back up after a long calm. */
export function createQuality(levels = LEVELS) {
  let level = 0;
  let samples: { t: number; dt: number }[] = [];
  let windowStart = 0;
  let lastChange = 0;
  let lastSlow = 0;

  const change = (to: number, t: number) => {
    level = to;
    lastChange = t;
    windowStart = t;
    samples = [];
  };

  return {
    sample(dtMs: number, tMs: number) {
      if (dtMs > IGNORE_DT_MS) return;
      samples.push({ t: tMs, dt: dtMs });
      while (samples.length && samples[0].t < tMs - WINDOW_MS) samples.shift();
      if (dtMs > FAST_FRAME_MS) lastSlow = tMs;
      const full = tMs - windowStart > WINDOW_MS;
      const calm = tMs - lastChange > WINDOW_MS;
      if (!full || !calm) return;
      const avg = samples.reduce((s, x) => s + x.dt, 0) / samples.length;
      if (avg > SLOW_AVG_MS && level < levels.length - 1) change(level + 1, tMs);
      else if (level > 0 && tMs - lastSlow > RECOVER_MS) change(level - 1, tMs);
    },
    level: () => level,
    config: () => levels[level],
  };
}
