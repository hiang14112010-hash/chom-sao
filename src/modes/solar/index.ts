import * as THREE from 'three';
import type { Frame, Vec2 } from '../../types';
import type { Stage } from '../../render/stage';
import { createParticleField } from '../../render/particles';
import { glowTexture } from '../../render/space';
import type { ModeEvents, ModeLayer, SfxLike } from '../mode';
import { createSolarScene, type PlanetNode } from './scene';
import { createHud, type HudTarget } from './hud';
import { createGrabber, THROW_SPEED, type Body } from './grab';
import { createFlights } from './throw';
import { orbitPosition, SUN_RADIUS, type PlanetId } from './data';

const HOLD_DIST = 10; // world units in front of the camera
const GROW_MS = 300;
const RETURN_MS = 700;
const REAPPEAR_MS = 600;
const PALE = new Set<PlanetId>(['saturn', 'uranus', 'venus']);
const TINT: Record<PlanetId, string> = {
  mercury: '#b8b2aa', venus: '#e8c48a', earth: '#7fb2ff', mars: '#e0703a',
  jupiter: '#d9b48a', saturn: '#e6d3a0', uranus: '#a8e8ea', neptune: '#5f86ff',
};

type Hold = { id: PlanetId; side: string; at: Vec2; target: Vec2; start: number };
type Return = { id: PlanetId; from: THREE.Vector3; fromScale: number; start: number };

/**
 * Solar System mode: a cinematic system over the darkened camera. Pinch a planet to lift it
 * (it grows, follows the hand, shows its facts); fling it to throw — it can smash into other
 * planets or fall into the Sun; lost planets come back on their orbits after 3 s.
 */
export function createSolarMode(stage: Stage, sfx: SfxLike) {
  const solar = createSolarScene(stage);
  let presence = 0;
  stage.addPass(solar.scene, solar.camera, () => presence > 0.002);

  const group = new THREE.Group(); // 2D (ortho) effects on top: HUD, flashes, shockwaves
  const hud = createHud(stage);
  group.add(hud.object3d);
  const debris = createParticleField(stage, 6000, 61);
  debris.setOpacity(0);
  debris.setPointSize(4.2);
  group.add(debris.object3d);

  const flashes: { mesh: THREE.Mesh; ring: THREE.Mesh; start: number; x: number; y: number; size: number }[] = [];
  const flashGeo = new THREE.PlaneGeometry(1, 1);
  const ringTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(128, 128, 96, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.55, 'rgba(255,235,200,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();

  function explode(at: Vec2, ids: PlanetId[], power = 1) {
    const n = debris.capacity;
    const pos = new Float32Array([at.x, at.y]);
    const vel = new Float32Array(n * 2);
    let s = 17;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      // mostly slow embers, a few fast streaks: exponential speeds read as a real blast
      const sp = (40 + -Math.log(Math.max(1e-4, r())) * 230) * power;
      vel[i * 2] = Math.cos(a) * sp;
      vel[i * 2 + 1] = Math.sin(a) * sp;
    }
    debris.setTargets(null);
    debris.place(pos, vel);
    const col = new THREE.Color(TINT[ids[0]]).lerp(new THREE.Color(TINT[ids[1] ?? ids[0]]), 0.5);
    debris.setColor(new THREE.Color('#fff1d0'), { camMix: 0, white: 0.5, color2: col.clone().lerp(new THREE.Color('#ff8a3a'), 0.45) });
    debris.setTrails(true);
    debris.setForces({ damping: 0.955, noise: 60, wind: { x: 0, y: 0 }, spring: 0, swirl: null });
    debris.setOpacity(1);
    debrisT = 0;
    const mesh = new THREE.Mesh(
      flashGeo,
      new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#fff2d6', transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
    );
    const ring = new THREE.Mesh(
      flashGeo,
      new THREE.MeshBasicMaterial({ map: ringTex, color: '#ffd9a0', transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
    );
    mesh.renderOrder = ring.renderOrder = 35;
    group.add(mesh, ring);
    flashes.push({ mesh, ring, start: now, x: at.x, y: at.y, size: 260 * power });
    sfx.tear();
  }

  let grabber = createGrabber();
  const flights = createFlights();
  const holds = new Map<PlanetId, Hold>();
  const returning = new Map<PlanetId, Return>();
  const lost = new Set<PlanetId>();
  const reappear = new Map<PlanetId, number>();
  let now = 0;
  /** Grabbing only while Solar is the active mode (not while it fades out). */
  let active = false;
  let debrisT = -1;
  let sunFlare = 0;

  const studioDir = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  function setFade(p: number) {
    solar.setAlpha(p);
  }

  function heldRadiusPx(h: Hold) {
    const k = Math.min(1, (now - h.start) / GROW_MS);
    const ease = 1 - Math.pow(1 - k, 3);
    const p = solar.byId.get(h.id)!;
    const startR = solar.screenOf(p).r;
    return startR + (stage.width * 0.3 - startR) * ease;
  }

  function screenAxis(p: PlanetNode): { x: number; y: number } {
    const a = new THREE.Vector3(0, 1, 0).applyQuaternion(p.node.spin.parent!.getWorldQuaternion(new THREE.Quaternion()));
    p.node.holder.getWorldPosition(tmp);
    const s0 = tmp.clone().project(solar.camera);
    const s1 = tmp.clone().add(a.multiplyScalar(0.5)).project(solar.camera);
    const dx = (s1.x - s0.x) * stage.width;
    const dy = -(s1.y - s0.y) * stage.height;
    const l = Math.hypot(dx, dy) || 1;
    return { x: dx / l, y: dy / l };
  }

  const api: ModeLayer & {
    heldIds(): PlanetId[];
    lostIds(): PlanetId[];
    screenTargets(): Record<string, Vec2>;
    scene: typeof solar;
  } = {
    id: 'solar',
    object3d: group,
    scene: solar,
    heldIds: () => [...holds.keys()],
    lostIds: () => [...lost],
    screenTargets() {
      const out: Record<string, Vec2> = {};
      for (const p of solar.planets) {
        const s = solar.screenOf(p);
        out[p.data.id] = { x: s.x / stage.width, y: s.y / stage.height };
      }
      return out;
    },
    setScale(k) {
      solar.root.scale.setScalar(k);
    },
    setPresence(p) {
      presence = p;
      if (p >= 1) active = true;
      setFade(p);
      group.visible = p > 0.002;
    },
    enter() {
      active = true;
    },
    exit() {
      active = false;
      grabber = createGrabber();
      // drop everything gently
      for (const h of holds.values()) startReturn(h.id);
      holds.clear();
    },
    update(frame: Frame, dt: number) {
      if (presence <= 0.002) return;
      now += dt;
      const held = new Set<PlanetId>([...holds.keys(), ...returning.keys(), ...flights.active().map((f) => f.id)]);
      solar.update(dt, held);
      studioDir.set(-0.5, 0.4, 0.75).normalize().applyQuaternion(solar.camera.quaternion);

      // bodies a hand or a flight can touch: planets on their orbits, on screen
      const bodies: Body[] = [];
      for (const p of solar.planets) {
        if (held.has(p.data.id) || lost.has(p.data.id)) continue;
        const s = solar.screenOf(p);
        if (!s.behind) bodies.push({ id: p.data.id, x: s.x, y: s.y, r: s.r });
      }
      if (typeof window !== 'undefined' && (window as any).__fakeInput) (window as any).__solarTargets = api.screenTargets();

      // hands
      if (active && presence > 0.5) {
        for (const e of grabber.update(frame, { w: stage.width, h: stage.height }, bodies, now)) {
          if (e.type === 'grab') {
            returning.delete(e.id);
            holds.set(e.id, { id: e.id, side: e.side, at: { ...e.at }, target: { ...e.at }, start: now });
            sfx.chime();
          } else if (e.type === 'move') {
            const h = holds.get(e.id);
            if (h) h.target = { ...e.at };
          } else if (e.type === 'release') {
            const h = holds.get(e.id);
            holds.delete(e.id);
            if (!h) continue;
            const speed = Math.hypot(e.vel.x, e.vel.y);
            if (speed > THROW_SPEED) {
              flights.launch(e.id, h.at, e.vel, heldRadiusPx(h), now);
              sfx.whoosh();
            } else startReturn(e.id);
          }
        }
      }

      // held planets follow the pinch, big, studio-lit
      const hudTargets: HudTarget[] = [];
      for (const h of holds.values()) {
        const k = Math.min(1, dt / 70);
        h.at.x += (h.target.x - h.at.x) * k;
        h.at.y += (h.target.y - h.at.y) * k;
        const p = solar.byId.get(h.id)!;
        const rPx = heldRadiusPx(h);
        placeAtScreen(p, h.at, rPx, HOLD_DIST);
        p.node.uniforms.uStudio.value += (1 - p.node.uniforms.uStudio.value) * Math.min(1, dt / 200);
        p.node.uniforms.uStudioDir.value.copy(studioDir);
        p.node.uniforms.uFlash.value = 0;
        hudTargets.push({ data: p.data, x: h.at.x, y: h.at.y, r: rPx, axis: screenAxis(p), reveal: Math.min(1.5, (now - h.start) / 900) });
      }
      hud.set(hudTargets);

      // flights
      const sunS = solar.screenOfPoint(new THREE.Vector3(0, 0, 0), SUN_RADIUS);
      for (const e of flights.step(dt, bodies, sunS, { w: stage.width, h: stage.height }, now)) {
        if (e.type === 'hit') {
          lost.add(e.id).add(e.other);
          explode(e.at, [e.id, e.other], 1.1);
        } else if (e.type === 'sun') {
          lost.add(e.id);
          sunFlare = 1;
          sfx.whoosh();
        } else lost.add(e.id);
      }
      for (const f of flights.active()) {
        const p = solar.byId.get(f.id)!;
        placeAtScreen(p, { x: f.x, y: f.y }, f.r, HOLD_DIST + 4);
        p.node.uniforms.uStudio.value *= Math.pow(0.5, dt / 300);
      }

      // returning to orbit
      for (const [id, r] of returning) {
        const p = solar.byId.get(id)!;
        const k = Math.min(1, (now - r.start) / RETURN_MS);
        const e = 1 - Math.pow(1 - k, 3);
        const o = orbitPosition(p.data, solar.time(), p.phase);
        const to = new THREE.Vector3(o.x, 0, o.z);
        p.node.holder.position.copy(r.from).lerp(to, e);
        p.node.holder.scale.setScalar(r.fromScale + (p.data.radius - r.fromScale) * e);
        p.node.uniforms.uStudio.value = 1 - e;
        if (k >= 1) returning.delete(id);
      }

      // lost planets: hidden, then reappear on their orbit
      for (const id of flights.respawnDue(now)) {
        lost.delete(id);
        const rp = solar.byId.get(id)!;
        rp.node.uniforms.uStudio.value = 0; // back under the Sun's light
        reappear.set(id, now);
        sfx.chime();
      }
      for (const p of solar.planets) {
        const id = p.data.id;
        let alpha = lost.has(id) ? 0 : 1;
        const ra = reappear.get(id);
        if (ra !== undefined) {
          const k = Math.min(1, (now - ra) / REAPPEAR_MS);
          alpha = k;
          if (!held.has(id)) p.node.holder.scale.setScalar(p.data.radius * (0.3 + 0.7 * k));
          if (k >= 1) reappear.delete(id);
        }
        p.node.holder.visible = alpha > 0.001;
        p.node.uniforms.uAlpha.value = alpha * presence;
        // pale maps wash out under the studio key light; keep them in range
        p.node.uniforms.uGain.value = PALE.has(id) ? 1 - 0.18 * p.node.uniforms.uStudio.value : 1;
      }

      // sun swallow flare
      sunFlare = Math.max(0, sunFlare - dt / 600);
      solar.sun.uniforms.uFlare.value = sunFlare * 0.8;

      // explosion effects
      if (debrisT >= 0) {
        debrisT += dt;
        debris.setOpacity(Math.max(0, 1 - debrisT / 1600));
        if (debrisT > 1600) debrisT = -1;
      }
      debris.update(frame, dt);
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        const k = (now - f.start) / 650;
        if (k >= 1) {
          group.remove(f.mesh, f.ring);
          (f.mesh.material as THREE.Material).dispose();
          (f.ring.material as THREE.Material).dispose();
          flashes.splice(i, 1);
          continue;
        }
        const fs = f.size * (0.6 + k * 0.8);
        f.mesh.position.set(f.x, f.y, 0);
        f.mesh.scale.set(fs, fs, 1);
        (f.mesh.material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - k, 2);
        const rs = f.size * (0.2 + k * 2.4);
        f.ring.position.set(f.x, f.y, 0);
        f.ring.scale.set(rs, rs, 1);
        (f.ring.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
      }
      hud.update(frame, dt);
    },
  };

  function placeAtScreen(p: PlanetNode, at: Vec2, rPx: number, dist: number) {
    const w = solar.worldAt(at, dist);
    p.node.holder.position.copy(solar.root.worldToLocal(w));
    p.node.holder.scale.setScalar(solar.radiusFor(rPx, dist));
  }

  function startReturn(id: PlanetId) {
    const p = solar.byId.get(id)!;
    returning.set(id, { id, from: p.node.holder.position.clone(), fromScale: p.node.holder.scale.x, start: now });
  }

  return api;
}
