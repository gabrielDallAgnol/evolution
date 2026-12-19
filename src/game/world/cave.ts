import * as THREE from 'three';
import type { FeatureDef } from '../features';
import { unlitLight } from './daytime';
import { CAVE_LINE, inCave, OUTCROP, SHAFT } from './outcropPlace';
import { paintedStone } from './rocks/paintedStone';
import { rockMaterial, setRockSkin } from './rocks/rockMaterial';
import { splitForRays } from './raySplit';
import { growIvy, ivyMaterial } from './ivy';

/**
 * The cave inside the outcrop's hill (step 4 of docs/episodes-one-and-two.md; docs/outcrop.md): where the hero wakes,
 * and the way out to the falls. One shell of rock along the cave's line (outcropPlace.ts CAVE), seen from inside:
 * a flat floor, walls, and a rounded roof, uneven everywhere. Dark but for the daylight at the mouth and under a crack
 * in the waking chamber's roof, with a beam of light coming down through it. What is solid is the outcrop's
 * (outcrop.ts): the whole hill but the cave.
 */

const hash = (x: number, y: number, z: number) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return v - Math.floor(v);
};
const noise = (x: number, y: number, z: number) => {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [x - i, y - j, z - k].map((f) => f * f * (3 - 2 * f));
  const c = (a: number, b: number, d: number) => hash(i + a, j + b, k + d);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
};

/**
 * The shell: a ring of points round the cave at each step of its line, joined to the next. Across each ring the floor
 * is flat and a little above the ground (it covers the forest floor that runs under the hill), the walls rise from
 * it and the roof is rounded over; the far end is closed. Faces turn inward.
 */
function shellGeometry(): THREE.BufferGeometry {
  const around = 30;
  const position: number[] = [];
  const shade: number[] = [];
  const index: number[] = [];
  const line = CAVE_LINE;
  line.forEach((p, i) => {
    const q = line[Math.min(line.length - 1, i + 1)];
    const o = line[Math.max(0, i - 1)];
    const [dx, dz] = [q.x - o.x, q.z - o.z];
    const long = Math.hypot(dx, dz) || 1;
    // Across the cave, to its left as one goes in.
    const [sx, sz] = [-dz / long, dx / long];
    for (let k = 0; k <= around; k++) {
      const a = (k / around) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const lump = 1 + 0.16 * (noise(p.x * 0.7 + c * 2, p.z * 0.7, s * 2) - 0.5) + 0.08 * (noise(p.x * 2.1, p.z * 2.1 + c, s * 3) - 0.5);
      let across: number;
      let y: number;
      if (s >= 0) {
        // Walls and roof: an arch, a little squared at its feet.
        across = c * p.half * lump;
        y = 0.06 + Math.pow(s, 0.8) * p.roof * lump;
      } else {
        // The floor: flat, out to the walls.
        // (Out under the walls: to the walls' feet only, the forest floor showed through the gap as a green strip.)
        across = c * p.half * 1.3;
        // (6 cm over the ground, no less: nearer, the forest floor under the hill showed through it in patches.)
        y = 0.06 + 0.012 * (noise(p.x * 3, p.z * 3, c) - 0.5);
      }
      position.push(p.x + sx * across, y, p.z + sz * across);
      // Hollows and the roof darker; the floor in between.
      const light = s >= 0 ? 0.75 + 0.25 * lump - 0.15 * s : 0.85;
      shade.push(light, light, light);
    }
    if (i < line.length - 1) {
      for (let k = 0; k < around; k++) {
        const a0 = i * (around + 1) + k;
        const b0 = a0 + around + 1;
        index.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
      }
    }
  });
  // Close the far end: a fan to the middle of the last ring.
  const last = line.length - 1;
  const centre = position.length / 3;
  const end = line[last];
  position.push(end.x, end.roof * 0.4, end.z);
  shade.push(0.6, 0.6, 0.6);
  for (let k = 0; k < around; k++) index.push(last * (around + 1) + k, centre, last * (around + 1) + k + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** The beam of daylight through the crack: a cone of warm light, brightest at the top and gone before the floor. */
function beamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uUnlit: unlitLight, uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vToEye;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vToEye = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uUnlit; uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vToEye;
      void main() {
        // Soft at its sides (where the cone is seen edge on), fading down, a little dust moving in it.
        float side = abs(dot(normalize(vNormal), normalize(vToEye)));
        float dust = 0.85 + 0.15 * sin(vUv.x * 40.0 + uTime * 0.6) * sin(vUv.y * 13.0 - uTime * 0.4);
        float a = side * side * smoothstep(0.0, 0.75, vUv.y) * 0.45 * dust * uUnlit;
        gl_FragColor = vec4(vec3(1.0, 0.94, 0.78) * a, a);
      }`,
  });
}

export const caveFeature: FeatureDef = {
  name: 'cave',
  create: (world) => {
    const group = new THREE.Group();
    group.name = 'Cave';
    world.level.group.add(group);

    // The roof of the waking chamber, at the crack.
    const shaftRoof = CAVE_LINE.reduce((a, p) => (Math.hypot(p.x - SHAFT.x, p.z - SHAFT.z) < Math.hypot(a.x - SHAFT.x, a.z - SHAFT.z) ? p : a)).roof;
    const mouth = new THREE.Vector3(OUTCROP.x, 1.2, OUTCROP.z - 0.5);
    const paint = rockMaterial({
      moss: 0.25,
      cave: {
        dark: 0.2,
        lights: [
          // The mouth: daylight through the falls, reaching some way in.
          { at: mouth, reach: 9, strength: 0.95 },
          // The crack: a pool of light under it, and on the walls round it.
          { at: new THREE.Vector3(SHAFT.x, 0.6, SHAFT.z), reach: 5.0, strength: 1.5 },
          { at: new THREE.Vector3(SHAFT.x, shaftRoof * 0.7, SHAFT.z), reach: 3.2, strength: 0.5 },
        ],
      },
    });
    setRockSkin(paint, paintedStone(3), 3.5);
    paint.side = THREE.DoubleSide;
    const shell = new THREE.Mesh(shellGeometry(), paint);
    shell.name = 'Cave_Shell';
    // (No sun's shadows inside: the trees on the hill threw their leaves' shadows onto the walls. The dark is the cave's own.)
    shell.receiveShadow = false;
    group.add(shell);

    // The crack in the roof, bright with the day, and the beam down from it.
    const crack = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 9).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xfff6dc, side: THREE.DoubleSide })
    );
    crack.scale.set(1.6, 1, 0.55);
    crack.position.set(SHAFT.x, shaftRoof - 0.15, SHAFT.z);
    crack.rotation.y = 0.5;
    crack.name = 'Cave_Crack';
    group.add(crack);
    const beamPaint = beamMaterial();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.5, shaftRoof - 0.1, 20, 1, true), beamPaint);
    beam.position.set(SHAFT.x + 0.25, (shaftRoof - 0.1) / 2, SHAFT.z + 0.2);
    beam.rotation.z = 0.06;
    beam.renderOrder = 6;
    beam.name = 'Cave_Beam';
    group.add(beam);

    // ----- Plants where the daylight comes in: the house's ivy (ivy.ts), on walls and floor, near the mouth and the crack -----
    const shaftFloor = new THREE.Vector3(SHAFT.x, 0, SHAFT.z);
    void ivyMaterial().then((leaf) => {
      if (!leaf) return;
      const lit = (p: THREE.Vector3) => p.distanceTo(mouth) < 6.5 - 0.4 * p.y || Math.hypot(p.x - shaftFloor.x, p.z - shaftFloor.z) < 3.6 - 0.25 * p.y;
      // On the walls; and on the floor, smaller and fewer (as large, they lay over it like a carpet).
      group.add(growIvy([shell], leaf, { tries: 9000, seed: 5, size: [0.35, 0.7], cover: 0.42, patchScale: 0.9, facing: [-0.2, 0.9], where: lit }));
      group.add(growIvy([shell], leaf, { tries: 2500, seed: 6, size: [0.18, 0.36], cover: 0.28, patchScale: 1.4, facing: [0.9, 1.01], where: lit }));
    });

    // ----- Walking: the floor at its own height (on the ground under it, the feet sank into it by its 6 cm) -----
    const FLOOR = 0.06;
    for (let z = OUTCROP.z - OUTCROP.depth; z < OUTCROP.z + 1; z += 0.5) {
      let run: number | null = null;
      for (let x = OUTCROP.x - OUTCROP.halfWidth; x <= OUTCROP.x + OUTCROP.halfWidth; x += 0.5) {
        const inside = inCave(x + 0.25, z + 0.25) > -0.1 && z + 0.25 < OUTCROP.z;
        if (inside && run === null) run = x;
        if (!inside && run !== null) {
          world.level.surfaces.push({ x0: run, x1: x, z0: z, z1: z + 0.5, y0: FLOOR, y1: FLOOR });
          run = null;
        }
      }
      if (run !== null) world.level.surfaces.push({ x0: run, x1: OUTCROP.x + OUTCROP.halfWidth, z0: z, z1: z + 0.5, y0: FLOOR, y1: FLOOR });
    }

    // ----- The camera keeps inside the rock that is seen, not only the boxes of what is solid -----
    for (const tile of splitForRays(shell, 4)) {
      tile.visible = false;
      group.add(tile);
      world.level.cameraSolids.push(tile);
    }

    // A body may go past the thicket at the woods' edge into the cave (level.ts).
    world.level.beyond = (x, z) => inCave(x, z) > -0.3;

    return {
      api: { group, shell },
      // (No sky to mirror in here, and nothing of it is seen from outside.)
      hideInMirror: [group],
      placeName: (x, z) => (inCave(x, z) > -0.2 && z < OUTCROP.z - 0.5 ? 'The cave' : null),
      update: ({ time }) => {
        beamPaint.uniforms.uTime.value = time;
      },
    };
  },
};
