import { Stage } from './render/stage';
import { CameraError, cameraHelpText, startCamera } from './input/camera';
import { createFakeBackground, createFakeTracker } from './input/fakeTracker';
import type { Frame } from './types';

const params = new URLSearchParams(location.search);
const fake = params.get('fake');

const startEl = document.getElementById('start')!;
const goBtn = document.getElementById('go') as HTMLButtonElement;
const helpEl = document.getElementById('help')!;
const canvas = document.getElementById('stage') as HTMLCanvasElement;

type Source = { next(t: number): Frame };

async function boot() {
  goBtn.disabled = true;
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
      return;
    }
    stage.setBackground(video, true);
    source = { next: (t) => ({ t, hands: [] }) };
  }
  startEl.hidden = true;
  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(50, now - last);
    last = now;
    stage.render(source.next(now), dt);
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
