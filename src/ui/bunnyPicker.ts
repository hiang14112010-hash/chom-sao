import { clampCrop, defaultCrop, DEFAULT_CAPTION, type Crop, type MediaStore } from '../modes/bunny/media';

export interface PickerEls {
  pick: HTMLElement;
  file: HTMLInputElement;
  caption: HTMLInputElement;
  crop: HTMLElement;
  stage: HTMLElement;
  box: HTMLElement;
  size: HTMLInputElement;
  done: HTMLButtonElement;
}
type Media = HTMLImageElement | HTMLVideoElement;

const dims = (m: Media) =>
  m instanceof HTMLVideoElement ? { w: m.videoWidth, h: m.videoHeight } : { w: m.naturalWidth, h: m.naturalHeight };

/** Free a media element made by `open` (object URL + video buffers). */
function release(m: Media | null) {
  if (!m) return;
  const url = m.src;
  if (m instanceof HTMLVideoElement) {
    m.pause();
    m.removeAttribute('src');
    m.load();
  }
  if (url.startsWith('blob:')) URL.revokeObjectURL(url);
}

/** Open a picture or video blob as an element; null (and nothing kept) if the browser can't read it. */
async function open(blob: Blob, type: string): Promise<Media | null> {
  const url = URL.createObjectURL(blob);
  if (type.startsWith('video')) {
    const v = document.createElement('video');
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.preload = 'auto';
    // iPhone may stop at metadata until playback starts: metadata with a size is enough
    const ok = await new Promise<boolean>((res) => {
      v.addEventListener('loadedmetadata', () => res(v.videoWidth > 0), { once: true });
      v.addEventListener('error', () => res(false), { once: true });
      setTimeout(() => res(v.videoWidth > 0), 5000);
      v.src = url;
      v.load();
      v.play().catch(() => {});
    });
    if (ok) return v;
    release(v);
    return null;
  }
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
    if (img.naturalWidth) return img;
  } catch {
    /* fall through */
  }
  URL.revokeObjectURL(url);
  return null;
}

/**
 * Start-screen controls for bunny mode: choose a picture/video (kept only in this browser),
 * frame it with a square, and edit the caption.
 */
export function initBunnyPicker(els: PickerEls, store: MediaStore) {
  const meta = store.loadMeta();
  let crop: Crop | null = meta.crop;
  let media: Media | null = null;
  const label = els.pick.querySelector('span')!;
  const setLabel = (has: boolean) => (label.textContent = has ? 'Đã có thỏ ✓ · Đổi' : 'Chọn thỏ (ảnh/video)');
  const saveMeta = () => store.saveMeta({ crop, caption: els.caption.value.trim() || DEFAULT_CAPTION });

  els.caption.value = meta.caption;
  els.caption.placeholder = DEFAULT_CAPTION;
  els.caption.addEventListener('input', saveMeta);

  const ready = (async () => {
    const saved = await store.load();
    if (!saved) return;
    media = await open(saved.blob, saved.type);
    setLabel(!!media);
  })();

  els.file.addEventListener('change', async () => {
    const f = els.file.files?.[0];
    els.file.value = '';
    if (!f) return;
    const m = await open(f, f.type);
    if (!m) {
      label.textContent = 'Không mở được file này · Chọn lại';
      return;
    }
    const { w, h } = dims(m);
    const chosen = await frame(m, defaultCrop(w, h));
    if (media !== m) release(media);
    media = m;
    crop = chosen;
    saveMeta();
    await store.save(f, f.type);
    setLabel(true);
  });

  /** Full-screen square framing: drag to move, pinch / wheel / slider to resize. */
  function frame(m: Media, start: Crop): Promise<Crop> {
    const { w, h } = dims(m);
    let c = clampCrop(start, w, h);
    els.crop.hidden = false;
    els.stage.prepend(m);
    if (m instanceof HTMLVideoElement) m.play().catch(() => {});
    const rect = () => {
      const sw = els.stage.clientWidth;
      const sh = els.stage.clientHeight;
      const k = Math.min(sw / w, sh / h);
      return { x: (sw - w * k) / 2, y: (sh - h * k) / 2, k };
    };
    const layout = () => {
      const r = rect();
      Object.assign(m.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${w * r.k}px`, height: `${h * r.k}px` });
      const side = c.s * Math.min(w, h) * r.k;
      Object.assign(els.box.style, { left: `${r.x + c.x * w * r.k}px`, top: `${r.y + c.y * h * r.k}px`, width: `${side}px`, height: `${side}px` });
      els.size.value = String(Math.round(c.s * 100));
    };
    layout();
    addEventListener('resize', layout);

    const pts = new Map<number, { x: number; y: number }>();
    let pinch0: { d: number; s: number } | null = null;
    const scaleTo = (s: number) => {
      // keep the square's centre while resizing
      const side0 = c.s * Math.min(w, h);
      const side1 = Math.min(1, Math.max(0.2, s)) * Math.min(w, h);
      c = clampCrop({ x: c.x + (side0 - side1) / 2 / w, y: c.y + (side0 - side1) / 2 / h, s: side1 / Math.min(w, h) }, w, h);
      layout();
    };
    const down = (e: PointerEvent) => {
      els.box.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), s: c.s };
      }
    };
    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const k = rect().k;
      if (pts.size === 1) {
        c = clampCrop({ x: c.x + (e.clientX - p.x) / k / w, y: c.y + (e.clientY - p.y) / k / h, s: c.s }, w, h);
        layout();
      }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && pinch0) {
        const [a, b] = [...pts.values()];
        scaleTo((pinch0.s * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(1, pinch0.d));
      }
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch0 = null;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      scaleTo(c.s * (e.deltaY > 0 ? 0.95 : 1.05));
    };
    const slide = () => scaleTo(Number(els.size.value) / 100);
    els.box.addEventListener('pointerdown', down);
    els.box.addEventListener('pointermove', move);
    els.box.addEventListener('pointerup', up);
    els.box.addEventListener('pointercancel', up);
    els.stage.addEventListener('wheel', wheel, { passive: false });
    els.size.addEventListener('input', slide);

    return new Promise((done) => {
      els.done.addEventListener(
        'click',
        () => {
          els.box.removeEventListener('pointerdown', down);
          els.box.removeEventListener('pointermove', move);
          els.box.removeEventListener('pointerup', up);
          els.box.removeEventListener('pointercancel', up);
          els.stage.removeEventListener('wheel', wheel);
          els.size.removeEventListener('input', slide);
          removeEventListener('resize', layout);
          m.remove();
          m.removeAttribute('style');
          els.crop.hidden = true;
          done(c);
        },
        { once: true },
      );
    });
  }

  return {
    /** Call inside the Bắt đầu tap so iPhone lets the video play. */
    prime() {
      if (media instanceof HTMLVideoElement) media.play().catch(() => {});
    },
    async media(): Promise<{ el: Media; crop: Crop } | null> {
      await ready;
      if (!media) return null;
      const { w, h } = dims(media);
      return { el: media, crop: crop ? clampCrop(crop, w, h) : defaultCrop(w, h) };
    },
    caption: () => els.caption.value.trim() || DEFAULT_CAPTION,
  };
}
