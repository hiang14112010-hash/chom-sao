import { describe, expect, it, vi } from 'vitest';
import { createHandSmoother } from '../src/input/oneEuro';
import { createClapDetector } from '../src/gesture/actions';
import { createQuality } from '../src/perf/quality';
import { createTearWatch } from '../src/modes/membrane/geometry';
import { createRecorder } from '../src/record/recorder';
import { resumeCamera } from '../src/input/camera';
import { poseHand } from '../src/input/handPose';
import { palmCenter } from '../src/handMath';

describe('F1 two hands with the same label stay apart', () => {
  it('smoother keeps both hands and gives them distinct sides', () => {
    const s = createHandSmoother();
    const a = { ...poseHand({ x: 0.3, y: 0.6 }, 0.1, 'open', 'Right'), side: 'Right' as const };
    const b = { ...poseHand({ x: 0.7, y: 0.6 }, 0.1, 'open', 'Right'), side: 'Right' as const };
    let out = s.smooth([a, b], 0);
    out = s.smooth([a, b], 33);
    expect(new Set(out.map((h) => h.side)).size).toBe(2);
    const xs = out.map((h) => palmCenter(h).x).sort();
    expect(xs[1] - xs[0]).toBeGreaterThan(0.3);
  });
});

describe('F2 stale frames do not inflate speed', () => {
  it('clap ignores frames marked not fresh', () => {
    const d = createClapDetector();
    const pair = (gap: number) => [poseHand({ x: 0.5 - gap / 2, y: 0.6 }, 0.1, 'open', 'Left'), poseHand({ x: 0.5 + gap / 2, y: 0.6 }, 0.1, 'open', 'Right')];
    // real approach at ~1.6 hand sizes/s (below 2.5), detections every 33 ms, renders every ~16 ms
    let fired = false;
    for (let i = 0; i < 44; i++) {
      const gap = 0.5 - i * 0.0114;
      fired = d.update({ t: i * 33, hands: pair(gap), fresh: true }) || fired;
      fired = d.update({ t: i * 33 + 16, hands: pair(gap), fresh: false }) || fired;
    }
    expect(fired).toBe(false);
  });
});

describe('F3 quality recovers at 60 Hz', () => {
  it('steps back up with 16.7 ms frames', () => {
    const q = createQuality();
    let t = 0;
    while (t < 2500) q.sample(22, (t += 22));
    expect(q.level()).toBe(1);
    const t0 = t;
    while (t < t0 + 9000) q.sample(16.7, (t += 16.7));
    expect(q.level()).toBe(0);
  });
  it('ignores a huge dt after returning from background', () => {
    const q = createQuality();
    let t = 0;
    while (t < 1000) q.sample(16.7, (t += 16.7));
    q.sample(30000, (t += 30000));
    const t0 = t;
    while (t < t0 + 2500) q.sample(16.7, (t += 16.7));
    expect(q.level()).toBe(0);
  });
});

describe('F5 joining a second hand does not tear', () => {
  it('area jump on one→two latch is not a tear', () => {
    const w = createTearWatch();
    expect(w.update('one', 0.004, 0, 0)).toBe(false);
    expect(w.update('one', 0.004, 33, 0)).toBe(false);
    expect(w.update('two', 0.03, 66, 2)).toBe(false);
    expect(w.update('two', 0.031, 99, 2.1)).toBe(false);
  });
  it('still tears on a real fast stretch within two', () => {
    const w = createTearWatch();
    w.update('two', 0.01, 0, 2);
    expect(w.update('two', 0.04, 66, 3)).toBe(true);
  });
  it('still tears on span', () => {
    const w = createTearWatch();
    w.update('two', 0.01, 0, 6);
    expect(w.update('two', 0.011, 33, 7.4)).toBe(true);
  });
});

describe('F7 recorder survives a throwing MediaRecorder', () => {
  it('falls back to idle', () => {
    const r = createRecorder({
      isSupported: () => true,
      captureStream: () => ({ getTracks: () => [], getAudioTracks: () => [], removeTrack() {} }),
      makeRecorder: () => {
        throw new Error('NotSupportedError');
      },
      onReady: () => {},
    });
    r.toggle(0);
    expect(() => r.tick(3000)).not.toThrow();
    expect(r.state()).toBe('idle');
  });
});

describe('F8 camera resumes after background', () => {
  it('plays a paused video whose track is live', async () => {
    const play = vi.fn(() => Promise.resolve());
    const video = { paused: true, play, srcObject: { getVideoTracks: () => [{ readyState: 'live' }] } } as any;
    const gum = vi.fn();
    await resumeCamera(video, gum);
    expect(play).toHaveBeenCalled();
    expect(gum).not.toHaveBeenCalled();
  });
  it('restarts the camera when the track ended', async () => {
    const play = vi.fn(() => Promise.resolve());
    const stop = vi.fn();
    const video = { paused: true, play, srcObject: { getVideoTracks: () => [{ readyState: 'ended', stop }], getTracks: () => [{ stop }] } } as any;
    const fresh = { getVideoTracks: () => [{ readyState: 'live' }] };
    const gum = vi.fn(() => Promise.resolve(fresh));
    await resumeCamera(video, gum);
    expect(gum).toHaveBeenCalled();
    expect(video.srcObject).toBe(fresh);
    expect(play).toHaveBeenCalled();
  });
});
