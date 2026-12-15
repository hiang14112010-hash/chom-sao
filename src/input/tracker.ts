import { FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';
import type { Frame } from '../types';
import { createHandSmoother } from './oneEuro';
import { mapGestureResult, videoToScreen, type Cover } from './trackerMap';

const VERSION = '1.4.0'; // keep equal to package.json @mediapipe/tasks-vision
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const GESTURE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';


export const DETECT_INTERVAL_MS = 33;

export async function createTracker(
  video: HTMLVideoElement,
  getCover: () => Cover,
) {
  const fileset = await FilesetResolver.forVisionTasks(WASM);
  const make = (delegate: 'GPU' | 'CPU') =>
    GestureRecognizer.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: GESTURE_MODEL, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  const recognizer = await make('GPU').catch(() => make('CPU'));
  const smoother = createHandSmoother();
  let last: Frame = { t: 0, hands: [] };
  let lastDetect = -Infinity;
  let lastVideoTime = -1;
  let costMs = 0;
  let interval = DETECT_INTERVAL_MS;

  return {
    /** Returns the latest frame; runs detection at most once per interval. */
    detect(t: number): Frame {
      if (t - lastDetect < interval || video.readyState < 2) {
        return { ...last, t, fresh: false };
      }
      if (video.currentTime === lastVideoTime) return { ...last, t, fresh: false };
      lastVideoTime = video.currentTime;
      lastDetect = t;
      const cover = getCover();
      const start = performance.now();
      const r = recognizer.recognizeForVideo(video, t);
      // Synchronous inference shares the animation thread. Leave room for drawing
      // on slow devices and recover the full cadence once inference gets cheaper.
      costMs += (Math.min(50, performance.now() - start) - costMs) * 0.15;
      if (costMs > 21) interval = 65;
      else if (costMs < 12) interval = DETECT_INTERVAL_MS;
      else if (costMs > 15 && costMs < 18) interval = 49;
      const hands = smoother.smooth(mapGestureResult(r as any, true, cover), t);
      last = { t, hands, fresh: true };
      return last;
    },
  };
}

export type Tracker = Awaited<ReturnType<typeof createTracker>>;
