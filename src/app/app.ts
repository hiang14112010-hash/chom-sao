import type { EffectId, Frame, ModeId } from '../types';
import type { Stage } from '../render/stage';
import { createStarHand } from '../render/starHand';
import { createHoldRing } from '../render/holdRing';
import { MODE_HALO } from '../render/palette';
import { createGlyphFlash } from '../render/glyphs';
import { createModeMachine, createSignRouter } from './modeMachine';
import { handSize, palmCenter, setAspect } from '../handMath';
import { createBurstDetector, createClapDetector, createTapDetector } from '../gesture/actions';
import { createHoldSign } from '../gesture/holdSign';
import { createMembraneMode } from '../modes/membrane';
import { createGalaxyMode } from '../modes/galaxy';
import { createSolarMode } from '../modes/solar';
import { createBackdrop, setTextureUploader } from '../render/space';
import { createWarp, SPACE_DIM, transitionCurves } from '../render/warp';
import { createFaceIcons } from '../face/icons';
import { silentSfx, type ModeEvents, type ModeLayer, type SfxLike } from '../modes/mode';
import type { Recorder } from '../record/recorder';
import { createQuality, type QualityLevel } from '../perf/quality';
import type { ParticleField } from '../render/particles';

export type FrameSource = { next(t: number): Frame };

export interface AppOptions {
  initialMode?: ModeId;
  initialEffect?: EffectId;
  /** Freeze the simulation at this many ms (tests): advances 33 ms per animation frame until reached. */
  freezeAt?: number | null;
  onFrame?: (frame: Frame, fps: number) => void;
  sfx?: SfxLike;
  recorder?: Recorder | null;
  /** 2D canvas above the stage for performer-only feedback (not recorded). */
  overlay: HTMLCanvasElement;
  /** Quality level changed. */
  onQuality?: (q: QualityLevel) => void;
}

/** Wires input → gestures → modes → render, and runs the animation loop. */
export function createApp(stage: Stage, source: FrameSource, opts: AppOptions) {
  const sfx = opts.sfx ?? silentSfx;
  const machine = createModeMachine(opts.initialMode ?? 'membrane');
  const router = createSignRouter(machine);
  const tap = createTapDetector();
  const clap = createClapDetector();
  const burst = createBurstDetector();
  const fistHold = createHoldSign({ label: 'Closed_Fist', holdMs: 1000 });
  const thumbDown = createHoldSign({ label: 'Thumb_Down', holdMs: 1000 });
  const rec = opts.recorder ?? null;
  let recWas = 'idle';

  // the space background must be the first 3D pass, before the modes add theirs
  const backdrop = createBackdrop(stage);
  const modes: Record<ModeId, ModeLayer | null> = {
    membrane: createMembraneMode(stage, sfx, { initialEffect: opts.initialEffect }),
    solar: createSolarMode(stage, sfx),
    galaxy: createGalaxyMode(stage, sfx),
  };
  for (const m of Object.values(modes)) if (m) stage.scene.add(m.object3d);

  const hands = createStarHand(stage);
  const ring = createHoldRing(stage, opts.overlay);
  if (typeof window !== 'undefined') (window as any).__ringInScene = false;
  const glyph = createGlyphFlash(stage);
  stage.addLayer(hands);
  stage.addLayer(ring);
  stage.addLayer(glyph);
  const warp = createWarp(stage);
  stage.addLayer(warp);
  const faceIcons = createFaceIcons(stage);
  stage.addLayer(faceIcons);

  setTextureUploader((t) => stage.renderer.initTexture(t));
  stage.prewarm();

  const tint = MODE_HALO[machine.state().mode].clone();
  let lastMode = machine.state().mode;

  function step(t: number, dt: number) {
    setAspect(stage.width / stage.height);
    const frame = source.next(t);
    const r = router.update(frame);
    machine.tick(t);
    const st = machine.state();
    if (r.switched && r.hand) {
      glyph.play(r.switched, palmCenter(r.hand), handSize(r.hand) * stage.height * 1.35);
      sfx.glyph();
    }
    if (st.mode !== lastMode) {
      const from = modes[lastMode];
      const seed = from?.seedPoints?.(frame) ?? null;
      from?.exit?.(frame, st.mode);
      modes[st.mode]?.enter?.(frame, lastMode, seed);
      lastMode = st.mode;
    }

    const ev: ModeEvents = {};
    const tp = tap.update(frame);
    if (tp.tapped && tp.at) ev.tap = { at: tp.at };
    if (clap.update(frame)) ev.clap = true;
    const b = burst.update(frame);
    if (b.burst && b.hand) ev.burst = { at: palmCenter(b.hand) };
    if (fistHold.update(frame).fired) ev.fistHeld = true;

    const tr = st.transition;
    const c = tr ? transitionCurves(tr.t, tr.from, tr.to) : null;
    const weights: Record<ModeId, number> = { membrane: 0, solar: 0, galaxy: 0 };
    for (const id of Object.keys(modes) as ModeId[]) {
      const m = modes[id];
      if (!m) continue;
      let p = id === st.mode ? 1 : 0;
      let k = 1;
      if (tr && c) {
        if (id === tr.to) {
          p = c.presTo;
          k = c.scaleTo;
        } else if (id === tr.from) {
          p = c.presFrom;
          k = c.scaleFrom;
        }
      }
      m.setPresence(p);
      weights[id] = p;
      m.setScale?.(k);
      m.update(frame, dt, id === st.mode ? ev : {});
    }
    faceIcons.setMode(st.mode, weights);
    backdrop.setAmount(c ? c.spaceDim : st.mode === 'membrane' ? 0 : SPACE_DIM);
    backdrop.update(dt);
    warp.set(c ? c.warp : 0, c ? c.warpDir : 1, { x: 0.5, y: 0.5 });

    // recording: 👎 held 1 s toggles; three stars climb the thumb during the countdown
    if (rec) {
      const td = thumbDown.update(frame);
      if (td.fired) {
        rec.toggle(t);
        sfx.chime();
      }
      rec.tick(t);
      hands.boost.fill(0);
      const lit = rec.countdownLit();
      for (let i = 0; i < lit; i++) {
        hands.boost[2 + i] = 1;
        hands.boost[21 + 2 + i] = 1;
      }
      if (rec.state() === 'recording' && recWas !== 'recording') {
        const h = frame.hands[0];
        if (h) glyph.play(st.mode, palmCenter(h), handSize(h) * stage.height * 1.6);
        sfx.glyph();
      }
      recWas = rec.state();
    }

    tint.lerp(MODE_HALO[st.mode], Math.min(1, dt / 250));
    hands.setTint(tint);
    if (r.hand && r.progress > 0) {
      ring.setTint(MODE_HALO[r.target!]);
      ring.set(r.progress, palmCenter(r.hand), handSize(r.hand) * 1.6);
    } else ring.set(0, null, 0);
    stage.render(frame, dt);
    return frame;
  }

  const quality = createQuality();
  let qLevel = 0;
  const fields = () =>
    (['solar', 'galaxy'] as const)
      .map((id) => (modes[id] as unknown as { field?: ParticleField } | null)?.field)
      .filter(Boolean) as ParticleField[];
  function applyQuality(q: QualityLevel) {
    for (const f of fields()) f.setCount(q.particles);
    (modes.galaxy as unknown as { setCount?(n: number): void })?.setCount?.(q.galaxyParticles);
    (modes.solar as unknown as { scene?: { setBeltCount(n: number): void } })?.scene?.setBeltCount(q.beltRocks);
    const dpr = Math.min(window.devicePixelRatio || 1, q.dprCap);
    if (stage.renderer.getPixelRatio() !== dpr) {
      stage.renderer.setPixelRatio(dpr);
      stage.resize();
    }
    opts.onQuality?.(q);
  }
  applyQuality(quality.config());

  let simT = 0;
  let last = performance.now();
  let fps = 60;
  const loop = (now: number) => {
    // schedule first: one bad frame (a tracker or recorder hiccup) must never stop the loop
    requestAnimationFrame(loop);
    try {
      tick(now);
    } catch (e) {
      console.error(e);
    }
  };
  const tick = (now: number) => {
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
    if (opts.freezeAt == null && document.visibilityState === 'visible') {
      quality.sample(realDt, now);
      if (quality.level() !== qLevel) {
        qLevel = quality.level();
        applyQuality(quality.config());
      }
    }
    const frame = step(t, dt);
    opts.onFrame?.(frame, fps);
  };

  return {
    machine,
    modes,
    qualityLevel: () => qLevel,
    start() {
      requestAnimationFrame(loop);
    },
  };
}
