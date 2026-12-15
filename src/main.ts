import { Stage } from './render/stage';
import { CAMERA_CONSTRAINTS, CameraError, cameraHelpText, resumeCamera, startCamera } from './input/camera';
import { createFakeBackground, createFakeTracker } from './input/fakeTracker';
import { createTracker } from './input/tracker';
import { createApp } from './app/app';
import { createSfx } from './audio/sfx';
import { browserRecorderDeps, createRecorder, saveFile } from './record/recorder';
import type { EffectId, Frame, ModeId } from './types';
import '@fontsource/anton/400.css';
import { initBunnyPicker } from './ui/bunnyPicker';
import { createMediaStore } from './modes/bunny/media';

const params = new URLSearchParams(location.search);
const fake = params.get('fake');
const debug = params.has('debug');

const startEl = document.getElementById('start')!;
const goBtn = document.getElementById('go') as HTMLButtonElement;
const helpEl = document.getElementById('help')!;
const canvas = document.getElementById('stage') as HTMLCanvasElement;
const recDot = document.getElementById('rec-dot')!;
const saveBtn = document.getElementById('save') as HTMLButtonElement;
const debugEl = document.getElementById('debug')!;
const overlay = document.getElementById('overlay') as HTMLCanvasElement;

type Source = { next(t: number): Frame };
/** ?mode= for tests and links; the old galaxy mode became bunny, anything else falls back to membrane. */
function modeParam(m: string | null): ModeId {
  if (m === 'galaxy') return 'bunny';
  return m === 'solar' || m === 'bunny' || m === 'membrane' ? m : 'membrane';
}
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const picker = initBunnyPicker(
  {
    pick: $('pick-bunny'),
    file: $('bunny-file'),
    caption: $('caption-input'),
    crop: $('crop'),
    stage: $('crop-stage'),
    box: $('crop-box'),
    size: $('crop-size'),
    done: $('crop-done'),
  },
  createMediaStore(),
);
const sfx = createSfx();

async function boot() {
  goBtn.disabled = true;
  goBtn.textContent = 'Đang tải…';
  sfx.resume(); // audio must be unlocked inside the tap
  // the caption font must be ready before the caption is drawn into its texture
  await Promise.race([document.fonts.load('64px Anton'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  const stage = new Stage(canvas);
  let source: Source;
  if (fake) {
    (window as any).__fakeInput = true;
    stage.setBackground(createFakeBackground(), false);
    source = createFakeTracker(fake);
  } else {
    let video: HTMLVideoElement;
    try {
      video = await startCamera();
    } catch (e) {
      const reason = e instanceof CameraError ? e.reason : 'missing';
      helpEl.textContent = cameraHelpText(reason);
      helpEl.hidden = false;
      goBtn.disabled = false;
      goBtn.textContent = 'Bắt đầu';
      return;
    }
    stage.setBackground(video, true);
    // iOS may pause or end the camera after a lock / app switch: bring it back
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden)
        void resumeCamera(video, () => navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS) as any);
    });
    const u = stage.camUniforms;
    const tracker = await createTracker(
      video,
      () => ({
        scale: { x: u.uCoverScale.value.x, y: u.uCoverScale.value.y },
        offset: { x: u.uCoverOffset.value.x, y: u.uCoverOffset.value.y },
      }),
    );
    source = { next: (t) => tracker.detect(t) };
  }

  // Recording: canvas only, no sound. Saving needs a real tap on iPhone, so a button appears.
  let pending: File | null = null;
  const recorder = createRecorder(
    browserRecorderDeps(canvas, (file) => {
      pending = file;
      saveBtn.hidden = false;
    }),
  );
  saveBtn.addEventListener('click', async () => {
    if (!pending) return;
    const f = pending;
    await saveFile(f);
    if (pending === f) {
      pending = null;
      saveBtn.hidden = true;
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) recorder.onHidden();
  });

  // Double-tap anywhere toggles effect sounds.
  let lastTap = 0;
  canvas.addEventListener('pointerup', () => {
    const now = performance.now();
    if (now - lastTap < 320) {
      sfx.toggleMute();
      lastTap = 0;
    } else lastTap = now;
  });

  startEl.hidden = true;
  debugEl.hidden = !debug;
  const at = params.get('at');
  const app = createApp(stage, source, {
    initialMode: modeParam(params.get('mode')),
    initialEffect: (params.get('fx') as EffectId) || undefined,
    freezeAt: at != null ? Number(at) : null,
    sfx,
    recorder,
    overlay,
    onFrame: (frame, fps) => {
      recDot.hidden = recorder.state() !== 'recording';
      if (debug)
        debugEl.textContent =
          `fps ${fps.toFixed(0)}  q${app.qualityLevel()}  ${app.machine.state().mode}\n` +
          frame.hands.map((h) => `${h.side} ${h.label} ${h.score.toFixed(2)}`).join('\n');
    },
  });
  const cap = fake ? params.get('caption') : null;
  app.bunny.setCaption(cap || picker.caption());
  // the user's own bunny, if one was chosen (a video that refuses to play keeps the placeholder)
  const chosen = await picker.media();
  if (chosen) {
    let ok = true;
    if (chosen.el instanceof HTMLVideoElement) ok = await chosen.el.play().then(() => true, () => false);
    if (ok) app.bunny.setMedia(chosen.el, chosen.crop);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) app.bunny.video()?.play().catch(() => {});
  });
  if (fake) (window as any).__app = app;
  app.start();
}

goBtn.addEventListener('click', () => {
  picker.prime(); // inside the tap: iPhone only starts video playback from a user gesture
  boot().catch((e) => {
    helpEl.textContent = 'Có lỗi khi khởi động. Tải lại trang và thử lại.';
    helpEl.hidden = false;
    goBtn.disabled = false;
    goBtn.textContent = 'Bắt đầu';
    console.error(e);
  });
});
