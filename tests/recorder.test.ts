import { describe, expect, it } from 'vitest';
import { createRecorder, fileName, pickMime, type RecorderDeps } from '../src/record/recorder';

class FakeTrack {
  constructor(public kind: 'audio' | 'video') {}
  stop() {}
}
class FakeStream {
  tracks: FakeTrack[];
  constructor(withAudio = false) {
    this.tracks = [new FakeTrack('video'), ...(withAudio ? [new FakeTrack('audio')] : [])];
  }
  getTracks() {
    return this.tracks;
  }
  getAudioTracks() {
    return this.tracks.filter((t) => t.kind === 'audio');
  }
  removeTrack(t: FakeTrack) {
    this.tracks = this.tracks.filter((x) => x !== t);
  }
}
class FakeMR {
  static last: FakeMR | null = null;
  state = 'inactive';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(public stream: FakeStream, public opts: { mimeType: string }) {
    FakeMR.last = this;
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['x'], { type: this.opts.mimeType }) });
    this.onstop?.();
  }
}

function deps(over: Partial<RecorderDeps> = {}) {
  const ready: File[] = [];
  const d: RecorderDeps = {
    isSupported: (m) => m.startsWith('video/mp4'),
    captureStream: () => new FakeStream(true) as any,
    makeRecorder: (s, mime) => new FakeMR(s as any, { mimeType: mime }) as any,
    onReady: (f) => ready.push(f),
    date: () => new Date(2026, 11, 14, 22, 5, 9),
    ...over,
  };
  return { d, ready };
}

describe('pickMime', () => {
  it('prefers mp4', () => {
    expect(pickMime(() => true)).toBe('video/mp4;codecs=avc1');
  });
  it('falls back to webm', () => {
    expect(pickMime((m) => m.startsWith('video/webm'))).toBe('video/webm;codecs=vp9');
  });
  it('null when none', () => {
    expect(pickMime(() => false)).toBeNull();
  });
});

describe('recorder', () => {
  it('toggle does nothing when mime null', () => {
    const { d } = deps({ isSupported: () => false });
    const r = createRecorder(d);
    r.toggle(0);
    r.tick(5000);
    expect(r.state()).toBe('idle');
    expect(r.available()).toBe(false);
  });

  it('toggle runs a 3s countdown then records', () => {
    const { d } = deps();
    const r = createRecorder(d);
    r.toggle(0);
    r.tick(1000);
    expect(r.state()).toBe('countdown');
    expect(r.countdownLit()).toBe(1);
    r.tick(2100);
    expect(r.countdownLit()).toBe(2);
    r.tick(3000);
    expect(r.state()).toBe('recording');
    expect(FakeMR.last!.state).toBe('recording');
  });

  it('toggle during countdown cancels', () => {
    const { d } = deps();
    const r = createRecorder(d);
    r.toggle(0);
    r.tick(1000);
    r.toggle(1200);
    r.tick(4000);
    expect(r.state()).toBe('idle');
  });

  it('stream has no audio tracks', () => {
    const { d } = deps();
    const r = createRecorder(d);
    r.toggle(0);
    r.tick(3000);
    expect(FakeMR.last!.stream.getAudioTracks()).toHaveLength(0);
  });

  it('second toggle stops and offers a named file', () => {
    const { d, ready } = deps();
    const r = createRecorder(d);
    r.toggle(0);
    r.tick(3000);
    r.toggle(8000);
    expect(ready).toHaveLength(1);
    expect(ready[0].name).toBe('chom-sao-20261214-220509.mp4');
    expect(r.state()).toBe('idle');
  });

  it('onHidden while recording stops and offers the file', () => {
    const { d, ready } = deps();
    const r = createRecorder(d);
    r.toggle(0);
    r.tick(3000);
    r.onHidden();
    expect(ready).toHaveLength(1);
    expect(r.state()).toBe('idle');
  });
});

describe('fileName', () => {
  it('uses webm extension for webm', () => {
    expect(fileName(new Date(2026, 0, 2, 3, 4, 5), 'video/webm')).toBe('chom-sao-20260102-030405.webm');
  });
});
