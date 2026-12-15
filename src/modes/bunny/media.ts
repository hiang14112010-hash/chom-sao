/**
 * The user's own bunny picture/video. It is kept only in this browser (IndexedDB) and never
 * uploaded anywhere; the site itself ships no character art.
 */

/** Square crop: x, y = top-left as fractions of width / height; s = side as a fraction of min(w, h). */
export interface Crop {
  x: number;
  y: number;
  s: number;
}
export interface BunnyMeta {
  crop: Crop | null;
  caption: string;
}

export const DEFAULT_CAPTION = 'Celebrating 1 billion listeners';
const META_KEY = 'chom-sao.bunny';
const DB = 'chom-sao';
const STORE = 'bunny';
const MIN_S = 0.2;
const OPEN_TIMEOUT_MS = 1500;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function defaultCrop(w: number, h: number): Crop {
  const side = Math.min(w, h);
  return { x: (w - side) / 2 / w, y: (h - side) / 2 / h, s: 1 };
}

export function clampCrop(c: Crop, w: number, h: number): Crop {
  const s = clamp(c.s, MIN_S, 1);
  const side = s * Math.min(w, h);
  return { x: clamp(c.x, 0, (w - side) / w), y: clamp(c.y, 0, (h - side) / h), s };
}

/** Texture size for a picture: iPhone rejects huge textures, so the long side is capped. */
export function fitTexSize(w: number, h: number, max = 1024): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

const BEAT = 60 / 105; // seconds per beat (~105 BPM)

/**
 * Motion for a still picture, like the animated cover: the view slides side to side, hops on
 * the beat, tilts a little and breathes in and out. t in seconds; dx, dy in tile fractions.
 */
export function imagePan(t: number): { dx: number; dy: number; zoom: number; tilt: number } {
  const b = (t / BEAT) * Math.PI;
  return {
    dx: 0.07 * Math.sin(t * 0.9) + 0.01 * Math.sin(b),
    dy: -0.04 * Math.abs(Math.sin(b)),
    zoom: 1.06 + 0.05 * Math.sin(t * 0.37) + 0.01 * Math.cos(b * 2),
    tilt: 0.05 * Math.sin(t * 1.3 + 0.5) + 0.01 * Math.sin(b),
  };
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, bad) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => bad(r.error);
  });
}

/** Media in IndexedDB, crop + caption in localStorage. Every failure degrades to "nothing saved". */
export function createMediaStore(
  idb: IDBFactory | null = typeof indexedDB !== 'undefined' ? indexedDB : null,
  storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null,
) {
  async function db(): Promise<IDBDatabase | null> {
    if (!idb) return null;
    try {
      const open = idb.open(DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      // some iOS versions never answer an open: give up rather than hang the start button
      return await Promise.race([
        req(open),
        new Promise<null>((r) => {
          open.onblocked = () => r(null);
          setTimeout(() => r(null), OPEN_TIMEOUT_MS);
        }),
      ]);
    } catch {
      return null;
    }
  }
  return {
    async save(blob: Blob, type: string): Promise<void> {
      try {
        const d = await db();
        if (!d) return;
        const tx = d.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put({ blob, type }, 'media');
        await new Promise<void>((ok, bad) => {
          tx.oncomplete = () => ok();
          tx.onerror = () => bad(tx.error);
          tx.onabort = () => bad(tx.error);
        });
        d.close(); // an open connection would block deleting / upgrading the database
      } catch {
        /* private mode, quota: keep working for this session */
      }
    },
    async load(): Promise<{ blob: Blob; type: string } | null> {
      try {
        const d = await db();
        if (!d) return null;
        const v = await req(d.transaction(STORE, 'readonly').objectStore(STORE).get('media'));
        d.close();
        return v && v.blob ? (v as { blob: Blob; type: string }) : null;
      } catch {
        return null;
      }
    },
    saveMeta(m: BunnyMeta) {
      try {
        storage?.setItem(META_KEY, JSON.stringify(m));
      } catch {
        /* ignore */
      }
    },
    loadMeta(): BunnyMeta {
      try {
        const raw = storage?.getItem(META_KEY);
        if (raw) {
          const m = JSON.parse(raw);
          const crop = m.crop && [m.crop.x, m.crop.y, m.crop.s].every(Number.isFinite) ? m.crop : null;
          return { crop, caption: typeof m.caption === 'string' && m.caption.trim() ? m.caption : DEFAULT_CAPTION };
        }
      } catch {
        /* fall through */
      }
      return { crop: null, caption: DEFAULT_CAPTION };
    },
  };
}
export type MediaStore = ReturnType<typeof createMediaStore>;

/** Stand-in picture when no bunny was chosen: soft gradient with a bright blob (no character). */
export function placeholderCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 256, 256);
  bg.addColorStop(0, '#1b1640');
  bg.addColorStop(1, '#3a2a7a');
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 256);
  const blob = g.createRadialGradient(128, 120, 10, 128, 128, 110);
  blob.addColorStop(0, '#ffffff');
  blob.addColorStop(0.55, '#c9c4ff');
  blob.addColorStop(1, 'rgba(201,196,255,0)');
  g.fillStyle = blob;
  g.fillRect(0, 0, 256, 256);
  return c;
}
