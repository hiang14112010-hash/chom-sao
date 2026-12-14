# Chòm Sao — Hand AR Web Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A mobile web page (iPhone 14 Safari, front camera, phone propped up) where the user's hands become constellations and drive three modes — Membrane, Dissolve, Galaxy — switched by held hand signs, with in-page silent video recording.

**Architecture:** Vite + TypeScript single page. An input layer (camera + MediaPipe, or a scripted fake for desktop/tests) produces smoothed `Frame`s at ~30 Hz; pure-logic gesture detectors turn frames into events; a mode state machine owns the active mode and transitions; a Three.js stage renders the camera texture plus each mode's effect layer at 60 fps. Gesture/mode/geometry logic is pure and unit-tested; visuals are verified with Playwright screenshots driven by the fake tracker, then on the real phone.

**Tech Stack:** Vite, TypeScript (strict), three, @mediapipe/tasks-vision, vitest, @playwright/test (use the preinstalled Playwright; do not run `playwright install`).

**Spec:** `docs/design.md` (read sections 5, 6, 6b, 6c, 6d). Look reference: `phac-thao/4-chom-sao-chi-hieu-ung.png`.

## Global Constraints

- Target device: iPhone 14, Safari, portrait, front camera, phone propped, both hands free, hands ~40–80 cm from lens.
- 60 fps render on iPhone 14; detection ~30 Hz. Degrade order when fps drops: segmentation rate → particle count → bloom resolution → particle trails. Smoothness beats detail.
- Mode signs held **700 ms**: ☝️ `Pointing_Up` → membrane, ✌️ `Victory` → dissolve, 🤟 `ILoveYou` → galaxy. Releasing before full cancels.
- 👎 `Thumb_Down` held **1000 ms** toggles recording. Start = 3 stars on the thumb tip light one by one (3 × 1 s), then record.
- Dissolve one-hand reassemble: ✊ `Closed_Fist` held **1000 ms**.
- Recording: canvas only, **no audio track**, no mic permission ever. Save to Photos via `navigator.share({files})`, fallback download. Prefer `video/mp4`, fallback `video/webm`.
- On-screen UI after start: none, except a tiny red recording dot in an HTML layer (never captured). Start screen: single "Bắt đầu" button.
- Camera stays true colour: no tint, no vignette.
- Look: fingertip = 4-point star, white core + amber halo (#ffb347-ish glow, #fff core); joints = small stars; bones = thin pale-gold lines (#ffe6a0) with glow; must read on a bright room (core + halo, not pure additive).
- Hold ring: astrolabe ring, tick marks + **12** stars, lit stars = progress.
- Mode colours: membrane pearl (#e8eef5 / iridescent), dissolve amber (#ffc446), galaxy indigo + blue (#5b3fd6, #4fa8ff).
- Membrane effects, in order: holo, bw-film, thermal, xray, matrix, pixel8, glitch, halftone, nightvision, kaleido. Cycle with thumb-tip ↔ middle-tip tap.
- Mode change shows a ~1 s constellation glyph of the new mode (captured in video).
- Effect sounds on by default, WebAudio-synthesised, never recorded; double-tap screen toggles them.
- No backend. Static build served over HTTPS.

## Review Focus

1. **Sign label flickers mid-hold** (MediaPipe drops `Victory` for 1–2 frames): a hold should survive gaps ≤ 150 ms, not restart. → test in Task 2.
2. **A hand leaves the frame during a two-hand membrane**: the membrane shrinks to the remaining hand's one-hand membrane, never collapses to a degenerate shape or NaN. → test in Task 5.
3. **Camera permission denied or no camera**: start screen shows a plain Vietnamese message how to allow camera in Safari settings; no blank black page. → test in Task 1.
4. **Safari lacks the preferred MediaRecorder mime**: recorder picks the first supported of mp4/webm; if none, the 👎 gesture does nothing harmful and the dot never shows. → test in Task 10.
5. **App backgrounded / screen locked mid-recording**: recording stops and the file is still offered for saving on return. → test in Task 10.

---

## File Structure

```
index.html                     start screen markup, canvas, rec dot
vite.config.ts                 https dev server (basicSsl) for phone testing
src/main.ts                    boot: start button → camera → tracker → loop
src/types.ts                   Vec2, Hand, Frame, GestureLabel, ModeId, EffectId
src/input/camera.ts            getUserMedia front camera → HTMLVideoElement
src/input/tracker.ts           MediaPipe GestureRecognizer + ImageSegmenter → Frame
src/input/fakeTracker.ts       scripted Frames for ?fake=<script> (desktop/tests)
src/input/oneEuro.ts           One Euro filter for landmarks
src/gesture/holdSign.ts        held-sign detector (700/1000 ms, gap tolerance)
src/gesture/actions.ts         tap (thumb↔middle), clap, burst (fist→open), wave velocity
src/app/modeMachine.ts         mode + transition state machine
src/render/stage.ts            renderer, camera background quad, bloom composer, layers
src/render/starHand.ts         constellation hand (stars + bones)
src/render/holdRing.ts         astrolabe hold ring
src/render/particles.ts        GPU particle field (ping-pong), shared by modes
src/render/glyphs.ts           mode glyph point sets + glyph flash
src/modes/membrane/geometry.ts boundary polygon from fingertips (1 or 2 hands), tear test
src/modes/membrane/cloth.ts    24×24 Verlet sheet pinned to boundary
src/modes/membrane/effects.ts  10 fragment-shader effects + ripple switch
src/modes/membrane/index.ts    membrane mode
src/modes/dissolve/erosion.ts  erosion mask accumulation (wave / burst / reassemble)
src/modes/dissolve/index.ts    dissolve mode
src/modes/galaxy/index.ts      galaxy, black-hole lens, big bang
src/modes/transitions.ts       cross-mode transitions
src/record/recorder.ts         countdown, MediaRecorder, save/share
src/audio/sfx.ts               synthesised sounds
src/perf/quality.ts            fps monitor + degrade ladder
tests/*.test.ts                vitest unit tests
e2e/*.spec.ts                  Playwright screenshots with ?fake=
```

Coordinates everywhere: `Vec2` in **normalized screen space** (0..1, x mirrored for selfie view, y down). Landmarks use MediaPipe indices (4 thumb tip, 8 index tip, 12 middle tip, 16 ring tip, 20 pinky tip, 0 wrist).

---

### Task 1: Scaffold, camera stage, fake tracker, start screen

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.ts`, `src/types.ts`, `src/input/camera.ts`, `src/input/fakeTracker.ts`, `src/render/stage.ts`, `e2e/start.spec.ts`, `playwright.config.ts`, `.gitignore`

**Interfaces:**
- Produces:
  - `src/types.ts`: `type Vec2={x:number;y:number}`; `type GestureLabel='None'|'Closed_Fist'|'Open_Palm'|'Pointing_Up'|'Thumb_Down'|'Thumb_Up'|'Victory'|'ILoveYou'`; `interface Hand{side:'Left'|'Right';lm:Vec2[] /*21*/;depth:number[] /*21 z*/;label:GestureLabel;score:number}`; `interface Frame{t:number /*ms*/;hands:Hand[];mask?:WebGLTexture|ImageBitmap|null}`; `type ModeId='membrane'|'dissolve'|'galaxy'`; `type EffectId='holo'|'bw-film'|'thermal'|'xray'|'matrix'|'pixel8'|'glitch'|'halftone'|'nightvision'|'kaleido'`.
  - `startCamera(): Promise<HTMLVideoElement>` (front camera, 1280×720 ideal, throws `CameraError` with `.reason: 'denied'|'missing'|'insecure'`).
  - `createFakeTracker(script:string): {next(t:number):Frame}` — scripts: `idle`, `open`, `victory-hold`, `ily-hold`, `two-hands-spread`, `fist`. Query `?mode=<ModeId>` sets the initial mode (dev/tests only). Background is a static image `public/fake-room.jpg` (author a neutral room photo-like gradient image) used instead of camera.
  - `class Stage{constructor(canvas:HTMLCanvasElement); setBackground(src:HTMLVideoElement|HTMLImageElement):void; addLayer(l:Layer):void; render(frame:Frame,dt:number):void}` with `interface Layer{update(frame:Frame,dt:number):void; object3d:THREE.Object3D}`. Orthographic camera, units = normalized screen (0..1). Background quad mirrored for selfie.

- [ ] **Step 1:** `git init`, `npm create vite@latest . -- --template vanilla-ts`, add deps `three @mediapipe/tasks-vision`, dev deps `vitest @playwright/test @types/three @vitejs/plugin-basic-ssl`. Commit "scaffold".
- [ ] **Step 2: Write failing e2e** `e2e/start.spec.ts`:
  - `start screen shows single start button`: load `/`, expect exactly one `button` with text `Bắt đầu`, no other visible text besides it.
  - `fake mode renders background after start`: load `/?fake=idle`, click `Bắt đầu`, wait 1 s, screenshot canvas; assert canvas pixel at center is not pure black.
  - `denied camera shows help`: load `/` with camera permission denied (Playwright context without `permissions: ['camera']` and with a stubbed `getUserMedia` rejecting `NotAllowedError`), click start, expect text containing `Cài đặt` and `Camera`.
- [ ] **Step 3:** Run `npx playwright test e2e/start.spec.ts --trace off` → FAIL.
- [ ] **Step 4:** Implement the files above. Denied message copy: `Chưa có quyền dùng camera. Vào Cài đặt › Safari › Camera, chọn Cho phép, rồi tải lại trang.` Start button hides itself and all text after success.
- [ ] **Step 5:** Run e2e → PASS. Commit "stage, camera, fake tracker, start screen".

### Task 2: Gesture core — smoothing, held signs, actions

**Files:**
- Create: `src/input/oneEuro.ts`, `src/gesture/holdSign.ts`, `src/gesture/actions.ts`, `tests/holdSign.test.ts`, `tests/actions.test.ts`, `tests/oneEuro.test.ts`

**Interfaces:**
- Consumes: `Frame`, `Hand`, `GestureLabel` (Task 1).
- Produces:
  - `class OneEuro{constructor(minCutoff=1.2,beta=0.02,dCutoff=1); filter(v:number,tMs:number):number}`; `smoothHand(prev:Hand|undefined,h:Hand,t:number):Hand` keeps per-side/per-landmark filters.
  - `createHoldSign(cfg:{label:GestureLabel;holdMs:number;gapMs?:number /*150*/}) : {update(f:Frame):{progress:number /*0..1*/;fired:boolean;hand?:Hand}}`. Fires once per hold; must release (label absent > gapMs) before firing again.
  - `createTapDetector(): {update(f:Frame):{tapped:boolean;at?:Vec2}}` — thumb tip (4) to middle tip (12) distance / hand size (wrist 0 → middle MCP 9) < 0.18 after being > 0.35, debounce 400 ms.
  - `createClapDetector(): {update(f:Frame):boolean}` — two hands, palm centers (mean of 0,5,9,13,17) distance / mean hand size drops below 0.6 with closing speed > 2.5 hand-sizes/s.
  - `createBurstDetector(): {update(f:Frame):{burst:boolean;hand?:Hand}}` — `Closed_Fist` for ≥ 250 ms then `Open_Palm` within 300 ms.
  - `waveVelocity(prev:Hand|undefined,h:Hand,dtMs:number):Vec2` — palm-center velocity in screen units/s.

- [ ] **Step 1: Write failing tests:**
  - `holdSign fires at 700ms`: Victory frames every 33 ms; `progress` at 350 ms ≈ 0.5 (±0.06); `fired` true first at the frame with t ≥ 700, false on later frames.
  - `holdSign survives 150ms gap` (Review Focus 1): Victory 0–400 ms, None 400–520 ms, Victory 520–760 ms → fires (accumulated held time counts only labelled frames; gap ≤ 150 does not reset).
  - `holdSign resets after 200ms gap`: Victory 0–400, None 400–600, Victory 600–1000 → no fire before 1300.
  - `holdSign cancels on release`: Victory 0–500 then None → never fires, progress returns to 0.
  - `holdSign no refire while held`: Victory 0–3000 → exactly one fire.
  - `thumbs down needs 1000ms`: `createHoldSign({label:'Thumb_Down',holdMs:1000})` not fired at 900, fired by 1033.
  - `tap detects thumb-middle touch` / `tap debounces 400ms`.
  - `clap needs two hands closing fast`; `slow approach is not a clap`.
  - `burst = fist then open`; `open without prior fist is not burst`.
  - `oneEuro reduces jitter`: noisy constant input → output std < 30% of input std.
- [ ] **Step 2:** `npx vitest run` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run` → PASS. Commit "gesture core".

### Task 3: Mode state machine

**Files:**
- Create: `src/app/modeMachine.ts`, `tests/modeMachine.test.ts`

**Interfaces:**
- Consumes: hold detectors (Task 2).
- Produces: `createModeMachine(initial:ModeId='membrane'): {state():{mode:ModeId;transition?:{from:ModeId;to:ModeId;t:number /*0..1*/}}; request(to:ModeId,nowMs:number):boolean; tick(nowMs:number):void}`. Transition duration 900 ms; requests during a transition are ignored; requesting the current mode is a no-op returning false.
- `wireSigns(machine, frame)` helper: Pointing_Up→membrane, Victory→dissolve, ILoveYou→galaxy via 700 ms holds.

- [ ] **Step 1: Failing tests:** `request switches with transition`, `transition finishes after 900ms`, `request during transition ignored`, `same mode is noop`, `victory hold switches to dissolve` (feeds Frames through `wireSigns`).
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS. Commit "mode machine".

### Task 4: Real tracker (MediaPipe)

**Files:**
- Create: `src/input/tracker.ts`, `tests/trackerMap.test.ts`
- Modify: `src/main.ts` (use real tracker unless `?fake=`)

**Interfaces:**
- Produces: `createTracker(video:HTMLVideoElement,opts:{segmentation:boolean}):Promise<{detect(tMs:number):Frame; setSegmentation(on:boolean):void}>`; `mapGestureResult(r:GestureRecognizerResult,mirror:boolean):Hand[]` (pure, tested).
- GestureRecognizer: `numHands: 2`, GPU delegate, `runningMode:'VIDEO'`, model `gesture_recognizer.task` from the MediaPipe CDN (pin the tasks-vision version in package.json and the WASM URL to the same version). ImageSegmenter `selfie_segmenter.tflite`, `outputConfidenceMasks:true`, only when `segmentation` on, run every other detection frame.
- Detection runs at most every 33 ms, decoupled from render; render uses latest smoothed Frame.

- [ ] **Step 1: Failing test** `mapGestureResult mirrors x and keeps 21 landmarks` with a hand-written result fixture; `None` category when gestures empty.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5: Manual phone check:** `npm run dev -- --host` (basic SSL), open on iPhone 14, log fps + labels to an on-screen debug overlay only when `?debug=1`. Expected: labels correct for ☝️ ✌️ 🤟 👎 ✊ 🖐 at 60 cm. Commit "mediapipe tracker".

### Task 5: Constellation hand + astrolabe hold ring

**Files:**
- Create: `src/render/starHand.ts`, `src/render/holdRing.ts`, `e2e/look.spec.ts`

**Interfaces:**
- Consumes: `Stage`, `Layer`, `Frame`, hold `progress`.
- Produces: `createStarHand(): Layer & {setTint(c:THREE.Color):void}`; `createHoldRing(): Layer & {set(progress:number,center:Vec2|null,radius:number):void}`.
- Bones: MediaPipe HAND_CONNECTIONS. Star sprite: one shader drawing a 4-point star with white core and amber halo; tip stars 2.7× joint size. Two passes: a soft dark-amber halo (normal blending, alpha 0.35) under an additive core so it reads on bright walls.
- Ring radius = 1.6 × hand size, centered on palm center; 72 ticks, 12 stars; lit count = floor(progress × 12); arc stroke from top clockwise.

- [ ] **Step 1: Failing e2e** `look.spec.ts › victory hold renders ring and stars`: `/?fake=victory-hold`, start, wait until t ≈ 470 ms in script, screenshot; compare to `e2e/__snapshots__/victory-hold.png` with `maxDiffPixelRatio: 0.02` (first run writes baseline — inspect it against `phac-thao/4-chom-sao-chi-hieu-ung.png` by eye before accepting).
- [ ] **Step 2–4:** fail → implement → accept baseline after visual check → pass. Commit "constellation hand and hold ring".

### Task 6: GPU particle field + mode glyphs

**Files:**
- Create: `src/render/particles.ts`, `src/render/glyphs.ts`, `tests/glyphs.test.ts`

**Interfaces:**
- Produces:
  - `createParticleField(renderer:THREE.WebGLRenderer,count:number): Layer & {setTargets(pos:Float32Array /*xy pairs, normalized*/,col?:Float32Array):void; setForces(f:{attract?:Vec2[];repel?:Vec2[];wind?:Vec2;swirl?:{c:Vec2;k:number}}):void; burst(c:Vec2,speed:number):void; setCount(n:number):void}`. Ping-pong float textures (`HalfFloatType` — iPhone WebGL2 supports it), position/velocity update in a fragment shader, points rendered with trail via previous-position line segment fade.
  - `glyphPoints(mode:ModeId,n:number):Float32Array` — deterministic point set: membrane = ring of 7 stars joined (hexagon + center), dissolve = 5 stars falling diagonal, galaxy = 2-arm logarithmic spiral. `flashGlyph(field,mode,center:Vec2)` plays 1 s: gather → hold 400 ms → scatter.
- Default count 40 000 (degrades in Task 11).

- [ ] **Step 1: Failing tests:** `glyphPoints returns n points within unit box`, `glyphPoints deterministic`, `galaxy glyph has two arms` (angles cluster into two groups).
- [ ] **Step 2–4:** fail → implement → pass. Add e2e screenshot `glyph-galaxy` via `?fake=ily-hold`. Commit "particles and glyphs".

### Task 7: Membrane mode

**Files:**
- Create: `src/modes/membrane/geometry.ts`, `src/modes/membrane/cloth.ts`, `src/modes/membrane/effects.ts`, `src/modes/membrane/index.ts`, `tests/membraneGeometry.test.ts`, `tests/cloth.test.ts`

**Interfaces:**
- Produces:
  - `boundaryFromHands(hands:Hand[]):{kind:'none'|'one'|'two';pts:Vec2[]}` — one hand: fingertips 4,8,12,16,20 when ≥ 3 fingers spread (tip-to-wrist > 0.9 hand size), ordered by angle around palm center. Two hands: merge into one polygon when the two closest tips are < 0.12 screen-width apart at start (latched `two` until a hand is lost) — order left-hand tips thumb→pinky then right-hand pinky→thumb, forming a convex-ish loop. One hand lost while `two` → fall back to `one` for the remaining hand.
  - `isTorn(prevArea:number,area:number,dtMs:number,stretch:number):boolean` — tear when stretch (perimeter / rest perimeter) > 2.6 or area growth > 3× per 100 ms.
  - `createCloth(n=24):{pin(boundary:Vec2[]):void; step(dt:number):void; positions():Float32Array; tearAt():Float32Array /*for particles*/}` — Verlet, 4 iterations, damping 0.985.
  - `EFFECTS: EffectId[]` in spec order; `effectShader(id:EffectId):string` (GLSL fragment sampling the camera texture); ripple uniform for switch animation (600 ms, from tap point).
  - Membrane mode `Layer & {onTap(at:Vec2):void}`; viewed-through area = cloth mesh, rim = thin-film iridescence by local stretch.
- [ ] **Step 1: Failing tests:**
  - `one spread hand gives 5-point loop`; `fist gives none`.
  - `two hands close merge to 10 points`; `two hands far apart at start stay two separate one-hand loops` (returns `one` for the dominant/most-recent hand — record choice: right hand).
  - `losing a hand during two falls back to one` (Review Focus 2) — no NaN, 5 points.
  - `isTorn at stretch 2.7`, `not torn at 2.0`.
  - `cloth stays within pinned boundary bbox after 120 steps`; `cloth has no NaN after boundary jump of 0.5`.
  - `EFFECTS order matches spec`.
- [ ] **Step 2–4:** fail → implement → pass. Add e2e `membrane-two-hands` screenshot via `?fake=two-hands-spread` with effect `holo`. Commit "membrane mode".

### Task 8: Dissolve mode

**Files:**
- Create: `src/modes/dissolve/erosion.ts`, `src/modes/dissolve/index.ts`, `tests/erosion.test.ts`

**Interfaces:**
- Consumes: `Frame.mask` (person confidence mask), particle field, burst/clap/hold detectors, `waveVelocity`.
- Produces: `createErosion(w=128,h=228):{wave(at:Vec2,vel:Vec2,r:number):void; burstFromShoulders(tMs:number):void; reassemble():void; step(dtMs:number):void; data():Float32Array /*0 intact..1 gone*/}`; CPU grid uploaded as texture each frame.
  - Wave: cells within r = 0.09 of palm path erode when |vel| > 0.6 screen/s, strength ∝ speed.
  - Burst: erosion front starts at shoulder band (y ≈ 0.62) and sweeps up to head over 1500 ms.
  - Reassemble (clap, or ✊ held 1000 ms): erosion decays to 0 over 1200 ms; particles fly back to sampled person pixels.
- Rendering: person pixels where erosion>0 emit amber dust particles (spawn proportional to new erosion), the eroded person area shows a **background plate**: keep a running background texture updated only where mask confidence < 0.2 (so the wall behind the person accumulates while they move); where never seen, fill with heavy blur of surrounding.
- [ ] **Step 1: Failing tests:** `wave erodes along path`, `slow wave erodes nothing`, `burst reaches head row by 1500ms`, `reassemble returns to zero by 1200ms`, `erosion values clamped 0..1`.
- [ ] **Step 2–4:** fail → implement → pass. Manual phone check: dust direction follows hand. Commit "dissolve mode".

### Task 9: Galaxy mode

**Files:**
- Create: `src/modes/galaxy/index.ts`, `tests/galaxy.test.ts`

**Interfaces:**
- Produces: `galaxyTargets(n:number,center:Vec2,radius:number,tilt:number,t:number):Float32Array` (2-arm log spiral, pure, tested); mode `Layer` with states `'galaxy'|'collapsing'|'blackhole'|'bang'`.
  - Open palm → galaxy on palm, radius 1.3 × hand size, tilt from palm normal (wrist→middle MCP vs. index MCP→pinky MCP).
  - Closed_Fist → collapse 600 ms → black hole: lens shader on camera texture `uv' = uv - k * dir / (r^2 + ε)` around fist, k ramps to 0.012, accretion ring (indigo→blue).
  - Burst (Task 2 detector) → big bang: particles `burst(center, 2.2)`, screen-wide stars, then regrow galaxy over 1500 ms.
- [ ] **Step 1: Failing tests:** `galaxyTargets n points around center`, `points within radius*1.05`, `rotates with t`.
- [ ] **Step 2–4:** fail → implement → pass. e2e screenshot `galaxy-open` via `?fake=open` with `&mode=galaxy`. Commit "galaxy mode".

### Task 10: Transitions, recording, sound

**Files:**
- Create: `src/modes/transitions.ts`, `src/record/recorder.ts`, `src/audio/sfx.ts`, `tests/recorder.test.ts`
- Modify: `src/main.ts`

**Interfaces:**
- Transitions (900 ms, driven by mode machine `transition.t`): membrane→dissolve = membrane tears, shards fly into body and start a burst erosion; dissolve→galaxy = dust swirls (`swirl` force) into palm, body reassembles behind; galaxy→membrane = big bang then particles converge onto fingertip stars; reverse pairs: generic gather-to-glyph-then-scatter. Every transition also calls `flashGlyph` for the target mode.
- `pickMime(isSupported:(m:string)=>boolean):string|null` — order `video/mp4;codecs=avc1`, `video/mp4`, `video/webm;codecs=vp9`, `video/webm`.
- `createRecorder(canvas:HTMLCanvasElement,deps:{isSupported,now,share}):{toggle():void; state():'idle'|'countdown'|'recording'|'saving'; onHidden():void}` — countdown 3 s (thumb-tip stars), `canvas.captureStream(60)`, no audio tracks, on stop builds `File` `chom-sao-<yyyyMMdd-HHmmss>.mp4|webm`, calls `navigator.share({files})` if `canShare`, else download link.
- `sfx`: `whoosh()`, `chime()`, `crackle()`, `glyph()`; `toggleMute()` on double-tap; AudioContext resumed on start button.
- [ ] **Step 1: Failing tests:** `pickMime prefers mp4`, `pickMime falls back to webm`, `pickMime null when none` (Review Focus 4) and `toggle does nothing when mime null`; `toggle runs countdown then records`; `stream has no audio tracks`; `onHidden while recording stops and saves` (Review Focus 5).
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Wire 👎 1000 ms hold → `recorder.toggle()`; red dot element shown only in `recording`. Manual phone check: record 10 s, save to Photos, plays, no sound, no dot in video. Commit "transitions, recording, sound".

### Task 11: Adaptive quality

**Files:**
- Create: `src/perf/quality.ts`, `tests/quality.test.ts`

**Interfaces:**
- Produces: `createQuality(levels=[{seg:'every2',particles:40000,bloom:0.5,trails:true},{seg:'every3',particles:40000,bloom:0.5,trails:true},{seg:'every3',particles:24000,bloom:0.5,trails:true},{seg:'every3',particles:24000,bloom:0.25,trails:true},{seg:'every3',particles:16000,bloom:0.25,trails:false}]):{sample(dtMs:number):void; level():number; config()}` — step down when 2-s rolling avg frame time > 18 ms; step up after 8 s under 14 ms; never change more than once per 2 s.
- [ ] **Step 1: Failing tests:** `degrades after sustained 20ms frames`, `does not degrade on one spike`, `recovers after 8s fast`, `rate-limited to one change per 2s`.
- [ ] **Step 2–4:** fail → implement → pass. Wire into stage/particles/tracker. Commit "adaptive quality".

### Task 12: Build, deploy, on-device acceptance

**Files:**
- Modify: `vite.config.ts` (base path for host), `README.md` (how to open on phone, Vietnamese)

- [ ] **Step 1:** `npm run build` → `dist/` with no errors; `npx vitest run` and `npx playwright test --trace off` all pass.
- [ ] **Step 2:** Ask the user which host (GitHub Pages / Vercel / Netlify) and deploy; confirm HTTPS URL.
- [ ] **Step 3: Acceptance on iPhone 14** (record a screen recording for the user): start → constellation hands; ☝️ ✌️ 🤟 each switch with glyph + transition; membrane one hand, two hands, all 10 effects via tap, tear; dissolve wave, burst, clap, ✊ hold; galaxy open, fist black hole, burst big bang; 👎 record 15 s, saved to Photos, silent, no UI in clip; fps overlay (`?debug=1`) ≥ 55 in every mode.
- [ ] **Step 4:** Commit "deploy".
