import { describe, expect, it } from 'vitest';
import { createHoldSign } from '../src/gesture/holdSign';
import { frames, hand } from './helpers';

const victory = () => [hand('victory')];
const none = () => [];

function run(det: ReturnType<typeof createHoldSign>, fs: ReturnType<typeof frames>) {
  return fs.map((f) => ({ t: f.t, ...det.update(f) }));
}

describe('holdSign', () => {
  it('fires at 700ms', () => {
    const d = createHoldSign({ label: 'Victory', holdMs: 700 });
    const r = run(d, frames(0, 1500, victory));
    const at350 = r.find((x) => x.t >= 350)!;
    expect(at350.progress).toBeGreaterThan(0.44);
    expect(at350.progress).toBeLessThan(0.56);
    const fired = r.filter((x) => x.fired);
    expect(fired).toHaveLength(1);
    expect(fired[0].t).toBeGreaterThanOrEqual(700);
    expect(fired[0].t).toBeLessThan(740);
  });

  it('survives 150ms gap', () => {
    const d = createHoldSign({ label: 'Victory', holdMs: 700 });
    const r = run(d, [
      ...frames(0, 400, victory),
      ...frames(400, 520, none),
      ...frames(520, 1000, victory),
    ]);
    const fired = r.find((x) => x.fired);
    expect(fired).toBeDefined();
    expect(fired!.t).toBeLessThan(900);
  });

  it('resets after 200ms gap', () => {
    const d = createHoldSign({ label: 'Victory', holdMs: 700 });
    const r = run(d, [
      ...frames(0, 400, victory),
      ...frames(400, 600, none),
      ...frames(600, 1290, victory),
    ]);
    expect(r.some((x) => x.fired)).toBe(false);
  });

  it('cancels on release', () => {
    const d = createHoldSign({ label: 'Victory', holdMs: 700 });
    const r = run(d, [...frames(0, 500, victory), ...frames(500, 1500, none)]);
    expect(r.some((x) => x.fired)).toBe(false);
    expect(r[r.length - 1].progress).toBe(0);
  });

  it('no refire while held', () => {
    const d = createHoldSign({ label: 'Victory', holdMs: 700 });
    const r = run(d, frames(0, 3000, victory));
    expect(r.filter((x) => x.fired)).toHaveLength(1);
  });

  it('fires again after release and new hold', () => {
    const d = createHoldSign({ label: 'Victory', holdMs: 700 });
    const r = run(d, [...frames(0, 900, victory), ...frames(900, 1200, none), ...frames(1200, 2100, victory)]);
    expect(r.filter((x) => x.fired)).toHaveLength(2);
  });

  it('thumbs down needs 1000ms', () => {
    const d = createHoldSign({ label: 'Thumb_Down', holdMs: 1000 });
    const r = run(d, frames(0, 1100, () => [hand('thumbDown')]));
    expect(r.filter((x) => x.t < 900).some((x) => x.fired)).toBe(false);
    expect(r.filter((x) => x.t <= 1033).some((x) => x.fired)).toBe(true);
  });

  it('reports the hand making the sign', () => {
    const d = createHoldSign({ label: 'Victory', holdMs: 700 });
    const out = d.update({ t: 0, hands: [hand('open', 0.2), hand('victory', 0.7)] });
    expect(out.hand?.label).toBe('Victory');
  });
});
