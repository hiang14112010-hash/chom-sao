import * as THREE from 'three';
import type { Frame, Vec2 } from '../../types';
import type { Stage } from '../../render/stage';
import { dist, handSize, palmCenter } from '../../handMath';
import type { ModeLayer, SfxLike } from '../mode';
import { createColorPicker, MEMBER_COLORS } from './colorSign';
import { createBreakWatch, createSwarm, type SwarmMode, type TileBox } from './swarm';
import { DEFAULT_CAPTION, defaultCrop, fitTexSize, imagePan, placeholderCanvas, type Crop } from './media';
import { createCaption } from './caption';
import { createConfetti } from './confetti';
import { createDotTile, createHalftoneSource, cropToUv } from './tile';
import { createSparkles } from './sparkles';

const TIPS = [4, 8, 12, 16, 20];
const SWAP_S = 0.45; // a colour change scatters the tile for this long

export type BunnyMedia = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;

/**
 * Bunny mode: the user's own bunny picture/video as a square halftone tile above the palm.
 * Moving the hand fast breaks it into dots that stream to the fingertips; a colour sign
 * re-forms it in that member's colour; two open hands show five tiles in a row.
 */
export function createBunnyMode(stage: Stage, sfx: SfxLike) {
  const group = new THREE.Group();
  const src = createHalftoneSource();
  let grid = 72;
  const swarm = createSwarm(grid);
  const tile = createDotTile(src, grid);
  const row = Array.from({ length: 5 }, () => tile.staticCopy());
  const sparkles = createSparkles();
  const caption = createCaption();
  caption.setText(DEFAULT_CAPTION);
  const confetti = createConfetti();
  group.add(confetti.points, ...row.map((r) => r.points), tile.points, caption.mesh, sparkles.points);
  [tile.points, sparkles.points, ...row.map((r) => r.points)].forEach((o) => (o.renderOrder = 20));

  const picker = createColorPicker();
  const watch = createBreakWatch();
  const color = new THREE.Color(MEMBER_COLORS[2]);
  const target = new THREE.Color(MEMBER_COLORS[2]);
  let presence = 0;
  let scaleK = 1;
  let t = 0;
  let isVideo = false;
  let colorIdx = 2;
  let swapUntil = -1;
  let fly = 0;
  let rowAmt = 0;
  let rowOn = false;
  let broken: 'tile' | 'broken' = 'tile';
  let mode: SwarmMode = 'tile';
  let box: TileBox | null = null;

  let lastMedia: [BunnyMedia, Crop | null] | null = null;
  const vcan = document.createElement('canvas');
  const vctx = vcan.getContext('2d')!;
  let decodedTime = -1;
  let videoCrop: Crop | null = null;
  let source: 'placeholder' | 'image' | 'video' = 'placeholder';
  function setMedia(el: BunnyMedia, crop: Crop | null) {
    lastMedia = [el, crop];
    source = el instanceof HTMLVideoElement ? 'video' : 'image';
    src.uMap.value?.dispose();
    isVideo = el instanceof HTMLVideoElement;
    let texture: THREE.Texture;
    let w: number;
    let h: number;
    if (isVideo) {
      // only the cropped square, drawn small each frame: a 4K clip would otherwise be uploaded
      // whole every frame (and alias under the dots)
      decodedTime = -1;
      videoCrop = crop;
      vcan.width = vcan.height = Math.min(512, 2 * grid);
      texture = new THREE.CanvasTexture(vcan);
      w = 1;
      h = 1;
    } else {
      const iw = el instanceof HTMLImageElement ? el.naturalWidth : el.width;
      const ih = el instanceof HTMLImageElement ? el.naturalHeight : el.height;
      // ~2 texels per dot across the crop: averages away a printed cover's own halftone
      const c = crop ?? defaultCrop(iw, ih);
      const want = Math.round(((2 * grid) / c.s) * (Math.max(iw, ih) / Math.min(iw, ih)));
      texture = new THREE.Texture(shrink(el, iw, ih, Math.min(512, Math.max(64, want))) as any);
      texture.needsUpdate = true;
      w = iw;
      h = ih;
    }
    texture.minFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    src.uMap.value = texture;
    src.uCrop.value = isVideo ? new THREE.Vector4(0, 0, 1, 1) : cropToUv(crop ?? defaultCrop(w, h), w, h);
  }

  /** Copy the cropped square of the playing video into the small canvas texture. */
  function drawVideo() {
    const v = lastMedia?.[0] as HTMLVideoElement;
    if (!v || v.readyState < 2 || !v.videoWidth) return;
    // Playback time may advance between decoded frames. Prefer the actual
    // frame counter and support browsers without playback quality metrics.
    const stamp = v.getVideoPlaybackQuality?.().totalVideoFrames || v.currentTime;
    if (stamp === decodedTime) return;
    const c = videoCrop ?? defaultCrop(v.videoWidth, v.videoHeight);
    const side = c.s * Math.min(v.videoWidth, v.videoHeight);
    vctx.drawImage(v, c.x * v.videoWidth, c.y * v.videoHeight, side, side, 0, 0, vcan.width, vcan.height);
    decodedTime = stamp;
    src.uMap.value!.needsUpdate = true;
  }
  setMedia(placeholderCanvas(), null);
  source = 'placeholder';

  /** Halve the picture step by step (each step averages 2×2 pixels) down to ≤ 512 px: smooths
   *  printed halftone dots and keeps iPhone under its texture limit. The last step lands on `max`. */
  function shrink(el: CanvasImageSource, w: number, h: number, max: number): CanvasImageSource {
    const fit = fitTexSize(w, h, max);
    let cur: CanvasImageSource = el;
    let cw = w;
    let ch = h;
    while (cw > fit.w || ch > fit.h) {
      const nw = Math.max(fit.w, Math.round(cw / 2));
      const nh = Math.max(fit.h, Math.round(ch / 2));
      const c = document.createElement('canvas');
      c.width = nw;
      c.height = nh;
      const g = c.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(cur, 0, 0, nw, nh);
      cur = c;
      cw = nw;
      ch = nh;
    }
    return cur;
  }

  const texSize = () => {
    const im = src.uMap.value?.image as { width?: number; height?: number } | undefined;
    return { w: im?.width ?? 0, h: im?.height ?? 0 };
  };

  const px = (v: Vec2) => ({ x: v.x * stage.width, y: v.y * stage.height });

  function tileTarget(frame: Frame): TileBox {
    const W = stage.width;
    const H = stage.height;
    const h = frame.hands[0];
    if (!h) return { cx: W / 2, cy: H * 0.68 + Math.sin(t * 0.8) * 8, side: W * 0.6 }; // below the face
    const hs = handSize(h) * H;
    const side = Math.min(W * 0.8, Math.max(W * 0.35, 3 * hs));
    const p = px(palmCenter(h));
    return {
      cx: Math.min(W - side / 2 - 8, Math.max(side / 2 + 8, p.x)),
      cy: Math.max(side / 2 + 10, p.y - hs * 1.45 - side / 2), // above the fingertips
      side,
    };
  }

  function update(frame: Frame, dt: number) {
    t += dt / 1000;
    if (presence <= 0.001) return;
    const W = stage.width;
    const H = stage.height;
    const dpr = stage.renderer.getPixelRatio();
    src.uTime.value = t;
    src.uDpr.value = dpr;

    const pk = picker.update(frame);
    if (pk.changed) {
      swapUntil = t + SWAP_S;
      sfx.chime();
    }
    if (pk.color !== colorIdx && t >= swapUntil - SWAP_S / 2) {
      colorIdx = pk.color;
      target.set(MEMBER_COLORS[colorIdx]);
    }
    color.lerp(target, Math.min(1, dt / 150));

    const hands = frame.hands;
    const h = hands[0];
    rowOn =
      hands.length >= 2 &&
      hands[0].label === 'Open_Palm' &&
      hands[1].label === 'Open_Palm' &&
      dist(palmCenter(hands[0]), palmCenter(hands[1])) > 0.2;
    // A repeated camera sample is not a new zero-speed observation.
    if (frame.fresh !== false) broken = watch.update(h && !rowOn ? palmCenter(h) : null, frame.t);

    const goal = tileTarget(frame);
    if (!box) box = { ...goal };
    const k = Math.min(1, dt / 120);
    box.cx += (goal.cx - box.cx) * k;
    box.cy += (goal.cy - box.cy) * k;
    box.side += (goal.side - box.side) * k;
    const shown: TileBox = { cx: box.cx, cy: box.cy, side: box.side * scaleK };

    let tips: Vec2[] = [];
    let ball: Vec2 | null = null;
    if (h && pk.ball) {
      mode = 'ball';
      ball = px(palmCenter(h));
    } else if (t < swapUntil) {
      // colour change: the tile bursts out to five points and comes back in the new colour
      mode = 'tips';
      tips = [0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2 + t;
        return { x: shown.cx + Math.cos(a) * shown.side * 0.55, y: shown.cy + Math.sin(a) * shown.side * 0.55 };
      });
    } else if (h && broken === 'broken') {
      mode = 'tips';
      tips = TIPS.map((i) => px(h.lm[i]));
    } else mode = 'tile';

    swarm.update(dt, mode, shown, tips, ball);
    tile.setPositions(swarm.pos);
    fly += ((mode === 'tile' ? 0 : 1) - fly) * Math.min(1, dt / 200);
    rowAmt += ((rowOn ? 1 : 0) - rowAmt) * Math.min(1, dt / 250);

    if (isVideo) drawVideo();
    const pan = isVideo ? { dx: 0, dy: 0, zoom: 1, tilt: 0 } : imagePan(t);
    src.uPan.value.set(pan.dx, pan.dy, pan.zoom, pan.tilt);
    tile.u.uCellPx.value = shown.side / grid;
    tile.u.uCellUv.value = 1 / grid;
    tile.u.uFly.value = fly;
    tile.u.uColor.value.copy(color);
    tile.u.uAlpha.value = presence * (1 - rowAmt);
    tile.points.visible = tile.u.uAlpha.value > 0.001;

    if (rowAmt > 0.005 && hands.length >= 2) {
      const a = px(palmCenter(hands[0]));
      const b = px(palmCenter(hands[1]));
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const side = Math.min(W / 5.6, 0.18 * Math.hypot(a.x - b.x, a.y - b.y));
      row.forEach((r, i) => {
        const hop = Math.abs(Math.sin(t * Math.PI * 1.75 + i * 0.6)) * side * 0.08;
        r.u.uCenter.value.set(mid.x + (i - 2) * side * 1.1, mid.y - hop);
        r.u.uSide.value = side;
        r.u.uCellPx.value = side / grid;
        r.u.uColor.value.set(MEMBER_COLORS[i]);
        r.u.uAlpha.value = presence * rowAmt;
        r.points.visible = true;
      });
    } else row.forEach((r) => (r.points.visible = false));

    caption.setColor(colorIdx);
    if (rowAmt > 0.5 && hands.length >= 2) {
      const r0 = row[2].u;
      const wC = Math.min(W * 0.95, r0.uSide.value * 5.5);
      caption.place(r0.uCenter.value.x, r0.uCenter.value.y + r0.uSide.value / 2 + 10, wC, presence * rowAmt);
    } else {
      // over the lower part of the tile, like the lettering across an album cover
      const wC = Math.min(W * 0.98, shown.side * 1.08);
      const cx = Math.min(W - wC / 2, Math.max(wC / 2, shown.cx));
      caption.place(cx, shown.cy + shown.side * 0.5 - wC * 0.4, wC, presence * (1 - fly) * (1 - rowAmt));
    }
    confetti.update(dt, W, H, presence, dpr);
    sparkles.update(t, shown, fly > 0.5 ? swarm.pos : null, fly, presence * (1 - rowAmt * 0.6), color, dpr);
  }

  const layer: ModeLayer & {
    setMedia: typeof setMedia;
    video(): HTMLVideoElement | null;
    setGrid(n: number): void;
    setCaption(s: string): void;
    refreshCaption(): void;
    state(): { color: number; mode: SwarmMode; row: boolean; tile: TileBox | null; dotsInTile: boolean; caption: string; confetti: number; source: string; fly: number; texSize: { w: number; h: number } };
  } = {
    id: 'bunny',
    object3d: group,
    setPresence(p) {
      presence = p;
      group.visible = p > 0.001;
    },
    setScale(k) {
      scaleK = k;
    },
    update,
    enter() {
      swarm.reset();
      watch.reset();
      broken = 'tile';
      fly = 0;
      box = null;
    },
    setMedia,
    /** The video to resume when the page comes back (iPhone pauses it in the background). */
    video: () => (isVideo ? (lastMedia?.[0] as HTMLVideoElement) : null),
    setCaption: (c: string) => caption.setText(c),
    refreshCaption: () => caption.refresh(),
    setGrid(n: number) {
      if (n === grid) return;
      grid = n;
      swarm.setGrid(n);
      tile.setGrid(n);
      row.forEach((r) => r.sync());
      if (lastMedia && source !== 'placeholder') setMedia(...lastMedia);
    },
    state() {
      let inside = !!box;
      if (box) {
        const half = (box.side * scaleK) / 2 + (box.side / grid) * 2;
        for (let i = 0; i < swarm.pos.length; i += 2)
          if (Math.abs(swarm.pos[i] - box.cx) > half || Math.abs(swarm.pos[i + 1] - box.cy) > half) {
            inside = false;
            break;
          }
      }
      return { color: colorIdx, mode, row: rowOn, tile: box, dotsInTile: inside, caption: caption.text(), confetti: confetti.count(), source, fly, texSize: texSize() };
    },
  };
  return layer;
}
