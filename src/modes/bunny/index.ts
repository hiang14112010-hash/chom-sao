import * as THREE from 'three';
import type { Stage } from '../../render/stage';
import type { ModeLayer, SfxLike } from '../mode';

/** Bunny mode: the user's own bunny picture as a square halftone tile (filled in by later tasks). */
export function createBunnyMode(_stage: Stage, _sfx: SfxLike): ModeLayer {
  const group = new THREE.Group();
  return {
    id: 'bunny',
    object3d: group,
    setPresence(p) {
      group.visible = p > 0.001;
    },
    update() {},
  };
}
