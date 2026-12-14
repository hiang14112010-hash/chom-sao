import type { Vec2 } from '../../types';
import type { Body } from './grab';
import type { PlanetId } from './data';

export const RESPAWN_MS = 3000;
const SHRINK_MS = 600;
const SHRINK_TO = 0.35;
const SUN_PULL = 1.2e6; // px³/s²
const MAX_PULL = 2500; // px/s²
/** No collisions right after release: a big held planet would otherwise overlap the system at once. */
export const LAUNCH_GRACE_MS = 140;

export type FlightEvent =
  | { type: 'hit'; id: PlanetId; other: PlanetId; at: Vec2 }
  | { type: 'sun'; id: PlanetId; at: Vec2 }
  | { type: 'gone'; id: PlanetId };

type Flight = { id: PlanetId; x: number; y: number; vx: number; vy: number; r0: number; r: number; start: number };

/**
 * Thrown planets in screen space (px): straight flight bent slightly by the Sun, shrinking as
 * they fly into the system. Hitting another planet destroys both, hitting the Sun is swallowed,
 * leaving the screen loses it. Every lost planet respawns on its orbit after RESPAWN_MS.
 */
export function createFlights() {
  let flights: Flight[] = [];
  const respawn = new Map<PlanetId, number>();

  const lose = (id: PlanetId, now: number) => respawn.set(id, now + RESPAWN_MS);

  return {
    launch(id: PlanetId, at: Vec2, vel: Vec2, rPx: number, now: number) {
      flights = flights.filter((f) => f.id !== id);
      flights.push({ id, x: at.x, y: at.y, vx: vel.x, vy: vel.y, r0: rPx, r: rPx, start: now });
    },
    step(dtMs: number, bodies: Body[], sun: { x: number; y: number; r: number }, screen: { w: number; h: number }, now: number): FlightEvent[] {
      const out: FlightEvent[] = [];
      const dt = dtMs / 1000;
      const keep: Flight[] = [];
      for (const f of flights) {
        const dx = sun.x - f.x;
        const dy = sun.y - f.y;
        const d2 = Math.max(dx * dx + dy * dy, 1);
        const a = Math.min(MAX_PULL, SUN_PULL / d2);
        const d = Math.sqrt(d2);
        f.vx += (dx / d) * a * dt;
        f.vy += (dy / d) * a * dt;
        const drag = Math.pow(0.995, dtMs / 16);
        f.vx *= drag;
        f.vy *= drag;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        const k = Math.min(1, (now - f.start) / SHRINK_MS);
        const ease = 1 - Math.pow(1 - k, 2);
        f.r = f.r0 * (1 - (1 - SHRINK_TO) * ease);

        const armed = now - f.start >= LAUNCH_GRACE_MS;
        if (armed && Math.hypot(f.x - sun.x, f.y - sun.y) < sun.r + f.r * 0.6) {
          out.push({ type: 'sun', id: f.id, at: { x: f.x, y: f.y } });
          lose(f.id, now);
          continue;
        }
        const hit = armed && bodies.find((b) => b.id !== f.id && Math.hypot(b.x - f.x, b.y - f.y) < b.r + f.r);
        if (hit) {
          out.push({ type: 'hit', id: f.id, other: hit.id, at: { x: (f.x + hit.x) / 2, y: (f.y + hit.y) / 2 } });
          lose(f.id, now);
          lose(hit.id, now);
          continue;
        }
        if (f.x < -f.r - 20 || f.x > screen.w + f.r + 20 || f.y < -f.r - 20 || f.y > screen.h + f.r + 20) {
          out.push({ type: 'gone', id: f.id });
          lose(f.id, now);
          continue;
        }
        keep.push(f);
      }
      flights = keep;
      return out;
    },
    active: () => flights.map((f) => ({ id: f.id, x: f.x, y: f.y, r: f.r })),
    isLost: (id: PlanetId) => respawn.has(id),
    /** Planets whose respawn time has come (each reported once). */
    respawnDue(now: number): PlanetId[] {
      const due: PlanetId[] = [];
      for (const [id, at] of respawn) {
        if (now >= at) {
          due.push(id);
          respawn.delete(id);
        }
      }
      return due;
    },
  };
}
