import { describe, expect, it } from 'vitest';
import { CAMERA_CONSTRAINTS } from '../src/input/camera';

describe('camera', () => {
  it('asks for the widest front view: 4:3 at 1920x1440', () => {
    const v = CAMERA_CONSTRAINTS.video as MediaTrackConstraints;
    expect(v.facingMode).toBe('user');
    expect(v.aspectRatio).toEqual({ ideal: 4 / 3 });
    expect(v.width).toEqual({ ideal: 1920 });
    expect(v.height).toEqual({ ideal: 1440 });
  });
});
