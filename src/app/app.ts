import type { Frame, ModeId } from '../types';
import type { Stage } from '../render/stage';
import { createStarHand } from '../render/starHand';
import { createHoldRing } from '../render/holdRing';
import { MODE_HALO } from '../render/palette';
import { createGlyphFlash } from '../render/glyphs';
import { createModeMachine, createSignRouter } from './modeMachine';
import { handSize, palmCenter, setAspect } from '../handMath';

export type FrameSource = { next(t: number): Frame };

export interface AppOptions {
  initialMode?: ModeId;
  /** Freeze the simulation at this many ms (tests): advances 33 ms per animation frame until reached. */
  freezeAt?: number | null;
  onFrame?: (frame: Frame, fps: number) => void;
}

/** Wires input → gestures → modes → render, and runs the animation loop. */
export function createApp(stage: Stage, source: FrameSource, opts: AppOptions = {}) {
  const machine = createModeMachine(opts.initialMode ?? 'membrane');
  const router = createSignRouter(machine);
  const hands = createStarHand(stage);
  const ring = createHoldRing(stage);
  stage.addLayer(hands);
  stage.addLayer(ring);
  const glyph = createGlyphFlash(stage);
  stage.addLayer(glyph);

  const tint = MODE_HALO[machine.state().mode].clone();

  function step(t: number, dt: number) {
    setAspect(stage.width / stage.height);
    const frame = source.next(t);
    const r = router.update(frame);
    machine.tick(t);
    if (r.switched && r.hand) glyph.play(r.switched, palmCenter(r.hand), handSize(r.hand) * stage.height * 1.35);
    const { mode } = machine.state();
    tint.lerp(MODE_HALO[mode], Math.min(1, dt / 250));
    hands.setTint(tint);
    if (r.hand && r.progress > 0) {
      ring.setTint(MODE_HALO[r.target!]);
      ring.set(r.progress, palmCenter(r.hand), handSize(r.hand) * 1.6);
    } else ring.set(0, null, 0);
    stage.render(frame, dt);
    return frame;
  }

  let simT = 0;
  let last = performance.now();
  let fps = 60;
  const loop = (now: number) => {
    const realDt = now - last;
    let dt = Math.min(50, realDt);
    last = now;
    fps += (1000 / Math.max(1, realDt) - fps) * 0.05;
    let t = now;
    if (opts.freezeAt != null) {
      if (simT < opts.freezeAt) {
        dt = 33;
        simT = Math.min(opts.freezeAt, simT + 33);
      } else {
        dt = 0;
        (window as any).__simDone = true;
      }
      t = simT;
    }
    const frame = step(t, dt);
    opts.onFrame?.(frame, fps);
    requestAnimationFrame(loop);
  };

  return {
    machine,
    start() {
      requestAnimationFrame(loop);
    },
  };
}
