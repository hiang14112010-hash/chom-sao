import { describe, expect, it } from 'vitest';
import { clampCrop, createMediaStore, DEFAULT_CAPTION, defaultCrop, fitTexSize, imagePan } from '../src/modes/bunny/media';

const memStorage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as Storage;
};

describe('crop math', () => {
  it('default crop is the largest centred square', () => {
    const c = defaultCrop(1170, 2532);
    expect(c.s).toBe(1);
    expect(c.x).toBeCloseTo(0, 5);
    expect(c.y).toBeCloseTo((2532 - 1170) / 2 / 2532, 5);
    expect(defaultCrop(800, 600).x).toBeCloseTo(100 / 800, 5);
  });
  it('clampCrop keeps the square inside and at least 0.2', () => {
    for (const [w, h] of [[1170, 2532], [800, 600]]) {
      const c = clampCrop({ x: 0.9, y: -0.3, s: 0.05 }, w, h);
      expect(c.s).toBe(0.2);
      const side = c.s * Math.min(w, h);
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.x * w + side).toBeLessThanOrEqual(w + 1e-6);
      expect(c.y * h + side).toBeLessThanOrEqual(h + 1e-6);
      expect(clampCrop({ x: 0, y: 0, s: 3 }, w, h).s).toBe(1);
    }
  });
  it('fitTexSize caps a 12 MP photo at 1024 keeping the ratio', () => {
    const f = fitTexSize(4032, 3024);
    expect(Math.max(f.w, f.h)).toBeLessThanOrEqual(1024);
    expect(f.w / f.h).toBeCloseTo(4032 / 3024, 2);
    expect(fitTexSize(500, 300)).toEqual({ w: 500, h: 300 });
  });
});

describe('imagePan', () => {
  it('stays within its bounds', () => {
    for (let t = 0; t <= 10; t += 0.013) {
      const p = imagePan(t);
      expect(Math.abs(p.dx)).toBeLessThanOrEqual(0.08);
      expect(Math.abs(p.dy)).toBeLessThanOrEqual(0.04);
      expect(p.zoom).toBeGreaterThanOrEqual(1);
      expect(p.zoom).toBeLessThanOrEqual(1.12);
      expect(Math.abs(p.tilt)).toBeLessThanOrEqual(0.06);
    }
  });
  it('moves', () => {
    expect(imagePan(0.3)).not.toEqual(imagePan(1.1));
  });
});

describe('createMediaStore', () => {
  it('works without IndexedDB', async () => {
    const st = createMediaStore(null, memStorage());
    await expect(st.save(new Blob(['x']), 'image/png')).resolves.toBeUndefined();
    await expect(st.load()).resolves.toBeNull();
  });
  it('survives an IndexedDB that throws', async () => {
    const bad = { open() { throw new Error('denied'); } } as unknown as IDBFactory;
    const st = createMediaStore(bad, memStorage());
    await expect(st.save(new Blob(['x']), 'image/png')).resolves.toBeUndefined();
    await expect(st.load()).resolves.toBeNull();
  });
  it('meta round-trips and defaults the caption', () => {
    const mem = memStorage();
    const st = createMediaStore(null, mem);
    expect(st.loadMeta()).toEqual({ crop: null, caption: DEFAULT_CAPTION });
    expect(DEFAULT_CAPTION).toBe('Celebrating 1 billion listeners');
    st.saveMeta({ crop: { x: 0.1, y: 0.2, s: 0.5 }, caption: 'Hi' });
    expect(createMediaStore(null, mem).loadMeta()).toEqual({ crop: { x: 0.1, y: 0.2, s: 0.5 }, caption: 'Hi' });
  });
  it('a broken meta entry falls back to defaults', () => {
    const mem = memStorage();
    mem.setItem('chom-sao.bunny', '{not json');
    expect(createMediaStore(null, mem).loadMeta().caption).toBe(DEFAULT_CAPTION);
  });
});

describe('review fixes: media store', () => {
  it('an IndexedDB open that never settles gives up instead of hanging boot', async () => {
    const stuck = { open: () => ({}) as IDBOpenDBRequest } as unknown as IDBFactory;
    const st = createMediaStore(stuck, memStorage());
    const t0 = Date.now();
    await expect(st.load()).resolves.toBeNull();
    expect(Date.now() - t0).toBeLessThan(2500);
  });
});
