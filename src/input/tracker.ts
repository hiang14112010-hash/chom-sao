import { FilesetResolver, GestureRecognizer, ImageSegmenter } from '@mediapipe/tasks-vision';
import type { Frame, PersonMask } from '../types';
import { createHandSmoother } from './oneEuro';
import { mapGestureResult, maskToScreen, type Cover } from './trackerMap';

const VERSION = '1.4.0'; // keep equal to package.json @mediapipe/tasks-vision
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const GESTURE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';
const SEGMENT_MODEL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

export const DETECT_INTERVAL_MS = 33;
export const MASK_W = 96;
export const MASK_H = 171;

export async function createTracker(
  video: HTMLVideoElement,
  getCover: () => Cover,
  opts: { segmentation: boolean },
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
  let segmenter: ImageSegmenter | null = null;
  let segOn = opts.segmentation;
  let segEvery = 2;
  const ensureSegmenter = async () => {
    if (segmenter) return;
    const mk = (delegate: 'GPU' | 'CPU') =>
      ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: SEGMENT_MODEL, delegate },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
    segmenter = await mk('GPU').catch(() => mk('CPU'));
  };
  if (segOn) await ensureSegmenter();

  const smoother = createHandSmoother();
  let last: Frame = { t: 0, hands: [] };
  let lastDetect = -Infinity;
  let lastVideoTime = -1;
  let n = 0;
  let mask: PersonMask | null = null;

  return {
    /** Returns the latest frame; runs detection at most every DETECT_INTERVAL_MS. */
    detect(t: number): Frame {
      if (t - lastDetect < DETECT_INTERVAL_MS || video.readyState < 2) return { ...last, t, fresh: false };
      if (video.currentTime === lastVideoTime) return { ...last, t, fresh: false };
      lastVideoTime = video.currentTime;
      lastDetect = t;
      n++;
      const cover = getCover();
      const r = recognizer.recognizeForVideo(video, t);
      const hands = smoother.smooth(mapGestureResult(r as any, true, cover), t);
      if (segOn && segmenter && n % segEvery === 0) {
        const res = segmenter.segmentForVideo(video, t);
        const m = res.confidenceMasks?.[0];
        if (m) {
          mask = maskToScreen(m.getAsFloat32Array(), m.width, m.height, MASK_W, MASK_H, true, cover);
        }
        res.close();
      }
      last = { t, hands, mask: segOn ? mask : null, fresh: true };
      return last;
    },
    async setSegmentation(on: boolean) {
      segOn = on;
      if (on) await ensureSegmenter();
    },
    /** Quality ladder hook: run segmentation every Nth detection. */
    setSegmentationEvery(k: number) {
      segEvery = Math.max(1, k);
    },
  };
}

export type Tracker = Awaited<ReturnType<typeof createTracker>>;
