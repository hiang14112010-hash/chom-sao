import { FaceLandmarker, FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';
import type { FaceFrame, Frame } from '../types';
import { createHandSmoother } from './oneEuro';
import { mapGestureResult, videoToScreen, type Cover } from './trackerMap';

const VERSION = '1.4.0'; // keep equal to package.json @mediapipe/tasks-vision
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const GESTURE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';

const FACE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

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
  // face mesh for the face icons; optional: the app works without it
  const makeFace = (delegate: 'GPU' | 'CPU') =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: FACE_MODEL, delegate },
      runningMode: 'VIDEO',
      numFaces: 1,
    });
  const faceLm = await makeFace('GPU').catch(() => makeFace('CPU')).catch(() => null);
  let face: FaceFrame | null = null;
  let faceDue = false;
  let lastFaceVideoTime = -1;
  const smoother = createHandSmoother();
  let last: Frame = { t: 0, hands: [] };
  let lastDetect = -Infinity;
  let lastVideoTime = -1;

  return {
    /** Returns the latest frame; runs detection at most every DETECT_INTERVAL_MS. */
    detect(t: number): Frame {
      if (t - lastDetect < DETECT_INTERVAL_MS || video.readyState < 2) {
        // run the face model on the render ticks between hand detections, never in the same tick
        if (faceLm && faceDue && video.readyState >= 2 && video.currentTime !== lastFaceVideoTime) {
          faceDue = false;
          lastFaceVideoTime = video.currentTime;
          const fr = faceLm.detectForVideo(video, t);
          const pts = fr.faceLandmarks?.[0];
          face = pts ? { lm: pts.map((p) => videoToScreen(p, true, getCover())) } : null;
          last = { ...last, face };
        }
        return { ...last, t, fresh: false };
      }
      if (video.currentTime === lastVideoTime) return { ...last, t, fresh: false };
      lastVideoTime = video.currentTime;
      lastDetect = t;
      const cover = getCover();
      const r = recognizer.recognizeForVideo(video, t);
      const hands = smoother.smooth(mapGestureResult(r as any, true, cover), t);
      faceDue = true; // the face model runs once on a tick between this and the next hand detection
      last = { t, hands, face, fresh: true };
      return last;
    },
  };
}

export type Tracker = Awaited<ReturnType<typeof createTracker>>;
