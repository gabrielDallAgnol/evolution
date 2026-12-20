import * as THREE from 'three';
import { QUALITY } from '../quality';

/**
 * `?shadowreach=2`: the sun's shadows cover twice as far each way, on a map twice as wide (so as sharp), in full
 * quality: a trial of 20 December 2026 (docs/tooling-and-look-plan.md, prompt 9).
 */
const REACH = QUALITY.name === 'full' && typeof location !== 'undefined' ? Math.min(2, Math.max(1, Number(new URLSearchParams(location.search).get('shadowreach')) || 1)) : 1;
/** Half the width of the ground the sun's shadows cover, in metres. */
export const SHADOW_HALF = 13 * REACH;
/** Where the sun stands from what it lights: it comes in over the front of the house. */
export const SUN_OFFSET = new THREE.Vector3(-9, 18, 12);

/** How the game's picture is developed. */
export function setPicture(renderer: THREE.WebGLRenderer): void {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = QUALITY.softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}

/** The game's daylight. The creature lab uses the same, so a colour there is the colour in play. */
export function addDaylight(scene: THREE.Scene): THREE.DirectionalLight {
  scene.add(new THREE.HemisphereLight(0xc4d0e6, 0x4a433c, 1.7));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(QUALITY.shadowSize * REACH, QUALITY.shadowSize * REACH);
  const eye = sun.shadow.camera;
  eye.near = 1;
  eye.far = 55;
  eye.left = eye.bottom = -SHADOW_HALF;
  eye.right = eye.top = SHADOW_HALF;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.position.copy(SUN_OFFSET);
  scene.add(sun, sun.target);
  return sun;
}
