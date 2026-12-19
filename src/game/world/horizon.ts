import * as THREE from 'three';
import type { FeatureDef } from '../features';
import { unlitLight } from './daytime';

/**
 * The horizon: the mountains far behind the woods, and the far air (`hazed`) that makes them far.
 * All that is left of the view from the cliff (vista.ts, removed with the cliff on 19 December 2026;
 * see docs/episodes-one-and-two.md). Scenery only: nothing here is walked on, touched or shadowed.
 */

/** Height the mountains' feet are measured from: well under the woods, so their feet are never seen. */
const BELOW = -120;

const hash = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const noise = (x: number, z: number): number => {
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const [u, v] = [x - i, z - j];
  const [a, b] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)];
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
};

const HAZE = /* glsl */ `
#ifdef USE_FOG
  // Air between here and there: thinner than the fog the near world uses, and grown with it.
  float haze = 1.0 - exp(-vFogDepth * uHaze / fogFar);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(haze, 0.0, 1.0));
#endif
`;

/**
 * Give a material the far air in place of the fog. `thickness` 1 is the valley's; the cliff uses less.
 * `unlit` is for what no light falls on (pictures, smoke, falling water): it is darkened at night
 * as the lights are (daytime.ts), where it would otherwise glow.
 */
export function hazed<M extends THREE.Material>(material: M, thickness = 1, more?: { key: string; change: (shader: THREE.WebGLProgramParametersWithUniforms) => void }, unlit = false): M {
  (material as unknown as { fog: boolean }).fog = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHaze = { value: 0.62 * thickness };
    if (unlit) shader.uniforms.uUnlit = unlitLight;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <fog_fragment>', (unlit ? 'gl_FragColor.rgb *= uUnlit;\n' : '') + HAZE)
      .replace('void main() {', `uniform float uHaze;${unlit ? '\nuniform float uUnlit;' : ''}\nvoid main() {`);
    more?.change(shader);
  };
  material.customProgramCacheKey = () => `hazed${thickness}${more?.key ?? ''}${unlit ? 'unlit' : ''}`;
  return material;
}

/**
 * The mountains behind home, as a painter puts them behind a landscape: three ridges one behind the
 * other, each a flat shape against the sky, paler and bluer the further off, with snow along the top
 * of the last. (They were a lit mesh with snow by slope: seen from the yard, a grey smear with streaks.)
 * The pass to the north-east is a dip in the last ridge. (Made for the view over the valley from the cliff,
 * removed on 19 December 2026: docs/episodes-one-and-two.md. Kept as the horizon.)
 */
export function mountains(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Mountains';
  const centre = { x: -150, z: 0 };
  const layers = [
    { r: 1900, top: 260, rough: 0.9, color: 0x4d5a4c, ridge: 0x5f6b58, reach: 1.75, seed: 3 },
    { r: 2900, top: 520, rough: 1.1, color: 0x6a7582, ridge: 0x7d8894, reach: 1.85, seed: 11 },
    { r: 4300, top: 1150, rough: 1.3, color: 0x8a95a6, ridge: 0xf0f3f6, reach: 1.95, seed: 23 },
  ];
  const c = new THREE.Color();
  layers.forEach((layer, k) => {
    const n = 420;
    const position: number[] = [];
    const colors: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= n; i++) {
      const a = -layer.reach + (2 * layer.reach * i) / n;
      // Peaks and saddles: sharp crests from folded noise, broad shoulders under them.
      const p = a * 7 + layer.seed;
      const crest = 1 - Math.abs(noise(p * 0.55, layer.seed) * 2 - 1);
      const shoulder = noise(p * 0.18 + 5, layer.seed * 2);
      const crag = noise(p * 2.2, layer.seed + 9) * 0.12 * layer.rough;
      // Dying away to the sides, where the valley opens.
      const k2 = Math.max(0, Math.min(1, (layer.reach - Math.abs(a)) / 0.9));
      const side = k2 * k2 * (3 - 2 * k2);
      let h = layer.top * ((k === 0 ? 0.55 : 0.35) + 0.65 * crest ** 1.4 * 0.7 + 0.45 * shoulder + crag) * side;
      if (k === 2) h -= layer.top * 0.55 * Math.exp(-(((a - 0.55) / 0.07) ** 2));
      const [sx, cz] = [Math.sin(a), -Math.cos(a)];
      const x = centre.x + sx * layer.r;
      const z = centre.z + cz * layer.r;
      // The foot well under the horizon, a row just under the ridge, and the ridge: the colour changes only
      // near the top, as snow lies on the last ridge and light catches the nearer ones.
      const snowy = k === 2 ? Math.min(1, Math.max(0, (h - layer.top * 0.8) / (layer.top * 0.3))) : 0;
      // (Ragged where it ends, as snow lies in gullies and not on the ribs between.)
      const cap = k === 2 ? (40 + 220 * snowy) * (0.6 + 0.8 * noise(p * 3.1, 2)) : 30 + h * 0.15;
      // (Where a ridge dies away it goes down under the valley's floor: left 40 m above it, its end stood as a slab on the horizon.)
      const topY = BELOW - 90 + (130 + h) * side;
      position.push(x, BELOW - 200, z, x, topY - cap, z, x, topY, z);
      c.set(layer.color).multiplyScalar(0.9);
      colors.push(c.r, c.g, c.b);
      c.set(layer.color);
      colors.push(c.r, c.g, c.b);
      c.set(layer.color).lerp(new THREE.Color(layer.ridge), k === 2 ? snowy : 0.45);
      colors.push(c.r, c.g, c.b);
      if (i < n) {
        const [a0, b0] = [i * 3, i * 3 + 3];
        index.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1, a0 + 1, b0 + 1, a0 + 2, a0 + 2, b0 + 1, b0 + 2);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(index);
    // Flat colour, as painted: the air between does the rest. (Lit, they would show the strips they are made of.)
    const mesh = new THREE.Mesh(geometry, hazed(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), [0.42, 0.2, 0.11][k], undefined, true));
    mesh.renderOrder = -2 - k;
    group.add(mesh);
  });
  return group;
}


/** The horizon as a feature (features.ts): the mountains, with no shadows, out of the pool's mirror's way as before. */
export const horizonFeature: FeatureDef = {
  name: 'horizon',
  create: ({ scene }) => {
    const group = mountains();
    group.traverse((o) => {
      o.castShadow = false;
      o.receiveShadow = false;
    });
    scene.add(group);
    return { api: group };
  },
};
