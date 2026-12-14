import type { SfxLike } from '../modes/mode';

/** Small synthesized sound effects (WebAudio, nothing recorded, no files). */
export function createSfx(): SfxLike & { resume(): void; toggleMute(): boolean; muted(): boolean } {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let muted = false;
  let noiseBuf: AudioBuffer | null = null;
  const last: Record<string, number> = {};

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  /** Rate-limit each sound so continuous gestures don't machine-gun it. */
  function ok(name: string, gapMs: number) {
    if (muted) return false;
    const c = ensure();
    if (!c || c.state !== 'running') return false;
    const t = performance.now();
    if (t - (last[name] ?? -1e9) < gapMs) return false;
    last[name] = t;
    return true;
  }

  function noise(dur: number, f0: number, f1: number, q: number, gain: number, delay = 0) {
    const c = ctx!;
    const t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = q;
    bp.frequency.setValueAtTime(f0, t);
    bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(master!);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }

  function tone(freq: number, dur: number, gain: number, delay = 0, type: OscillatorType = 'sine') {
    const c = ctx!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  return {
    resume() {
      const c = ensure();
      void c?.resume();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    muted: () => muted,
    whoosh() {
      if (ok('whoosh', 300)) noise(0.7, 300, 2400, 1.2, 0.5);
    },
    chime() {
      if (!ok('chime', 200)) return;
      [1318.5, 1975.5, 2637].forEach((f, i) => tone(f, 0.9 - i * 0.2, 0.12 / (i + 1), i * 0.02));
    },
    crackle() {
      if (!ok('crackle', 120)) return;
      for (let i = 0; i < 5; i++) noise(0.05, 3000 + Math.random() * 3000, 1500, 4, 0.25, i * 0.03 * Math.random());
    },
    glyph() {
      if (!ok('glyph', 400)) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.6, 0.09, i * 0.07, 'triangle'));
    },
    tear() {
      if (!ok('tear', 300)) return;
      noise(0.35, 1800, 400, 0.8, 0.6);
      tone(90, 0.35, 0.25, 0, 'sine');
    },
  };
}
