import { Stage } from './render/stage';
import { CameraError, cameraHelpText, startCamera } from './input/camera';
import { createFakeBackground, createFakeTracker } from './input/fakeTracker';
import type { Frame } from './types';
import { createTracker } from './input/tracker';
import { setAspect } from './handMath';

const params = new URLSearchParams(location.search);
const fake = params.get('fake');
const debug = params.has('debug');
const debugEl = document.getElementById('debug')!;

const startEl = document.getElementById('start')!;
const goBtn = document.getElementById('go') as HTMLButtonElement;
const helpEl = document.getElementById('help')!;
const canvas = document.getElementById('stage') as HTMLCanvasElement;

type Source = { next(t: number): Frame };

async function boot() {
  goBtn.disabled = true;
  goBtn.textContent = 'Đang tải…';
  const stage = new Stage(canvas);
  let source: Source;
  if (fake) {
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
    const u = stage.camUniforms;
    const tracker = await createTracker(
      video,
      () => ({
        scale: { x: u.uCoverScale.value.x, y: u.uCoverScale.value.y },
        offset: { x: u.uCoverOffset.value.x, y: u.uCoverOffset.value.y },
      }),
      { segmentation: false },
    );
    source = { next: (t) => tracker.detect(t) };
  }
  startEl.hidden = true;
  debugEl.hidden = !debug;
  let last = performance.now();
  let fpsAvg = 60;
  const loop = (now: number) => {
    const dt = Math.min(50, now - last);
    last = now;
    setAspect(stage.width / stage.height);
    const frame = source.next(now);
    stage.render(frame, dt);
    if (debug) {
      fpsAvg += (1000 / Math.max(1, dt) - fpsAvg) * 0.05;
      debugEl.textContent = `fps ${fpsAvg.toFixed(0)}\n` + frame.hands.map((h) => `${h.side} ${h.label} ${h.score.toFixed(2)}`).join('\n');
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

goBtn.addEventListener('click', () => {
  boot().catch((e) => {
    helpEl.textContent = 'Có lỗi khi khởi động. Tải lại trang và thử lại.';
    helpEl.hidden = false;
    console.error(e);
  });
});
