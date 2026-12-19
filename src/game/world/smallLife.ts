import * as THREE from 'three';
import type { FeatureDef } from '../features';
import { POOL, shoreAt, WATER_Y } from './land';
import type { Level } from './level';

/**
 * The smallest things that move: butterflies in the open, dragonflies over the pool, and leaves that
 * come down from the trees. They are only to be noticed: nothing is done with them, and they keep near
 * the hero, so a few are enough. They stay out of the rain, but for the leaves.
 */

const COUNT = { butterflies: 9, dragonflies: 4, leaves: 26 };
/** Butterflies are kept within this far of the hero. */
const NEAR = 11;

interface Flier {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  goal: THREE.Vector3;
  /** Seconds left of sitting still, with its wings opening and closing. */
  sits: number;
  beat: number;
  yaw: number;
  size: number;
}

/** One wing, hinged along z at x = 0 and reaching toward +x. White, for the copy's own colour. */
function wing(points: Array<[number, number]>, dark: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const edge = new THREE.Color(dark);
  for (let i = 1; i < points.length - 1; i++) {
    for (const [k, p] of [[0, points[0]], [1, points[i]], [2, points[i + 1]]] as Array<[number, [number, number]]>) {
      pos.push(p[0], 0, p[1]);
      const c = k === 0 ? new THREE.Color(1, 1, 1) : edge;
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const up = new Float32Array(pos.length);
  for (let i = 1; i < up.length; i += 3) up[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  return g;
}

export function createSmallLife(level: Level): { update: (dt: number, hero: { x: number; z: number; vx: number; vz: number }, rain: number) => void; butterflies: Flier[] } {
  const group = new THREE.Group();
  group.name = 'Small_Life';
  level.group.add(group);
  const paint = () => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x333333 });
  const copies = (geometry: THREE.BufferGeometry, count: number, material: THREE.Material = paint()) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  };
  const wings = copies(wing([[0, 0.004], [0.004, 0.02], [0.03, 0.036], [0.042, 0.024], [0.034, 0.004], [0.036, -0.016], [0.022, -0.03], [0.003, -0.014]], 0x8c8580), COUNT.butterflies * 2);
  const colours = [0xf3e36b, 0xf4f1e6, 0xe98a3a, 0x8fb4ea, 0xf3e36b, 0xe98a3a, 0xf4f1e6, 0x8fb4ea, 0xd96a4a];
  const body = new THREE.CapsuleGeometry(0.0032, 0.03, 2, 5).rotateX(Math.PI / 2);
  const bodies = copies(body, COUNT.butterflies, new THREE.MeshLambertMaterial({ color: 0x2c2420 }));
  const gauze = copies(wing([[0, 0.006], [0.05, 0.016], [0.062, 0.008], [0.05, 0.001], [0, 0.0]], 0xffffff), COUNT.dragonflies * 4, new THREE.MeshLambertMaterial({ color: 0xd6ecf2, side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false, forceSinglePass: true /* (see fx3d.ts) */ }));
  const darts = copies(new THREE.CapsuleGeometry(0.005, 0.085, 2, 6).rotateX(Math.PI / 2).translate(0, 0, -0.026), COUNT.dragonflies, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x10262c }));
  const leafShape = wing([[-0.052, 0], [-0.03, 0.013], [-0.008, 0.02], [0.016, 0.0165], [0.035, 0.0075], [0.056, 0], [0.035, -0.0075], [0.016, -0.0165], [-0.008, -0.02], [-0.03, -0.013]], 0xc8c8c8);
  // (Light comes through a leaf: it is not dark from below.)
  const thin = paint();
  thin.onBeforeCompile = (shader) => void (shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);'));
  const leaves = copies(leafShape, COUNT.leaves, thin);

  const flier = (): Flier => ({ at: new THREE.Vector3(0, -50, 0), speed: new THREE.Vector3(), goal: new THREE.Vector3(), sits: 0, beat: Math.random() * 6, yaw: Math.random() * 6, size: 0.85 + Math.random() * 0.45 });
  const butterflies = Array.from({ length: COUNT.butterflies }, flier);
  const dragonflies = Array.from({ length: COUNT.dragonflies }, flier);
  butterflies.forEach((_, i) => [0, 1].forEach((k) => wings.setColorAt(i * 2 + k, new THREE.Color(colours[i % colours.length]))));
  dragonflies.forEach((_, i) => darts.setColorAt(i, new THREE.Color([0x2f8fb0, 0x3aa06a, 0x2f8fb0, 0xb8452e][i % 4])));
  const falling = Array.from({ length: COUNT.leaves }, () => ({ at: new THREE.Vector3(0, -50, 0), turn: new THREE.Euler(), phase: Math.random() * 6, lies: 0, size: 0.8 + Math.random() * 0.6, floor: 0 }));
  falling.forEach((_, i) => leaves.setColorAt(i, new THREE.Color([0xc98a35, 0xa8642c, 0xd2ab4c, 0x8f9a44, 0xb5562c][i % 5])));

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const flap = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
  /** Out of the rain they are let back in one by one. */
  let out = 1;
  let time = 0;

  /** Somewhere low over open ground round the hero. */
  const somewhere = (hero: { x: number; z: number }, into: THREE.Vector3, least = 2) => {
    for (let i = 0; i < 6; i++) {
      const [a, r] = [Math.random() * 6.2832, least + Math.random() * (NEAR - least)];
      into.set(hero.x + Math.cos(a) * r, 0.18 + Math.random() * 0.9, hero.z + Math.sin(a) * r);
      if (shoreAt(into.x, into.z) > 0.3) break;
    }
  };

  const steer = (f: Flier, dt: number, fast: number, quick: number) => {
    const want = size.copy(f.goal).sub(f.at);
    const far = want.length();
    want.multiplyScalar(Math.min(fast, far * 2.5) / Math.max(far, 1e-3));
    f.speed.lerp(want, 1 - Math.exp(-quick * dt));
    f.at.addScaledVector(f.speed, dt);
    if (Math.hypot(f.speed.x, f.speed.z) > 0.08) {
      const to = Math.atan2(f.speed.x, f.speed.z);
      f.yaw += Math.atan2(Math.sin(to - f.yaw), Math.cos(to - f.yaw)) * (1 - Math.exp(-7 * dt));
    }
    return far;
  };

  const update = (dt: number, hero: { x: number; z: number; vx: number; vz: number }, rain: number) => {
    if (dt <= 0) return;
    time += dt;
    out += ((rain > 0.1 ? 0 : 1) - out) * (1 - Math.exp(-0.5 * dt));
    butterflies.forEach((f, i) => {
      const here = out * COUNT.butterflies > i + 0.2;
      const away = Math.hypot(f.at.x - hero.x, f.at.z - hero.z);
      if (away > NEAR + 6) {
        // The hero has gone on: it turns up again ahead, out at the edge.
        somewhere(hero, f.at, NEAR - 2);
        somewhere(hero, f.goal);
        f.sits = 0;
      }
      const shy = away < 1.3 && Math.hypot(hero.vx, hero.vz) > 0.5;
      if (f.sits > 0 && !shy) {
        f.sits -= dt;
        f.speed.set(0, 0, 0);
        f.beat += dt * 2.2;
      } else {
        if (shy || f.sits > 0) {
          f.sits = 0;
          f.goal.set(f.at.x + (f.at.x - hero.x) * 2, 1.3 + Math.random() * 0.6, f.at.z + (f.at.z - hero.z) * 2);
        }
        // (A crooked way there, as they fly.)
        f.at.x += Math.sin(time * 5.1 + i * 2) * 0.35 * dt;
        f.at.z += Math.cos(time * 4.3 + i * 3) * 0.35 * dt;
        f.at.y += Math.sin(time * 9 + i * 1.7) * 0.5 * dt;
        f.beat += dt * 34;
        if (steer(f, dt, 1.15, 2.5) < 0.12) {
          if (Math.random() < 0.4) f.sits = 2 + Math.random() * 5;
          somewhere(hero, f.goal);
        }
      }
      const open = f.sits > 0 ? 0.75 + 0.6 * Math.sin(f.beat) : 0.55 + 0.95 * Math.sin(f.beat);
      size.setScalar(here ? f.size * 1.25 : 0);
      q.setFromAxisAngle(Y, f.yaw);
      for (const s of [0, 1]) {
        flap.setFromAxisAngle(Z, s ? Math.PI - open : open);
        wings.setMatrixAt(i * 2 + s, m.compose(f.at, flap.premultiply(q), size));
      }
      bodies.setMatrixAt(i, m.compose(f.at, q, size));
    });
    dragonflies.forEach((f, i) => {
      const here = out * COUNT.dragonflies > i + 0.2 && Math.hypot(POOL.x - hero.x, POOL.z - hero.z) < 34;
      if (f.at.y < -10) f.at.set(POOL.x + i, WATER_Y + 0.5, POOL.z);
      // It hangs in one place, and then is in another.
      f.sits -= dt;
      if (f.sits <= 0) {
        f.sits = 0.8 + Math.random() * 2.4;
        const [a, r] = [Math.random() * 6.2832, 0.3 + Math.random() * 0.75];
        f.goal.set(POOL.x + Math.cos(a) * POOL.rx * r, WATER_Y + 0.22 + Math.random() * 0.6, POOL.z + Math.sin(a) * POOL.rz * r);
      }
      steer(f, dt, 4.2, 6);
      f.beat += dt * 95;
      size.setScalar(here ? f.size * 1.2 : 0);
      q.setFromAxisAngle(Y, f.yaw);
      darts.setMatrixAt(i, m.compose(f.at, q, size));
      for (let s = 0; s < 4; s++) {
        const beat = 0.1 + 0.4 * Math.sin(f.beat + (s > 1 ? 1.6 : 0));
        flap.setFromAxisAngle(Z, s % 2 ? Math.PI - beat : beat).premultiply(q);
        const p = new THREE.Vector3(0, 0.004, s > 1 ? -0.014 : 0.008).applyQuaternion(q).add(f.at);
        gauze.setMatrixAt(i * 4 + s, m.compose(p, flap, size));
      }
    });
    falling.forEach((l, i) => {
      if (l.lies > 0) l.lies -= dt;
      if (l.lies <= 0 && l.at.y <= l.floor) {
        // Let go by a tree near the hero that has leaves to lose.
        l.at.y = -50;
        const tree = level.trees[Math.floor(Math.random() * level.trees.length)];
        if (tree && /oak|birch/.test(tree.kind) && tree.blocker.y1 > 1.5 && Math.hypot(tree.x - hero.x, tree.z - hero.z) < 15) {
          const [a, r] = [Math.random() * 6.2832, Math.random() * 2 * tree.scale];
          l.at.set(tree.x + Math.cos(a) * r, (2.6 + Math.random() * 1.8) * tree.scale, tree.z + Math.sin(a) * r);
          l.floor = shoreAt(l.at.x, l.at.z) < 0 ? WATER_Y + 0.01 : 0.02;
          l.lies = 0;
        } else {
          leaves.setMatrixAt(i, GONE);
          return;
        }
      }
      if (l.at.y > l.floor) {
        // From side to side, quickest in the middle of each swing.
        const t = time * 2.1 + l.phase;
        l.at.x += (Math.cos(t) * 0.75 + 0.18) * dt;
        l.at.z += (Math.sin(t * 0.7) * 0.4 + 0.1) * dt;
        l.at.y -= (0.38 + 0.4 * Math.abs(Math.cos(t))) * dt;
        l.turn.set(Math.sin(t * 0.7) * 0.5, t * 0.45, Math.cos(t) * 0.8);
        if (l.at.y <= l.floor) {
          l.at.y = l.floor;
          l.turn.x = l.turn.z = 0;
          l.lies = 6 + Math.random() * 10;
        }
      }
      size.setScalar(l.size * Math.min(1, l.lies > 0 ? l.lies : 1));
      leaves.setMatrixAt(i, m.compose(l.at, q.setFromEuler(l.turn), size));
    });
    for (const mesh of [wings, bodies, gauze, darts, leaves]) mesh.instanceMatrix.needsUpdate = true;
  };
  return { update, butterflies };
}

/** Small life as a feature (features.ts): not in the checks and labs that want the world quiet. `__GAME__.features.smallLife.api` is what `createSmallLife` gives. */
export const smallLifeFeature: FeatureDef = {
  name: 'smallLife',
  when: (world) => !world.alone,
  create: ({ level, hero, weather }) => {
    const life = createSmallLife(level);
    return { api: life, update: ({ dt }) => life.update(dt, hero, weather.rain) };
  },
};
