export type Vec2 = { x: number; y: number };

export type GestureLabel =
  | 'None'
  | 'Closed_Fist'
  | 'Open_Palm'
  | 'Pointing_Up'
  | 'Thumb_Down'
  | 'Thumb_Up'
  | 'Victory'
  | 'ILoveYou';

/** One tracked hand. Landmarks are MediaPipe's 21 points in normalized screen space
 *  (0..1, already mirrored for the selfie view, y down). */
export interface Hand {
  side: 'Left' | 'Right';
  lm: Vec2[];
  depth: number[];
  label: GestureLabel;
  score: number;
}

/** Person mask: confidence 0..1 per cell, row-major, in screen space (mirrored). */
export interface PersonMask {
  width: number;
  height: number;
  data: Float32Array;
}

export interface Frame {
  t: number;
  hands: Hand[];
  mask?: PersonMask | null;
  /** false = no new detection since the last frame (render runs faster than tracking). */
  fresh?: boolean;
}

export type ModeId = 'membrane' | 'dissolve' | 'galaxy';

export type EffectId =
  | 'holo'
  | 'bw-film'
  | 'thermal'
  | 'xray'
  | 'matrix'
  | 'pixel8'
  | 'glitch'
  | 'halftone'
  | 'nightvision'
  | 'kaleido';

export const LM = {
  WRIST: 0,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_TIP: 20,
} as const;

export const FINGERTIPS = [4, 8, 12, 16, 20] as const;

export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
