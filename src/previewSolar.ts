// Dev-only preview of the solar system scene (no tracking): ?held=earth&t=12
import * as THREE from 'three';
import { Stage } from './render/stage';
import { createFakeBackground } from './input/fakeTracker';
import { createSolarScene } from './modes/solar/scene';
import { createHud } from './modes/solar/hud';
import type { PlanetId } from './modes/solar/data';

const q = new URLSearchParams(location.search);
const stage = new Stage(document.getElementById('stage') as HTMLCanvasElement);
stage.setBackground(createFakeBackground(), false);
const solar = createSolarScene(stage);
stage.addPass(solar.backdrop, solar.skyCam);
stage.addPass(solar.scene, solar.camera);
const hud = createHud(stage);
stage.addLayer(hud);
const held = (q.get('held') as PlanetId) || null;
const heldSet = new Set<PlanetId>(held ? [held] : []);
solar.update(Number(q.get('t') ?? 12) * 1000);

function place() {
  if (!held) return;
  const p = solar.byId.get(held)!;
  const target = { x: stage.width * 0.5, y: stage.height * 0.5 };
  const dist = 10;
  const pos = solar.worldAt(target, dist);
  p.node.holder.position.copy(solar.root.worldToLocal(pos));
  p.node.holder.scale.setScalar(solar.radiusFor(stage.width * 0.27, dist));
  p.node.uniforms.uStudio.value = 1;
  p.node.uniforms.uStudioDir.value.set(-0.5, 0.4, 0.75).normalize().applyQuaternion(solar.camera.quaternion);
  const tilt = THREE.MathUtils.degToRad(p.data.tiltDeg);
  hud.set([{ data: p.data, x: target.x, y: target.y, r: stage.width * 0.27, axis: { x: Math.sin(tilt), y: -Math.cos(tilt) }, reveal: 1 }]);
}
place();

const frame = { t: 0, hands: [] };
let last = performance.now();
const loop = (now: number) => {
  const dt = q.has('still') ? 0 : now - last;
  last = now;
  solar.update(dt, heldSet);
  place();
  stage.render(frame, dt);
  requestAnimationFrame(loop);
};
THREE.DefaultLoadingManager.onLoad = () => setTimeout(() => ((window as any).__ready = true), 300);
document.fonts?.load('300 12px "JetBrains Mono"').then(() => place());
requestAnimationFrame(loop);
