export class CameraError extends Error {
  constructor(public reason: 'denied' | 'missing' | 'insecure', message: string) {
    super(message);
  }
}

export async function startCamera(): Promise<HTMLVideoElement> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new CameraError('insecure', 'camera needs https');
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
  } catch (e) {
    const name = (e as DOMException)?.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') throw new CameraError('denied', String(e));
    throw new CameraError('missing', String(e));
  }
  const video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  video.srcObject = stream;
  await video.play();
  return video;
}

export function cameraHelpText(reason: CameraError['reason']): string {
  if (reason === 'denied')
    return 'Chưa có quyền dùng camera. Vào Cài đặt › Safari › Camera, chọn Cho phép, rồi tải lại trang.';
  if (reason === 'insecure') return 'Trang cần mở bằng đường dẫn https:// để dùng Camera. Mở lại bằng link https, rồi vào Cài đặt › Safari › Camera nếu vẫn bị chặn.';
  return 'Không tìm thấy Camera. Đóng các app khác đang dùng camera, rồi kiểm tra Cài đặt › Safari › Camera và tải lại trang.';
}

type TrackLike = { readyState: string; stop?: () => void };
type StreamLike = { getVideoTracks(): TrackLike[]; getTracks?(): TrackLike[] };

/** After the page comes back (lock / app switch): replay the video, or reopen the camera if iOS ended it. */
export async function resumeCamera(
  video: { paused: boolean; play(): Promise<void>; srcObject: unknown },
  getUserMedia: () => Promise<StreamLike>,
) {
  const s = video.srcObject as StreamLike | null;
  const ended = !s || s.getVideoTracks().every((t) => t.readyState === 'ended');
  if (ended) {
    s?.getTracks?.().forEach((t) => t.stop?.());
    video.srcObject = await getUserMedia();
  }
  try {
    await video.play();
  } catch {
    /* will retry on next visibility change */
  }
}

export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  // widest front view: the full 4:3 sensor (iPhone 14's front camera has no 0.5× lens)
  video: { facingMode: 'user', aspectRatio: { ideal: 4 / 3 }, width: { ideal: 1920 }, height: { ideal: 1440 }, frameRate: { ideal: 30 } },
};
