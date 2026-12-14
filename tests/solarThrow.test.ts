import { describe, expect, it } from 'vitest';
import { createFlights, RESPAWN_MS } from '../src/modes/solar/throw';

const screen = { w: 390, h: 844 };
const sun = { x: 195, y: 420, r: 30 };

function run(f: ReturnType<typeof createFlights>, bodies: any[], ms: number, t0 = 0) {
  const evs: any[] = [];
  let t = t0;
  while (t < t0 + ms) {
    t += 16;
    evs.push(...f.step(16, bodies, sun, screen, t));
  }
  return { evs, t };
}

describe('flights', () => {
  it('thrown planet hitting another emits hit for both', () => {
    const f = createFlights();
    f.launch('earth', { x: 50, y: 200 }, { x: 1500, y: 0 }, 40, 0);
    const { evs } = run(f, [{ id: 'mars', x: 250, y: 200, r: 10 }], 600);
    const hit = evs.find((e) => e.type === 'hit');
    expect(hit).toMatchObject({ id: 'earth', other: 'mars' });
    expect(f.respawnDue(RESPAWN_MS + 700).sort()).toEqual(['earth', 'mars']);
  });

  it('thrown into the sun emits sun', () => {
    const f = createFlights();
    f.launch('mars', { x: 195, y: 150 }, { x: 0, y: 1400 }, 30, 0);
    const { evs } = run(f, [], 600);
    expect(evs.find((e) => e.type === 'sun')).toMatchObject({ id: 'mars' });
  });

  it('thrown off screen emits gone and respawns after 3000ms', () => {
    const f = createFlights();
    f.launch('venus', { x: 360, y: 100 }, { x: 2000, y: -1500 }, 30, 0);
    const { evs, t } = run(f, [], 800);
    expect(evs.find((e) => e.type === 'gone')).toMatchObject({ id: 'venus' });
    expect(f.active()).toHaveLength(0);
    expect(f.respawnDue(t + 1000)).toEqual([]);
    expect(f.respawnDue(t + RESPAWN_MS)).toEqual(['venus']);
    expect(f.respawnDue(t + RESPAWN_MS + 100)).toEqual([]); // reported once
  });

  it('shrinks while flying', () => {
    const f = createFlights();
    f.launch('earth', { x: 20, y: 700 }, { x: 300, y: -200 }, 60, 0);
    run(f, [], 400);
    expect(f.active()[0].r).toBeLessThan(60);
    expect(f.active()[0].r).toBeGreaterThan(60 * 0.35 - 1e-6);
  });
});

describe('launch grace (I3)', () => {
  it('a big held planet released over the system does not explode at the hand', () => {
    const f = createFlights();
    f.launch('earth', { x: 200, y: 400 }, { x: 0, y: -1500 }, 117, 0);
    const evs: any[] = [];
    let t = 0;
    while (t < 120) {
      t += 16;
      evs.push(...f.step(16, [{ id: 'mars', x: 250, y: 420, r: 10 }], { x: 195, y: 900, r: 30 }, { w: 390, h: 844 }, t));
    }
    expect(evs.filter((e) => e.type === 'hit')).toEqual([]);
  });
});
