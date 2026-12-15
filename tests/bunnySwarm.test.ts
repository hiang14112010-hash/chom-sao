import { describe, expect, it } from 'vitest';
import { createBreakWatch, createSwarm } from '../src/modes/bunny/swarm';
import { setAspect } from '../src/handMath';

describe('createBreakWatch', () => {
  it('breaks on a fast palm and re-forms after 500 ms of stillness', () => {
    setAspect(390 / 844);
    const w = createBreakWatch();
    let t = 0;
    let y = 0.6;
    expect(w.update({ x: 0.5, y }, t)).toBe('tile');
    for (; t < 100; ) {
      t += 33;
      y -= 0.8 * 0.033;
      w.update({ x: 0.5, y }, t);
    }
    expect(w.update({ x: 0.5, y }, t)).toBe('broken');
    const still = t;
    let s = 'broken';
    while (t < still + 400) s = w.update({ x: 0.5, y }, (t += 33));
    expect(s).toBe('broken');
    while (t < still + 620) s = w.update({ x: 0.5, y }, (t += 33));
    expect(s).toBe('tile');
  });
  it('no palm means tile', () => {
    const w = createBreakWatch();
    expect(w.update(null, 0)).toBe('tile');
  });
});

const tile = { cx: 200, cy: 300, side: 192 };
const run = (sw: ReturnType<typeof createSwarm>, ms: number, mode: 'tile' | 'tips' | 'ball', tips: { x: number; y: number }[] = [], ball: { x: number; y: number } | null = null) => {
  for (let t = 0; t < ms; t += 16) sw.update(16, mode, tile, tips, ball);
};

describe('createSwarm', () => {
  const g = 24;
  it('settles every dot on its grid home', () => {
    const sw = createSwarm(g);
    run(sw, 2000, 'tile');
    for (let i = 0; i < g * g; i++) {
      const hx = tile.cx + (((i % g) + 0.5) / g - 0.5) * tile.side;
      const hy = tile.cy + ((Math.floor(i / g) + 0.5) / g - 0.5) * tile.side;
      expect(Math.hypot(sw.pos[i * 2] - hx, sw.pos[i * 2 + 1] - hy)).toBeLessThan(1);
    }
  });
  it('streams columns to their fingertip', () => {
    const sw = createSwarm(g);
    run(sw, 1000, 'tile');
    const tips = [0, 1, 2, 3, 4].map((k) => ({ x: 100 + k * 100, y: 100 }));
    run(sw, 2000, 'tips', tips);
    for (let i = 0; i < g * g; i++) {
      const k = Math.min(4, Math.floor(((i % g) / g) * 5));
      expect(Math.hypot(sw.pos[i * 2] - tips[k].x, sw.pos[i * 2 + 1] - tips[k].y)).toBeLessThan(40);
    }
    expect(Math.hypot(sw.pos[0] - tips[0].x, sw.pos[1] - tips[0].y)).toBeLessThan(40);
  });
  it('gathers into a small ball', () => {
    const sw = createSwarm(g);
    const b = { x: 300, y: 500 };
    run(sw, 2500, 'ball', [], b);
    for (let i = 0; i < g * g; i++) expect(Math.hypot(sw.pos[i * 2] - b.x, sw.pos[i * 2 + 1] - b.y)).toBeLessThanOrEqual(0.04 * tile.side + 1);
  });
  it('setGrid resizes the dot arrays', () => {
    const sw = createSwarm(g);
    sw.setGrid(10);
    expect(sw.pos.length).toBe(200);
    expect(sw.grid()).toBe(10);
  });
});

describe('review fixes: break watch reset', () => {
  it('reset() returns a broken watch to tile at once', () => {
    setAspect(390 / 844);
    const w = createBreakWatch();
    w.update({ x: 0.2, y: 0.6 }, 0);
    expect(w.update({ x: 0.6, y: 0.6 }, 33)).toBe('broken');
    w.reset();
    expect(w.update({ x: 0.6, y: 0.6 }, 66)).toBe('tile');
  });
});
