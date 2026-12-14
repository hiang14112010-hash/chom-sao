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
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } },
    });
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
