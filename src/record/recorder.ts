export const COUNTDOWN_MS = 3000;

const MIMES = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];

export function pickMime(isSupported: (m: string) => boolean): string | null {
  for (const m of MIMES) if (isSupported(m)) return m;
  return null;
}

const pad = (n: number) => String(n).padStart(2, '0');
export function fileName(d: Date, mime: string): string {
  const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
  return `chom-sao-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.${ext}`;
}

type StreamLike = { getTracks(): { stop(): void }[]; getAudioTracks(): any[]; removeTrack(t: any): void };
type RecorderLike = {
  state: string;
  start(timeslice?: number): void;
  stop(): void;
  ondataavailable: ((e: { data: Blob }) => void) | null;
  onstop: (() => void) | null;
};

export interface RecorderDeps {
  isSupported(mime: string): boolean;
  captureStream(): StreamLike;
  makeRecorder(stream: StreamLike, mime: string): RecorderLike;
  /** The finished clip. Saving must happen from a real tap (iOS), so the app shows a button. */
  onReady(file: File): void;
  date?: () => Date;
}

/** Countdown → record the canvas (video only) → hand back a File. Driven by tick(t). */
export function createRecorder(deps: RecorderDeps) {
  const mime = pickMime(deps.isSupported);
  let state: 'idle' | 'countdown' | 'recording' = 'idle';
  let countStart = 0;
  let now = 0;
  let rec: RecorderLike | null = null;
  let stream: StreamLike | null = null;
  let chunks: Blob[] = [];

  function begin() {
    try {
      start();
    } catch (e) {
      // MediaRecorder can refuse even after isTypeSupported said yes: stay usable, record nothing
      console.error(e);
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      rec = null;
      state = 'idle';
    }
  }

  function start() {
    if (!mime) return;
    stream = deps.captureStream();
    for (const t of stream.getAudioTracks()) stream.removeTrack(t);
    chunks = [];
    rec = deps.makeRecorder(stream, mime);
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: mime });
      const file = new File([blob], fileName(deps.date ? deps.date() : new Date(), mime), { type: mime.split(';')[0] });
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      rec = null;
      deps.onReady(file);
    };
    rec.start(1000);
    state = 'recording';
  }

  function finish() {
    if (rec && rec.state !== 'inactive') rec.stop();
    state = 'idle';
  }

  return {
    available: () => mime !== null,
    state: () => state,
    /** Stars lit on the thumb during the countdown: 0..3. */
    countdownLit: () => (state === 'countdown' ? Math.min(3, Math.floor((now - countStart) / 1000)) : 0),
    toggle(t: number) {
      now = t;
      if (!mime) return;
      if (state === 'idle') {
        state = 'countdown';
        countStart = t;
      } else if (state === 'countdown') state = 'idle';
      else finish();
    },
    tick(t: number) {
      now = t;
      if (state === 'countdown' && t - countStart >= COUNTDOWN_MS) begin();
    },
    onHidden() {
      if (state === 'recording') finish();
      else if (state === 'countdown') state = 'idle';
    },
  };
}

export type Recorder = ReturnType<typeof createRecorder>;

/** Browser wiring for createRecorder. */
export function browserRecorderDeps(canvas: HTMLCanvasElement, onReady: (f: File) => void): RecorderDeps {
  return {
    isSupported: (m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m),
    captureStream: () => canvas.captureStream(60) as unknown as StreamLike,
    makeRecorder: (s, mime) =>
      new MediaRecorder(s as unknown as MediaStream, { mimeType: mime, videoBitsPerSecond: 12_000_000 }) as unknown as RecorderLike,
    onReady,
  };
}

/** Save a clip: the share sheet (→ "Lưu video" into Photos) when possible, else a download. */
export async function saveFile(file: File) {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
