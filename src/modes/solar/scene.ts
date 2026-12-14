import * as THREE from 'three';
import type { Stage } from '../../render/stage';
import { createDimmer, createSky, createStarfield } from '../../render/space';
import { PLANETS, orbitPosition, type PlanetData, type PlanetId } from './data';
import { createBelt, createOrbit, createPlanet, createSun } from './bodies';
import type { Vec2 } from '../../types';

/** Camera elevation above the orbital plane (degrees) and distance. */
const ELEV = 24;
const FOV = 38;

export interface PlanetNode {
  data: PlanetData;
  node: ReturnType<typeof createPlanet>;
  phase: number;
  orbitLine: THREE.Line;
}

/**
 * The solar system as a 3D scene drawn in its own pass over a darkened camera image.
 * World: Sun at the origin, orbits in the XZ plane, camera looking down at ELEV degrees.
 */
export function createSolarScene(stage: Stage) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, stage.width / stage.height, 0.1, 400);
  // backdrop (darkened camera + sky) is its own scene, drawn first, with a wide lens so the
  // Milky Way isn't magnified into blobs
  const backdrop = new THREE.Scene();
  const skyCam = new THREE.PerspectiveCamera(80, stage.width / stage.height, 0.1, 200);
  const root = new THREE.Group();
  scene.add(root);

  const dimmer = createDimmer();
  const sky = createSky();
  const stars = createStarfield();
  backdrop.add(dimmer.mesh, sky.mesh, stars.points);

  const sun = createSun();
  root.add(sun.group);
  const belt = createBelt();
  root.add(belt.mesh);

  const phases = [0.4, 2.1, 3.6, 5.2, 1.1, 2.8, 4.4, 0.2];
  const planets: PlanetNode[] = PLANETS.map((data, i) => {
    const node = createPlanet(data);
    const orbitLine = createOrbit(data.orbit, data.orbit > 9 ? 0.14 : 0.2);
    root.add(orbitLine, node.holder);
    return { data, node, phase: phases[i], orbitLine };
  });
  const byId = new Map<PlanetId, PlanetNode>(planets.map((p) => [p.data.id, p]));

  /** Frame the system: fit the inner system + Jupiter across the portrait width; outer orbits run off the edges. */
  function frame() {
    camera.aspect = stage.width / stage.height;
    skyCam.aspect = camera.aspect;
    skyCam.updateProjectionMatrix();
    const halfW = 8.4; // world half-width that must fit horizontally
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV) / 2) * camera.aspect);
    const dist = halfW / Math.tan(hfov / 2);
    const e = THREE.MathUtils.degToRad(ELEV);
    camera.position.set(0, Math.sin(e) * dist, Math.cos(e) * dist);
    camera.lookAt(0, -0.6, 0);
    camera.updateProjectionMatrix();
  }
  frame();

  let t = 0;
  const tmp = new THREE.Vector3();

  return {
    scene,
    camera,
    backdrop,
    skyCam,
    root,
    planets,
    byId,
    sun,
    dimmer,
    sky,
    stars,
    setAlpha(a: number) {
      sun.setAlpha(a);
      belt.uniforms.uAlpha.value = a;
      for (const p of planets) (p.orbitLine.material as THREE.LineBasicMaterial).opacity = (p.data.orbit > 9 ? 0.14 : 0.2) * a;
    },
    /** Screen position (px) and radius (px) of a world point with a world radius. */
    screenOfPoint(v: THREE.Vector3, radius: number) {
      const dist = v.distanceTo(camera.position);
      const s = v.clone().project(camera);
      const pxPerUnit = stage.height / (2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      return { x: (s.x * 0.5 + 0.5) * stage.width, y: (1 - (s.y * 0.5 + 0.5)) * stage.height, r: radius * pxPerUnit };
    },
    /** Advance orbits/spins. `heldIds` are skipped (their position is driven elsewhere). */
    update(dtMs: number, held: Set<PlanetId> = new Set()) {
      t += dtMs / 1000;
      frame();
      sun.uniforms.uTime.value = t;
      sun.surface.rotation.y = t * 0.05;
      belt.update(t);
      for (const p of planets) {
        p.node.spin.rotation.y = (t / p.data.spinSec) * Math.PI * 2;
        if (held.has(p.data.id)) continue;
        const o = orbitPosition(p.data, t, p.phase);
        p.node.holder.position.set(o.x, 0, o.z);
      }
      sky.mesh.rotation.y = t * 0.004;
      stars.points.rotation.y = t * 0.004;
      stars.uniforms.uTime.value = t;
      stars.uniforms.uDpr.value = stage.renderer.getPixelRatio();
      skyCam.quaternion.copy(camera.quaternion);
    },
    time: () => t,
    /** Screen position (px) and on-screen radius (px) of a planet. */
    screenOf(p: PlanetNode): { x: number; y: number; r: number; behind: boolean } {
      p.node.holder.getWorldPosition(tmp);
      const dist = tmp.distanceTo(camera.position);
      const s = tmp.clone().project(camera);
      const pxPerUnit = stage.height / (2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      return {
        x: (s.x * 0.5 + 0.5) * stage.width,
        y: (1 - (s.y * 0.5 + 0.5)) * stage.height,
        r: p.node.holder.scale.x * pxPerUnit,
        behind: s.z > 1,
      };
    },
    /** World point at `dist` in front of the camera under screen point px. */
    worldAt(px: Vec2, dist: number): THREE.Vector3 {
      const ndc = new THREE.Vector3((px.x / stage.width) * 2 - 1, -(px.y / stage.height) * 2 + 1, 0.5);
      ndc.unproject(camera);
      const dir = ndc.sub(camera.position).normalize();
      return camera.position.clone().add(dir.multiplyScalar(dist));
    },
    /** World radius that shows as `px` pixels at distance `dist`. */
    radiusFor(px: number, dist: number) {
      return (px * 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / stage.height;
    },
  };
}

export type SolarScene = ReturnType<typeof createSolarScene>;
