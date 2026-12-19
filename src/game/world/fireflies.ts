import * as THREE from 'three';
import type { FeatureDef } from '../features';
import { POOL } from './land';
import { CAVE, inCave, UPPER_POOL } from './outcropPlace';

/**
 * Fireflies: small lights that drift and blink. In the cave they are always there (it is always dark); outside they
 * come out as the light goes, over the water and along the woods, and are gone by day. Each is one point drawn as a
 * soft glow, added to what is behind it, so it lights the dark and is lost in daylight. See docs/outcrop.md.
 */

interface Fly {
  home: THREE.Vector3;
  /** How far it wanders from home, and how fast. */
  reach: number;
  pace: number;
  phase: number;
  /** When it glows: a blink every so often, each its own. */
  blinkEvery: number;
  blinkPhase: number;
  /** In the cave (always out) or outside (out at night). */
  cave: boolean;
}

function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,220,1)');
  grad.addColorStop(0.18, 'rgba(230,255,140,0.9)');
  grad.addColorStop(0.45, 'rgba(170,230,90,0.25)');
  grad.addColorStop(1, 'rgba(120,200,60,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export const firefliesFeature: FeatureDef = {
  name: 'fireflies',
  when: (world) => !world.alone,
  create: (world) => {
    let s = 4242;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const flies: Fly[] = [];
    const add = (x: number, y: number, z: number, reach: number, cave: boolean) =>
      flies.push({ home: new THREE.Vector3(x, y, z), reach, pace: 0.25 + rand() * 0.35, phase: rand() * 100, blinkEvery: 1.6 + rand() * 2.6, blinkPhase: rand() * 10, cave });
    // In the cave: along its line, more in the chambers than the passages, and not right at the mouth.
    for (let i = 0; i < 34; i++) {
      const p = CAVE[1 + Math.floor(rand() * (CAVE.length - 1))];
      const [x, z] = [p.x + (rand() - 0.5) * p.half * 1.4, p.z + (rand() - 0.5) * 2.5];
      if (inCave(x, z) < 0.3) continue;
      add(x, 0.5 + rand() * Math.min(2.6, p.roof - 0.8), z, 0.8, true);
    }
    // Outside, at night: over the upper pool and the pool by the house, and in the woods between.
    for (let i = 0; i < 28; i++) add(UPPER_POOL.x + (rand() - 0.5) * 10, 0.6 + rand() * 1.4, UPPER_POOL.z + 2 + rand() * 9, 2.2, false);
    for (let i = 0; i < 34; i++) add(POOL.x + (rand() - 0.5) * 16, 0.5 + rand() * 1.6, POOL.z + (rand() - 0.5) * 14, 2.4, false);
    for (let i = 0; i < 30; i++) add(-160 + (rand() - 0.5) * 26, 0.7 + rand() * 1.8, -14 + (rand() - 0.5) * 22, 2.8, false);

    const position = new Float32Array(flies.length * 3);
    const glow = new Float32Array(flies.length);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('glow', new THREE.BufferAttribute(glow, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: glowTexture() }, uSize: { value: 320 } }, // (At 120 they were specks, lost at night.)
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float glow;
        uniform float uSize;
        varying float vGlow;
        void main() {
          vGlow = glow;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          // (Kept between a few pixels and a fingertip: by distance alone, one near the lens filled the screen.)
          gl_PointSize = clamp(uSize * (0.35 + 0.65 * glow) / max(-mv.z, 0.5), 3.0, 22.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying float vGlow;
        void main() {
          if (vGlow < 0.02) discard;
          vec4 c = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(c.rgb * c.a * vGlow * 1.6, c.a * vGlow);
        }`,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 7;
    points.name = 'Fireflies';
    world.scene.add(points);

    return {
      api: { points, count: flies.length },
      hideInMirror: [points],
      update: ({ time }) => {
        // Outside: out as the light goes, all out at night, none by day.
        const night = 1 - THREE.MathUtils.smoothstep(world.daytime.light, 0.2, 0.55);
        flies.forEach((f, i) => {
          const t = time * f.pace + f.phase;
          position[i * 3] = f.home.x + Math.sin(t * 1.3) * f.reach + Math.sin(t * 3.1) * 0.15;
          position[i * 3 + 1] = f.home.y + Math.sin(t * 0.9 + 1.7) * 0.35;
          position[i * 3 + 2] = f.home.z + Math.cos(t * 1.1) * f.reach + Math.cos(t * 2.7) * 0.15;
          // A blink: a quick glow that fades, then dark for a while.
          const b = ((time + f.blinkPhase) % f.blinkEvery) / f.blinkEvery;
          const blink = b < 0.35 ? Math.sin((b / 0.35) * Math.PI) : 0;
          glow[i] = (0.12 + 0.88 * blink) * (f.cave ? 1 : night);
        });
        geometry.attributes.position.needsUpdate = true;
        geometry.attributes.glow.needsUpdate = true;
      },
    };
  },
};
