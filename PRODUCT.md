# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
delegated: Vite + TypeScript + Three.js + @mediapipe/tasks-vision, static build on an HTTPS host (camera requires HTTPS; everything runs on-device).

## Users
One person (the owner) filming themself on an iPhone 14 propped up on a stand, front camera, portrait, both hands free, ~40–80 cm from the lens. Job: perform hand-gesture effects on themself and record a clean silent clip to save to Photos, later edited with music and posted to story/TikTok.

## Product Purpose
A mobile web AR toy with three modes switched by hand signs: Membrane (stretch a film between fingertips; looking through it shows another visual world), Dissolve (body turns into drifting dust; clap to reassemble), Galaxy (spiral galaxy in the palm; fist collapses it to a lens-warping black hole; burst open for a Big Bang). Success: the recorded clip is visibly more impressive and smoother than a viral reference video (particles forming Christmas objects around the hand).

## Positioning
The reference only adds objects onto the screen. This transforms the person and the world seen around their hands, with physical membranes, full-body dissolve, and seamless transitions between modes.

## Operating Context
Used live in front of a propped phone, often in an ordinary room at night. Output is a video file only (no audio). The phone screen is the performer's monitor while recording, so UI must be readable at arm's length but never captured in the video.

## Capabilities and Constraints
- Mode signs held ~0.7 s: ☝️ Membrane, ✌️ Dissolve, 🤟 Galaxy; 👎 held 1 s toggles recording (3-2-1 countdown).
- Membrane: thumb-to-middle-finger tap cycles 10 effects (holo, B&W film, thermal, x-ray, matrix ASCII, 8-bit, glitch, halftone comic, night vision, kaleidoscope).
- 60 fps target on iPhone 14; degrade detail before smoothness.
- Effect sounds play live (mutable), never recorded. No microphone.
- Full spec: docs/design.md.

## Evidence on Hand
Reference video (25 s screen recording) supplied by the user in chat. No brand assets.

## Product Principles
- The performer is the hero; chrome recedes and never enters the recording.
- Smoothness over detail: never feel laggier than the reference.
- Every state change is a transition, never a cut.
- No accidental triggers: deliberate held signs only.
