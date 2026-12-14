import type * as THREE from 'three';
import type { Frame, ModeId, Vec2 } from '../types';

/** Events the app hands to modes each frame (already detected once, shared by all). */
export interface ModeEvents {
  tap?: { at: Vec2 };
  clap?: boolean;
  burst?: { at: Vec2 };
  fistHeld?: boolean;
}

export interface ModeLayer {
  id: ModeId;
  object3d: THREE.Object3D;
  /** 0..1, how present this mode is (cross-fades during transitions). */
  setPresence(p: number): void;
  /** Transition zoom (1 = normal). */
  setScale?(k: number): void;
  update(frame: Frame, dt: number, ev: ModeEvents): void;
  /** Called when the mode becomes the active one. `seed` = px points to emerge from (transitions). */
  enter?(frame: Frame, from: ModeId, seed?: Float32Array | null): void;
  /** Called when the mode stops being the active one. */
  exit?(frame: Frame, to: ModeId): void;
  /** Points (px pairs) this mode can hand to the next one as a starting shape. */
  seedPoints?(frame: Frame): Float32Array | null;
}

export interface SfxLike {
  whoosh(): void;
  chime(): void;
  crackle(): void;
  glyph(): void;
  tear(): void;
}

export const silentSfx: SfxLike = {
  whoosh() {},
  chime() {},
  crackle() {},
  glyph() {},
  tear() {},
};
