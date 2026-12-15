# Bunny Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Galaxy mode with a Bunny mode: a square halftone tile of the user's own bunny picture/video that dances, breaks into fingertip-following particles, takes a member colour from a hand sign, with an English caption and falling confetti.

**Architecture:** ModeId `'galaxy'` becomes `'bunny'`. `src/modes/bunny/` holds pure logic (colour signs, swarm physics, crop/pan math, media store) plus three render pieces (dot tile, caption, confetti) that the mode composes into one `THREE.Group` in the main ortho scene. The halftone is computed on the GPU from an image/video texture; dot motion is CPU springs on Float32 arrays.

**Tech Stack:** Vite 8, TypeScript 7 strict, three.js 0.187, MediaPipe tasks-vision 1.4.0, vitest, Playwright (Chrome channel), `@fontsource/anton` (new).

**Spec:** `docs/superpowers/specs/2026-12-15-bunny-mode-design.md`

## Global Constraints

- The repo and the deployed site contain no NewJeans/ADOR image, video or redrawn character. Test media is generated in code.
- User media never leaves the browser: stored in IndexedDB `chom-sao` / store `bunny`, key `media`; crop + caption in localStorage `chom-sao.bunny`.
- Member colours, in order: green `#6dff86`, white `#ffffff`, pink `#ff8fd0`, blue `#7fe3ff`, yellow `#fff07a`.
- Sign → colour index: Open_Palm 0, Thumb_Up 1, ILoveYou 2, OK 3, Shaka 4; hold 300 ms. Closed_Fist = ball. Pointing_Up / Victory / Thumb_Down are never colour signs.
- Break when palm speed > 0.6 screen-heights/s; re-form after 500 ms below 0.25 H/s.
- Tile grid 96 / 72 / 56 by quality level; tile side ≈ 2.2 × hand size, above the palm; centred when no hand.
- Caption default `Celebrating 1 billion listeners`, font Anton, uppercase, vertical gradient member-dark → white, halftone-masked.
- Confetti ≈ 70 pieces, 5 member colours, low opacity, bunny mode only.
- Everything visible is drawn in the WebGL canvas (recorded), except the start-screen picker UI.
- Membrane and Solar behaviour unchanged.

## Review Focus

1. iPhone video picked (HEVC `.mov`): must play muted + `playsInline`, started from the Xong/Bắt đầu tap; a video that fails to play falls back to its first frame or the placeholder, never a black tile. (Task 6 e2e: media whose `play()` rejects → placeholder shown.)
2. Huge photo (12 MP): iOS caps texture size; image is redrawn to ≤ 1024 px canvas before upload. (Task 4 unit: `fitTexSize(4032,3024)` ≤ 1024.)
3. IndexedDB unavailable (private mode / throws): picker still works for this session, no crash. (Task 4 unit with a throwing fake store.)
4. Two hands showing different colour signs: the first hand in frame order wins; no flicker between colours. (Task 2 unit.)
5. Mode left mid-break (dots flying) then re-entered: tile re-forms cleanly, no dots stuck at old fingertips. (Task 5 e2e via `bunny-reenter` script.)

---

### Task 1: Galaxy → Bunny rename and removal

**Files:**
- Delete: `src/modes/galaxy/` (all), `tests/galaxy.test.ts`, `tests/galaxy3d.test.ts`
- Create: `src/modes/bunny/index.ts` (stub `createBunnyMode(stage, sfx): ModeLayer` with an empty Group, id `'bunny'`)
- Modify: `src/types.ts`, `src/app/modeMachine.ts` (ILoveYou→'bunny'), `src/app/app.ts`, `src/render/warp.ts` (drop solar↔galaxy special cases), `src/render/palette.ts` (bunny halo `#ff8fd0`, accent `#fff07a`), `src/render/glyphs.ts` (bunny glyph: head circle + two ears), `src/face/icons.ts` (galaxy weight → bunny), `src/perf/quality.ts` (`galaxyParticles` → `bunnyGrid`: 96,96,72,72,56), `src/render/space.ts`, `src/input/fakeTracker.ts` (`galaxy-reenter`→`bunny-reenter`; showcase ends on 🤟 bunny), README
- Test: `tests/modeMachine.test.ts`, `tests/warp.test.ts`, `tests/glyphs.test.ts`, `tests/quality.test.ts`, e2e `look/flow/fixes`

**Interfaces:**
- Produces: `ModeId = 'membrane' | 'solar' | 'bunny'`; `QualityLevel.bunnyGrid: number`; app calls `(modes.bunny as any).setGrid?.(q.bunnyGrid)`.

- [ ] Step 1: Update unit tests: modeMachine expects `'bunny'` for ILoveYou; warp tests use `'bunny'` and assert solar→bunny uses the generic curve (`scaleTo(0.5) > 0.6`); glyph test `bunny glyph has two ears` (points with y above head top exist on both sides of x=0); quality test asserts `LEVELS.map(l=>l.bunnyGrid)` = `[96,96,72,72,56]`.
- [ ] Step 2: `npx vitest run` → FAIL on those.
- [ ] Step 3: Do the rename/removal listed above; e2e galaxy snapshots removed, flow expects `'bunny'`, F4 test becomes "re-entering bunny" checking `#debug` contains `bunny`.
- [ ] Step 4: `npx vitest run` and `npx tsc --noEmit` → PASS; `npx playwright test e2e/flow.spec.ts e2e/fixes.spec.ts` → PASS.
- [ ] Step 5: Commit `galaxy → bunny: remove galaxy, stub bunny mode`.

### Task 2: Colour signs

**Files:**
- Create: `src/modes/bunny/colorSign.ts`
- Modify: `src/input/handPose.ts` (poses `ok`: ext `[1,0.85,1,1,1]`, label `None`, thumb tip on index tip like pinch; `shaka`: ext `[1,0,0,0,1]`, label `None`; `thumbUp`: ext `[1,0,0,0,0]`, label `Thumb_Up`)
- Test: `tests/bunnyColorSign.test.ts`

**Interfaces:**
- Produces: `MEMBER_COLORS: readonly string[]` (5, spec order); `signColor(h: Hand): number | null` (0..4); `createColorPicker(holdMs = 300): { update(f: Frame): { color: number; changed: boolean; ball: boolean } }` — starts at colour 2 (pink).

- [ ] Step 1: Tests: `signColor(poseHand(c,.11,'open'))===0`, `thumbUp`→1, `ily`→2, `ok`→3, `shaka`→4, `pointing`/`victory`/`thumbDown`/`fist`/`pinch`→null. Picker: 250 ms of `ok` → no change; 320 ms → `changed` once, color 3; fist → `ball:true`, colour unchanged; two hands (open first, shaka second) for 400 ms → colour 0 and never 4.
- [ ] Step 2: run → FAIL.
- [ ] Step 3: Implement. OK = thumb-tip↔index-tip distance < 0.35 × hand size AND middle, ring, pinky extended. Shaka = thumb and pinky extended, index/middle/ring curled. "Extended" = tip farther from wrist than PIP by > 0.15 × hand size. MediaPipe labels win for Open_Palm/Thumb_Up/ILoveYou.
- [ ] Step 4: run → PASS. Step 5: commit `bunny: colour signs`.

### Task 3: Swarm physics

**Files:**
- Create: `src/modes/bunny/swarm.ts`
- Test: `tests/bunnySwarm.test.ts`

**Interfaces:**
- Produces: `createBreakWatch(): { update(palm: Vec2 | null, t: number): 'tile' | 'broken' }` (speed in normalized-height units/s; thresholds from Global Constraints).
  `createSwarm(n: number): { pos: Float32Array /*px xy*/; setGrid(n): void; update(dt: number, mode: 'tile' | 'tips' | 'ball', tile: { cx, cy, side }, tips: Vec2[] /*px*/, ball: Vec2 | null): void }`. Dot i's tile home = grid cell `(i % g, floor(i / g))`; in `tips` mode dot i goes to tip `min(4, floor(col / g * 5))` plus an orbiting offset (radius 6–28 px, per-dot phase); ball radius ≤ 0.04 × side.

- [ ] Step 1: Tests: break watch — palm moving 0.8 H/s for 100 ms → `broken`; then still for 400 ms → still `broken`; 600 ms → `tile`; null palm → `tile`. Swarm — after 2 s of `tile` updates all dots within 1 px of home; switching to `tips` with tips at (100,100)…(500,100), after 2 s every dot is within 40 px of its tip and column 0 dots go to tip 0; `ball` → all within 0.04·side of ball centre.
- [ ] Step 2: FAIL. Step 3: implement (critically damped spring, stiffness varied ±30 % per dot so streams form). Step 4: PASS. Step 5: commit `bunny: swarm + break watch`.

### Task 4: Media, crop and motion math

**Files:**
- Create: `src/modes/bunny/media.ts`
- Test: `tests/bunnyMedia.test.ts`

**Interfaces:**
- Produces: `type Crop = { x: number; y: number; s: number }` (normalized to the media's shorter side… x,y = top-left in 0..1 of width/height, `s` = side as fraction of min(w,h)); `clampCrop(c: Crop, w: number, h: number): Crop`; `defaultCrop(w, h): Crop` (centred, largest square); `fitTexSize(w, h, max = 1024): { w: number; h: number }`; `imagePan(t: number): { dx: number; dy: number; zoom: number; tilt: number }` (|dx| ≤ 0.08, |dy| ≤ 0.04 hop at 105 BPM, zoom 1..1.12, |tilt| ≤ 0.06); `createMediaStore(idb?: IDBFactory | null): { save(f: Blob, type: string): Promise<void>; load(): Promise<{ blob: Blob; type: string } | null>; saveMeta(m: { crop: Crop | null; caption: string }): void; loadMeta(): { crop: Crop | null; caption: string } }`; `placeholderCanvas(): HTMLCanvasElement` (soft gradient + blob, no character).

- [ ] Step 1: Tests: `clampCrop` keeps the square inside for portrait/landscape and minimum `s` 0.2; `defaultCrop(1170,2532)` centred with `s=1`; `fitTexSize(4032,3024)` both ≤ 1024 keeping ratio; `imagePan` bounds over t∈[0,10 s]; store with `idb=null` → save resolves, load resolves `null`, meta round-trips via localStorage; meta default caption `Celebrating 1 billion listeners`.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS. Step 5: commit `bunny: media store, crop, pan`.

### Task 5: Bunny mode rendering

**Files:**
- Modify: `src/modes/bunny/index.ts`
- Create: `src/modes/bunny/tile.ts`, `src/modes/bunny/sparkles.ts`
- Modify: `src/input/fakeTracker.ts` (scripts `bunny-colors`: open→thumbUp→ily→ok→shaka 900 ms each; `bunny-break`: open hand still 800 ms, sweeps right fast 400 ms, holds 900 ms; `bunny-reenter`)
- Test: `e2e/bunny.spec.ts`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces: `createBunnyMode(stage, sfx): ModeLayer & { setMedia(src: TexImageSource | HTMLVideoElement, crop: Crop): void; setGrid(n: number): void; setCaption(s: string): void; state(): { color: number; mode: 'tile' | 'tips' | 'ball'; tile: { cx: number; cy: number; side: number } } }`. Exposed in fake mode via `window.__app.modes.bunny`.
- Tile shader: `THREE.Points`, per-dot attributes `aHome` (grid uv) + position from swarm; vertex shader samples `uMap` at crop uv (+ `imagePan` for images) → luminance `L`; size `= cell·(0.25+0.75·√L)`; colour `mix(dark, light, L)` where dark = member colour × 0.35, light = mix(member, white, 0.75); flying dots keep their last colour and twinkle. Five-tile row (two open hands): five extra `Points` sharing geometry, each its own colour/phase, between the palms, side = 0.18 × hand distance.
- Sparkles: ~40 4-point stars around the tile and on flying dots, twinkling.

- [ ] Step 1: e2e tests (fake mode, placeholder media): `?fake=open&mode=bunny&at=1500` → `state().mode==='tile'`, color 0, screenshot `bunny-tile.png`; `bunny-colors` sampled at 1000/1900/2800/3700/4600 ms → colours 0,1,2,3,4; `bunny-break` at 1100 ms → `'tips'`, at 2400 ms → `'tile'`; `two-hands-spread` at 1600 → screenshot `bunny-row.png`; `bunny-reenter` ends with `'tile'` and swarm dots within tile bounds.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS (`npx playwright test e2e/bunny.spec.ts --update-snapshots` once, then look at the PNGs yourself before accepting). Step 5: commit `bunny: halftone tile, swarm, row, sparkles`.

### Task 6: Caption and confetti

**Files:**
- Create: `src/modes/bunny/caption.ts`, `src/modes/bunny/confetti.ts`
- Modify: `package.json` (`@fontsource/anton`), `src/modes/bunny/index.ts`, `src/main.ts` (import `@fontsource/anton/400.css`; `await document.fonts.load('64px Anton')` before boot)
- Test: `tests/bunnyConfetti.test.ts`, `e2e/bunny.spec.ts`

**Interfaces:**
- Produces: `createCaption(): { mesh: THREE.Mesh; setText(s: string): void; setColor(i: number): void; place(cx: number, top: number, width: number, alpha: number): void }` (canvas texture, uppercase, gradient + halftone mask; alpha 0 while broken). `createConfetti(n = 70): { points: THREE.Object3D; update(dt: number, w: number, h: number): void; setAlpha(a: number): void }` and pure `stepConfetti(p: {x,y,vy,phase}[], dt, w, h)` (falls 30–70 px/s, wraps top when y > h).

- [ ] Step 1: unit: `stepConfetti` moves pieces down, wraps to y < 0 past the bottom, x sway bounded ±20 px. e2e: `?fake=open&mode=bunny&at=1500` screenshot `bunny-caption.png` (caption visible under the tile); `?caption=Hello` param overrides text (fake mode).
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS. Step 5: commit `bunny: caption + confetti`.

### Task 7: Bunny picker on the start screen

**Files:**
- Create: `src/ui/bunnyPicker.ts`
- Modify: `index.html` (`#pick-bunny` label + hidden file input `accept="image/*,video/*"`, `#caption-input`, `#crop` overlay with `#crop-box`, `#crop-done`), `src/style.css`, `src/main.ts`
- Test: `e2e/picker.spec.ts`

**Interfaces:**
- Consumes: `createMediaStore`, `clampCrop`, `defaultCrop`, `fitTexSize`, `createBunnyMode().setMedia/setCaption`.
- Produces: `initBunnyPicker(els, store): { media(): Promise<{ el: HTMLImageElement | HTMLVideoElement; crop: Crop } | null>; caption(): string }`. Crop overlay: drag moves, two-finger pinch or wheel resizes, `Xong` saves. Video element is `muted`, `loop`, `playsInline`; `play()` is called inside the Bắt đầu tap; on rejection the mode uses the placeholder.

- [ ] Step 1: e2e: set a generated 800×600 PNG on the input → crop overlay visible → drag box 50 px → Xong → reload → button says `Đã có thỏ ✓ · Đổi` and stored crop ≠ default; caption input "Hi" persists across reload; a video whose `play()` is stubbed to reject → app still starts, bunny tile uses placeholder (no console errors).
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS. Step 5: commit `bunny: picker + crop on start screen`.

### Task 8: Showcase, preview, docs

**Files:** `src/input/fakeTracker.ts` (showcase: membrane → ✌️ solar grab → 🤟 bunny → colour signs → fast sweep break → re-form), README (bunny controls, media privacy note), `phac-thao/xem-truoc-tho.mp4` (recorded with the placeholder).

- [ ] Step 1: Update showcase; Step 2: `npx vitest run`, `npx tsc --noEmit`, `npx playwright test` → all PASS; Step 3: record preview with the existing recording flow; Step 4: commit `bunny: showcase + README`.
