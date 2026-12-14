import { describe, expect, it } from 'vitest';
import { createModeMachine, createSignRouter } from '../src/app/modeMachine';
import { frames, hand } from './helpers';

describe('modeMachine', () => {
  it('request switches with transition', () => {
    const m = createModeMachine('membrane');
    expect(m.request('solar', 1000)).toBe(true);
    const s = m.state();
    expect(s.mode).toBe('solar');
    expect(s.transition).toEqual({ from: 'membrane', to: 'solar', t: 0 });
  });

  it('transition finishes after 900ms', () => {
    const m = createModeMachine('membrane');
    m.request('galaxy', 1000);
    m.tick(1450);
    expect(m.state().transition!.t).toBeCloseTo(0.5, 2);
    m.tick(1900);
    expect(m.state().transition).toBeUndefined();
    expect(m.state().mode).toBe('galaxy');
  });

  it('request during transition ignored', () => {
    const m = createModeMachine('membrane');
    m.request('solar', 0);
    m.tick(300);
    expect(m.request('galaxy', 300)).toBe(false);
    expect(m.state().mode).toBe('solar');
  });

  it('same mode is noop', () => {
    const m = createModeMachine('membrane');
    expect(m.request('membrane', 0)).toBe(false);
    expect(m.state().transition).toBeUndefined();
  });

  it('victory hold switches to solar', () => {
    const m = createModeMachine('membrane');
    const router = createSignRouter(m);
    for (const f of frames(0, 800, () => [hand('victory')])) {
      router.update(f);
      m.tick(f.t);
    }
    expect(m.state().mode).toBe('solar');
  });

  it('router exposes the strongest hold progress for the ring', () => {
    const m = createModeMachine('membrane');
    const router = createSignRouter(m);
    let last = router.update({ t: 0, hands: [hand('ily')] });
    for (const f of frames(33, 400, () => [hand('ily')])) last = router.update(f);
    expect(last.progress).toBeGreaterThan(0.45);
    expect(last.target).toBe('galaxy');
    expect(last.hand).toBeDefined();
  });

  it('holding the current mode sign shows no ring', () => {
    const m = createModeMachine('membrane');
    const router = createSignRouter(m);
    let last = router.update({ t: 0, hands: [hand('pointing')] });
    for (const f of frames(33, 400, () => [hand('pointing')])) last = router.update(f);
    expect(last.progress).toBe(0);
  });
});
