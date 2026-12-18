/**
 * The move stage: the hero's baked moves (public/assets/hero/moves, made in the pose lab: moveBook.ts) played on his
 * real body in the game's daylight, with the real slime and rabbit, and filmed. http://localhost:5173/?stage
 *
 * Nothing here works out a pose: every bone's turn in every frame is what the pose lab baked, after its rules judged
 * that frame. The stage only places things and moves the camera.
 *
 * From a script: `__STAGE__.film('berries')` records a scene to a video and returns it as a data address;
 * `__STAGE__.at('berries', 3.2)` shows one moment of it, to take a still. See docs/hero-moves.md.
 */
import * as THREE from 'three';
import { addDaylight, setPicture, SUN_OFFSET } from './daylight';
import { loadBodyGlb, loadStaticGlb } from './assets';
import { makeLog } from './woodcutting';
import { bushFor, BERRY, FRUIT_LOOK } from './food';
import { BASE_BODY } from './bodySkeleton';
import { tidySkinWeights } from './skinWeights';
import { PoseRig } from './poseRig';
import { PLACEHOLDER_TOOLS } from './equipment';
import { Slime } from './slime';
import { Rabbit } from './rabbit';
import type { Level } from './level';

interface Baked {
  name: string;
  fps: number;
  duration: number;
  loop: boolean;
  speed: number;
  bones: string[];
  frames: number[][];
  props: Record<string, number[][]>;
}

/** One move in a scene: from `start` seconds, played at `rate`, as many seconds as `hold` (a loop goes round). */
interface Part {
  move: string;
  start: number;
  hold?: number;
  /** Walking or running: he goes forward along +z at the move's own speed. */
  travel?: boolean;
  /** A second move it blends toward over its length (walk into run), at the same point of the stride. */
  into?: string;
}
interface Scene {
  parts: Part[];
  length: number;
  /** Where the camera is and looks, at a time (the hero's place given, for a scene where he travels). */
  camera: (t: number, hero: THREE.Vector3) => { from: THREE.Vector3; to: THREE.Vector3; fov: number };
  /** Which of the stage's things are out for it. */
  set: Array<'bush' | 'log' | 'slime' | 'rabbit' | 'belt'>;
  /** What the animals do, by time. */
  animals?: (t: number, dt: number) => void;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const smooth = (u: number) => {
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
};
/** A camera that goes from one place to another over a time, easing in and out. */
const dolly = (t: number, t0: number, t1: number, a: THREE.Vector3, b: THREE.Vector3) => a.clone().lerp(b, smooth((t - t0) / (t1 - t0)));
/** Round him at a height and distance, from one angle to another over the time, looking at a point. */
const orbit = (t: number, t0: number, t1: number, from: number, to: number, far: number, up: number, at: THREE.Vector3) => {
  const a = from + (to - from) * smooth((t - t0) / (t1 - t0));
  return at.clone().add(V(Math.sin(a) * far, up, Math.cos(a) * far));
};

export async function startMoveStage(): Promise<void> {
  document.getElementById('app')?.remove();
  document.getElementById('toast')?.remove();
  document.title = 'Move stage';
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';
  const said = document.createElement('div');
  said.style.cssText = 'position:fixed;left:8px;top:8px;font:13px ui-monospace,Menlo,monospace;color:#fff;z-index:2;text-shadow:0 1px 2px #000';
  document.body.appendChild(said);

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  setPicture(renderer);
  renderer.domElement.style.cssText = 'display:block';
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const sky = new THREE.Color(0xa9c3d8);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 14, 46);
  const sun = addDaylight(scene);
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.05, 120);

  // ----- The ground: a meadow with grass that shows the ground going by -----
  const grassTexture = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d')!;
    g.fillStyle = '#5f7a3f';
    g.fillRect(0, 0, 512, 512);
    let luck = 7;
    const chance = () => (luck = (Math.imul(luck, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 9000; i++) {
      const [x, y] = [chance() * 512, chance() * 512];
      const shade = 70 + chance() * 60;
      g.strokeStyle = `rgba(${shade * 0.8},${shade * 1.15},${shade * 0.45},${0.35 + chance() * 0.4})`;
      g.lineWidth = 1 + chance() * 1.5;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (chance() - 0.5) * 6, y - 4 - chance() * 8);
      g.stroke();
    }
    for (let i = 0; i < 140; i++) {
      g.fillStyle = `rgba(${90 + chance() * 30},${80 + chance() * 20},${50},0.35)`;
      g.beginPath();
      g.arc(chance() * 512, chance() * 512, 3 + chance() * 9, 0, Math.PI * 2);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(60, 60);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  })();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ map: grassTexture, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  // Tufts, stones and trees round about, for depth and for the ground to be seen going by.
  {
    let luck = 3;
    const chance = () => (luck = (Math.imul(luck, 1664525) + 1013904223) >>> 0) / 4294967296;
    const tuft = new THREE.ConeGeometry(0.05, 0.16, 5);
    const leaf = new THREE.MeshStandardMaterial({ color: 0x55743a, roughness: 0.9, flatShading: true });
    const stone = new THREE.MeshStandardMaterial({ color: 0x8b877c, roughness: 0.95, flatShading: true });
    const bark = new THREE.MeshStandardMaterial({ color: 0x5b4632, roughness: 1 });
    const crown = new THREE.MeshStandardMaterial({ color: 0x3d5e2e, roughness: 0.9, flatShading: true });
    for (let i = 0; i < 900; i++) {
      const [x, z] = [(chance() - 0.5) * 40, (chance() - 0.5) * 70 + 12];
      if (Math.hypot(x, z) < 1.4 || (Math.abs(x) < 0.7 && z > 0 && z < 30)) continue;
      const m = new THREE.Mesh(tuft, leaf);
      m.position.set(x, 0.07, z);
      m.scale.setScalar(0.6 + chance() * 1.2);
      m.castShadow = true;
      scene.add(m);
    }
    for (let i = 0; i < 40; i++) {
      const [x, z] = [(chance() - 0.5) * 30, (chance() - 0.5) * 60 + 12];
      if (Math.hypot(x, z) < 2 || Math.abs(x) < 1) continue;
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1 + chance() * 0.25, 0), stone);
      m.position.set(x, 0.04, z);
      m.rotation.set(chance() * 3, chance() * 3, 0);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
    }
    for (let i = 0; i < 70; i++) {
      const a = chance() * Math.PI * 2;
      const r = 9 + chance() * 26;
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r + 12];
      if (Math.abs(x) < 3) continue;
      const h = 3 + chance() * 4;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, h, 7), bark);
      trunk.position.set(x, h / 2, z);
      const top = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 + chance() * 1.2, 1), crown);
      top.position.set(x, h + 0.6, z);
      for (const m of [trunk, top]) {
        m.castShadow = true;
        scene.add(m);
      }
    }
  }

  // ----- The hero: his real body, placed on the ground as the pose lab places it -----
  // The body the hero wears (`?body=hero_base` for the one at a person's proportions: bodySkeleton.ts).
  const body = await loadBodyGlb(`armour/set_${BASE_BODY === 'none' ? 'hero_clean' : BASE_BODY}.glb`);
  if (!body) {
    said.textContent = 'The hero body could not be loaded.';
    return;
  }
  body.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    tidySkinWeights(m);
    m.castShadow = true;
    m.frustumCulled = false;
  });
  const hero = new THREE.Group();
  hero.add(body);
  scene.add(hero);
  const rig = new PoseRig(body);
  const bones = new Map<string, THREE.Bone>();
  body.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone);
  });
  const hipsBone = [...bones.values()].find((b) => /Hips$/.test(b.name))!;

  // A belt, round the top of the hips as his body is there, that the axe hangs from.
  const belt = (() => {
    rig.solve(rig.standing);
    const points: THREE.Vector3[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      points.push(rig.onSurface('Hips', 0.85, V(Math.sin(a), 0, Math.cos(a))).add(V(Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.006)));
    }
    const curve = new THREE.CatmullRomCurve3(points, true);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, 0.011, 6, true), new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.8 }));
    mesh.castShadow = true;
    hipsBone.updateWorldMatrix(true, false);
    mesh.applyMatrix4(hipsBone.matrixWorld.clone().invert());
    hipsBone.add(mesh);
    return mesh;
  })();

  // ----- Things -----
  const axe = PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')!.build!();
  axe.traverse((o) => (o.castShadow = true));
  // The game's fruit (food.ts): three berries round its middle, each with the game's ink line round it.
  const berry = (() => {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: FRUIT_LOOK.red, roughness: 0.35 });
    const ink = new THREE.MeshBasicMaterial({ color: 0x1b1412, side: THREE.BackSide });
    for (const k of [0, 1, 2]) {
      const a = k * 2.1 + 0.4;
      const at = V(Math.cos(a) * BERRY * 1.02, (k - 1) * BERRY * 0.35, Math.sin(a) * BERRY * 1.02);
      const one = new THREE.Mesh(new THREE.IcosahedronGeometry(BERRY, 2), skin);
      const line = new THREE.Mesh(new THREE.IcosahedronGeometry(BERRY + 0.006, 2), ink);
      one.position.copy(at);
      line.position.copy(at);
      g.add(one, line);
    }
    return g;
  })();
  // The game's own log (woodcutting.ts makeLog: an oak log, hung from its middle, lying along its own x). The moves have
  // the lab's log, a cylinder turned a quarter about z to lie along x: that turn is taken off again for the real one.
  // (A cylinder given the quarter turn again stood on end, upright in his hands: 18 December 2026.)
  const logModel = await loadStaticGlb('land/log_oak.glb');
  const log: THREE.Object3D = logModel ? makeLog(logModel) : new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.66, 18).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6e5236, roughness: 0.95 }));
  log.traverse((o) => (o.castShadow = true));
  const logTurn = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -Math.PI / 2);
  // The game's own bush (land/bush_a.glb, as forest.ts plants it), where the move has it (food.ts bushFor).
  const bushModel = await loadStaticGlb('land/bush_a.glb');
  const bush: THREE.Object3D = bushModel ?? new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8), new THREE.MeshStandardMaterial({ color: 0x3f6b32 }));
  bush.traverse((o) => (o.castShadow = o.receiveShadow = true));
  const bushes: THREE.Object3D[] = [];
  for (const thing of [axe, berry, log]) {
    thing.visible = false;
    scene.add(thing);
  }
  const level: Level = {
    group: new THREE.Group(),
    surfaces: [{ x0: -80, x1: 80, z0: -80, z1: 80, y0: 0, y1: 0 }],
    blockers: [],
    spawn: { x: 0, y: 0, z: 0 },
    cameraSolids: [],
    usables: [],
    trees: [],
    placeName: () => '',
  } as unknown as Level;
  /** The young slime he holds: the woods' slime at 0.55 of its size, 0.33 m across. */
  const slime = await Slime.make(0.55);
  const rabbit = await Rabbit.make(1);
  for (const c of [slime, rabbit]) if (c) scene.add(c.object);

  // ----- Moves -----
  const baked = new Map<string, Baked>();
  const load = async (name: string) => {
    if (!baked.has(name)) {
      // The body's own moves first (moves/<body>/), as the game reads them (bakedMoves.ts loadBakedMove); then the old
      // body's. (Read only from moves/, the stage played the old body's moves on hero_base: his hips 17 cm low, the skin of
      // his feet 13 to 18 cm under the ground, 18 December 2026.) Never an old copy: a move just baked.
      const file = name.replace(/ /g, '_');
      const own = BASE_BODY !== 'hero_clean' && BASE_BODY !== 'none' ? await fetch(`/assets/hero/moves/${BASE_BODY}/${file}.json`, { cache: 'no-store' }) : null;
      const ok = own?.ok && (own.headers.get('content-type') ?? '').includes('json');
      baked.set(name, await (ok ? own! : await fetch(`/assets/hero/moves/${file}.json`, { cache: 'no-store' })).json());
    }
    return baked.get(name)!;
  };
  /** Where each bone is turned at a time through a move: between the two frames either side, turned smoothly. */
  const sample = (b: Baked, t: number) => {
    const n = b.frames.length;
    const f = b.loop ? ((((t * b.fps) % n) + n) % n) : Math.min(n - 1, Math.max(0, t * b.fps));
    const i = Math.floor(f);
    const j = b.loop ? (i + 1) % n : Math.min(n - 1, i + 1);
    return { a: b.frames[i], b: b.frames[j], u: f - i, i, j };
  };
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  /** Put his bones as a move has them at a time; with `other`, blended toward that move at the same share of its loop. */
  const pose = (b: Baked, t: number, other?: Baked, share = 0) => {
    const s = sample(b, t);
    const o = other ? sample(other, (t / b.duration) * other.duration) : null;
    b.bones.forEach((name, k) => {
      const bone = bones.get(name);
      if (!bone) return;
      qa.fromArray(s.a, 3 + k * 4).slerp(qb.fromArray(s.b, 3 + k * 4), s.u);
      if (o) {
        const qc = new THREE.Quaternion().fromArray(o.a, 3 + k * 4).slerp(new THREE.Quaternion().fromArray(o.b, 3 + k * 4), o.u);
        qa.slerp(qc, share);
      }
      bone.quaternion.copy(qa);
    });
    const hips = V(s.a[0], s.a[1], s.a[2]).lerp(V(s.b[0], s.b[1], s.b[2]), s.u);
    if (o) hips.lerp(V(o.a[0], o.a[1], o.a[2]).lerp(V(o.b[0], o.b[1], o.b[2]), o.u), share);
    hipsBone.position.copy(hips);
    return s;
  };
  /** Where a thing is in a move at a time, in the hero's own frame; null when it is not out. */
  const propAt = (b: Baked, name: string, t: number): THREE.Matrix4 | null => {
    const rows = b.props[name];
    if (!rows) return null;
    const s = sample(b, t);
    const [ra, rb] = [rows[s.i], rows[s.j]];
    if (!ra?.length) return null;
    const r = rb?.length ? rb : ra;
    const at = V(ra[0], ra[1], ra[2]).lerp(V(r[0], r[1], r[2]), s.u);
    const q = new THREE.Quaternion().fromArray(ra, 3).slerp(new THREE.Quaternion().fromArray(r, 3), s.u);
    return new THREE.Matrix4().compose(at, q, V(1, 1, 1));
  };

  // ----- Scenes -----
  const SCENES: Record<string, Scene> = {
    walk: {
      // He walks toward and past the camera, which goes along beside him; then into a run.
      parts: [
        { move: 'walk', start: 0, hold: 3.5, travel: true },
        { move: 'walk', start: 3.5, hold: 1.2, travel: true, into: 'run' },
        { move: 'run', start: 4.7, hold: 3.3, travel: true },
      ],
      length: 8,
      camera: (t, h) => {
        // Alongside him, ahead at first and coming level as he speeds up, always on him.
        const side = V(2.6, 0.8, 1.6).lerp(V(3.0, 0.85, 0.2), smooth((t - 2) / 5));
        return { from: h.clone().add(side), to: h.clone().add(V(0, 0.85, 0.2)), fov: 32 };
      },
      set: [],
    },
    side: {
      // Exactly from his side, level with him, walking and then running: where a back held straight shows (the owner,
      // 17 December 2026). docs/gait-reference.md.
      parts: [
        { move: 'walk', start: 0, hold: 4, travel: true },
        { move: 'walk', start: 4, hold: 0.8, travel: true, into: 'run' },
        { move: 'run', start: 4.8, hold: 3.7, travel: true },
      ],
      length: 8.5,
      camera: (_t, h) => ({ from: h.clone().add(V(3.4, 0.9, 0)), to: h.clone().add(V(0, 0.85, 0)), fov: 30 }),
      set: [],
    },
    idle: {
      parts: [
        { move: 'idle', start: 0, hold: 8 },
        { move: 'stretch', start: 8 },
        { move: 'look at his hand', start: 12.6 },
        { move: 'idle', start: 15.7, hold: 3 },
      ],
      length: 18.5,
      camera: (t) => ({ from: t < 8 ? orbit(t, 0, 8, 0.55, -0.55, 3.3, 0.15, V(0, 0.9, 0)) : t < 12.6 ? dolly(t, 8, 12.6, V(1.8, 1.0, 3.2), V(-1.4, 0.9, 3.3)) : dolly(t, 12.6, 18.5, V(-1.2, 1.25, 1.6), V(-0.8, 1.2, 1.9)), to: t < 8 ? V(0, 0.88, 0) : t < 12.6 ? V(0, 1.02, 0) : V(-0.1, 1.08, 0.2), fov: t < 12.6 ? 32 : 30 }),
      set: ['belt'],
    },
    berries: {
      parts: [
        { move: 'eat a berry', start: 0 },
        { move: 'eat a low berry', start: 4.95 },
        { move: 'eat a high berry', start: 11.0 },
      ],
      length: 16.5,
      // From his left, a little behind, across him to the bush on his right: the game's bush is 1.8 m across, and from in
      // front of him on his right, where the camera was for a bush of 40 cm, it stood between him and the camera.
      camera: (t) =>
        t < 4.9
          ? { from: dolly(t, 0, 4.9, V(1.7, 2.0, 2.5), V(1.4, 1.95, 2.3)), to: V(-0.1, 0.95, 0.3), fov: 40 }
          : t < 11.0
            ? { from: dolly(t, 4.9, 11.0, V(1.6, 1.8, 2.3), V(1.5, 1.9, 2.1)), to: V(-0.15, 0.55 + 0.35 * smooth((t - 7) / 2), 0.3), fov: 42 }
            : { from: dolly(t, 11.0, 16.5, V(2.4, 1.5, 1.1), V(2.2, 1.5, 0.9)), to: V(-0.1, 1.3, 0.3), fov: 42 },
      set: ['bush', 'belt'],
    },
    axe: {
      parts: [
        { move: 'idle', start: 0, hold: 1 },
        { move: 'draw the axe', start: 1 },
        { move: 'put the axe back', start: 4.4 },
        { move: 'idle', start: 7.0, hold: 1.5 },
      ],
      length: 8.4,
      camera: (t) => ({ from: dolly(t, 0, 8.4, V(-2.2, 1.05, 2.0), V(-1.6, 0.95, 2.1)), to: V(-0.12, 0.9, 0.05), fov: 32 }),
      set: ['belt'],
    },
    log: {
      parts: [
        { move: 'pick up the log', start: 0.6 },
        { move: 'put the log down', start: 5.2 },
      ],
      length: 9.2,
      camera: (t) => ({ from: orbit(t, 0, 9.2, 0.95, 0.35, 3.2, 0.15, V(0, 0.8, 0.2)), to: V(0, 0.78, 0.2), fov: 32 }),
      set: ['log', 'belt'],
    },
    sit: {
      parts: [
        { move: 'idle', start: 0, hold: 1 },
        { move: 'sit on the floor', start: 1 },
        { move: 'stand up from the floor', start: 8.2 },
      ],
      length: 14.2,
      camera: (t) => {
        const y = 0.88 - 0.42 * smooth((t - 1.5) / 3.5) + 0.42 * smooth((t - 9.5) / 3.5);
        return { from: orbit(t, 0, 14.2, 0.8, 1.6, 3.2, 0.05, V(0, y, -0.15)), to: V(0, y, -0.15), fov: 32 };
      },
      set: ['belt'],
    },
    slime: {
      parts: [
        { move: 'pick up the slime', start: 0.8 },
        { move: 'put the slime down', start: 7.5 },
      ],
      length: 13.5,
      camera: (t) => ({ from: t < 6 ? dolly(t, 0, 6, V(2.1, 0.65, 2.6), V(1.5, 1.05, 2.0)) : dolly(t, 6, 13.5, V(1.4, 1.1, 1.9), V(2.1, 0.75, 2.4)), to: V(0, t < 6 ? 0.62 + 0.33 * smooth((t - 2) / 4) : 0.95 - 0.33 * smooth((t - 8) / 4), 0.25), fov: 32 }),
      set: ['slime', 'belt'],
    },
    rabbit: {
      parts: [
        { move: 'idle', start: 0, hold: 2.2 },
        { move: 'feed the rabbit', start: 2.2 },
        { move: 'idle', start: 11.1, hold: 2 },
      ],
      length: 13,
      camera: (t) => ({ from: t < 5 ? dolly(t, 0, 5, V(2.4, 0.85, 3.0), V(1.6, 0.6, 2.0)) : dolly(t, 5, 13, V(1.6, 0.6, 2.0), V(1.9, 0.8, 1.3)), to: V(-0.08, t < 5 ? 0.85 - 0.4 * smooth((t - 2) / 3) : 0.45 + 0.4 * smooth((t - 10) / 2.5), 0.35), fov: 32 }),
      set: ['rabbit', 'belt'],
    },
  };

  /** Which part of a scene is on at a time, and how far into it. */
  const partAt = (sc: Scene, t: number) => {
    let part = sc.parts[0];
    for (const p of sc.parts) if (t >= p.start) part = p;
    return part;
  };
  let travelled = 0;
  let lastT = 0;
  /** The stage as a scene has it at a time; `dt` is how long since the last frame shown (for the animals). */
  const show = async (name: string, t: number, dt: number) => {
    const sc = SCENES[name];
    for (const p of sc.parts) await load(p.move);
    if (p_into(sc)) await load(p_into(sc)!);
    const part = partAt(sc, t);
    const b = baked.get(part.move)!;
    const local = t - part.start;
    const into = part.into ? baked.get(part.into)! : undefined;
    const share = part.into ? smooth(local / (part.hold ?? 1)) : 0;
    // From one move into the next over a fraction of a second: the one before held where it ended (or going on, if
    // it loops) and the new one coming in, turn by turn. (Each move begins from his standing pose, the rest does not.)
    const index = sc.parts.indexOf(part);
    const before = index > 0 && !sc.parts[index - 1].into ? sc.parts[index - 1] : null;
    const BLEND = 0.35;
    let held: Map<THREE.Bone, THREE.Quaternion> | null = null;
    let heldHips: THREE.Vector3 | null = null;
    if (before && local < BLEND && before.move !== part.move) {
      const pb = baked.get(before.move)!;
      pose(pb, pb.loop ? t : Math.min(pb.duration, t - before.start));
      held = new Map([...bones.values()].map((bone) => [bone, bone.quaternion.clone()]));
      heldHips = hipsBone.position.clone();
    }
    // A loop is played from the scene's own clock so that a stride goes on through the change from walk to run.
    pose(b, b.loop ? t : local, into, share);
    if (held && heldHips) {
      const w = smooth(local / BLEND);
      for (const [bone, q] of held) bone.quaternion.copy(q.slerp(bone.quaternion, w));
      hipsBone.position.copy(heldHips.lerp(hipsBone.position, w));
    }
    // Going along: the ground goes by at the move's own speed (the feet stand still on it).
    if (part.travel) {
      const speed = b.speed + ((into?.speed ?? b.speed) - b.speed) * share;
      travelled += speed * Math.max(0, t - lastT);
    }
    lastT = t;
    hero.position.set(0, 0, travelled);
    // Things.
    belt.visible = sc.set.includes('belt');
    const holder = (m: THREE.Matrix4 | null, thing: THREE.Object3D, extra?: THREE.Quaternion) => {
      thing.visible = !!m;
      if (!m) return;
      m.decompose(thing.position, thing.quaternion, new THREE.Vector3());
      if (extra) thing.quaternion.multiply(extra);
      thing.position.add(hero.position);
    };
    holder(sc.set.includes('belt') ? propAt(b, 'axe', local) ?? axeOnBelt() : null, axe);
    holder(propAt(b, 'berry', local), berry);
    holder(sc.set.includes('log') ? propAt(b, 'log', local) : null, log, logTurn);
    for (const old of bushes) old.removeFromParent();
    bushes.length = 0;
    if (sc.set.includes('bush')) {
      const m = propAt(b, 'bush', local);
      if (m) {
        const one = bush.clone();
        m.decompose(one.position, new THREE.Quaternion(), new THREE.Vector3());
        one.position.y = 0;
        // (A move keeps where a thing is and its turn, not its size: the bush's comes from where its fruit hung, as it was
        // made, food.ts bushFor. Drawn at its own size, the high berry's bush was waist high and he picked from the air.)
        const fruit = propAt(b, 'berry', 0);
        one.scale.setScalar(fruit ? bushFor(new THREE.Vector3().setFromMatrixPosition(fruit)).scale : 1);
        one.position.add(hero.position);
        scene.add(one);
        bushes.push(one);
      }
    }
    // The slime: on the ground where the move has it, or in his hands as it is held.
    if (slime) {
      slime.object.visible = sc.set.includes('slime');
      if (slime.object.visible) {
        const m = propAt(b, 'slime', local);
        const centre = m ? new THREE.Vector3().setFromMatrixPosition(m) : V(0, 0.115, 0.4);
        const held = centre.y > 0.13;
        if (!held) {
          slime.placeAt(centre.x, centre.z, Math.PI);
          slime.update(dt, level);
        } else {
          slime.update(dt, level);
          slime.object.position.copy(centre).add(V(0, -0.115, 0));
          slime.object.rotation.set(0, Math.PI, 0);
        }
        slime.forcedFace = held ? 'happy' : null;
      }
    }
    if (rabbit) {
      rabbit.object.visible = sc.set.includes('rabbit');
      if (rabbit.object.visible) sc.animals?.(t, dt);
    }
    sun.target.position.copy(hero.position).add(V(0, 0.8, 0));
    sun.position.copy(sun.target.position).add(SUN_OFFSET);
    const c = sc.camera(t, hero.position.clone());
    camera.position.copy(c.from);
    camera.fov = c.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(c.to);
    renderer.render(scene, camera);
    said.textContent = '';
  };
  const p_into = (sc: Scene) => sc.parts.find((p) => p.into)?.into;
  /**
   * Where the axe hangs on the belt when no move has it: as the axe's own moves start, kept in the hips' frame so
   * that it goes with them (in the hero's own frame, as the moves' things are).
   */
  let beltRel: THREE.Matrix4 | null = null;
  const axeOnBelt = (): THREE.Matrix4 | null => {
    if (!beltRel) return null;
    hero.updateMatrixWorld(true);
    return hero.matrixWorld.clone().invert().multiply(hipsBone.matrixWorld).multiply(beltRel);
  };
  {
    const draw = await load('draw the axe');
    pose(draw, 0);
    hero.updateMatrixWorld(true);
    const m = propAt(draw, 'axe', 0);
    if (m) beltRel = hipsBone.matrixWorld.clone().invert().multiply(m);
  }

  // The rabbit in its scene: it hops in toward his hand, waits, eats when the berry goes, is stroked, and stays.
  SCENES.rabbit.animals = (t, dt) => {
    if (!rabbit) return;
    const feed = baked.get('feed the rabbit')!;
    const head = propAt(feed, 'rabbit', Math.max(0, Math.min(feed.duration, t - 2.2)));
    const spot = head ? new THREE.Vector3().setFromMatrixPosition(head) : V(-0.14, 0, 0.62);
    if (t < 0.05) rabbit.placeAt(spot.x + 0.4, spot.z + 1.6, Math.PI + 0.25);
    const away = Math.hypot(rabbit.body.x - spot.x, rabbit.body.z - spot.z);
    rabbit.heading = Math.atan2(spot.x - rabbit.body.x, spot.z - rabbit.body.z);
    if (t > 1.0 && away > 0.12 && rabbit.act !== 'hop') rabbit.play('hop', 0.6);
    if (away <= 0.12 && rabbit.act === 'hop') {
      rabbit.play('idle');
      rabbit.heading = Math.PI;
    }
    const eaten = 2.2 + 4.55;
    if (t > eaten - 0.4 && t < eaten + 0.1 && rabbit.act !== 'eat') rabbit.play('eat');
    rabbit.forcedFace = t > eaten + 0.8 && t < eaten + 4 ? 'happy' : null;
    rabbit.update(dt, level);
  };

  const resize = (w: number, h: number) => {
    renderer.setPixelRatio(1);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize(window.innerWidth, window.innerHeight);

  const api = {
    scenes: Object.keys(SCENES),
    /** His body's skinned mesh, as posed now: for measuring the skin (scripts/runs/stage-feet.js, feet on the ground). */
    skin: () => {
      let found: THREE.SkinnedMesh | null = null;
      body.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (m.isSkinnedMesh && !m.name.endsWith('_outline') && (!found || m.geometry.attributes.position.count > found.geometry.attributes.position.count)) found = m;
      });
      return found;
    },
    /** A bone of his body, by its name without the rig's prefix: for measuring (scripts/runs/gait-fidelity.js). */
    bone: (name: string) => [...bones.values()].find((b) => b.name.replace(/^mixamorig:?/, '') === name) ?? null,
    /** Put him as a baked move has him at a time, with nothing else: for measuring. */
    poseMove: async (name: string, t: number) => {
      pose(await load(name), t);
      hero.updateMatrixWorld(true);
    },
    /** The same, for a move already loaded (by `poseMove` once): at once, for a measure that steps frame by frame. */
    poseNow: (name: string, t: number) => {
      pose(baked.get(name)!, t);
      hero.updateMatrixWorld(true);
    },
    /**
     * His walk or run beside the drawing of it (public/assets/reference/hero_clean/gait/<name>_sheet.jpg): the drawing
     * above, and below it, laid out as the drawing is (side facing right, front, back; six moments a row), him at six
     * even moments of one stride from where his left foot reaches furthest ahead, on white, seen square on with no
     * perspective, at the drawing's size. `start` moves the first moment on by that share of the stride. Returns the
     * picture as a data address (docs/gait-reference.md, "beside the drawings").
     */
    sheet: async (name: string, start = 0) => {
      const move = await load(name);
      const drawing = await new Promise<HTMLImageElement>((ok, no) => {
        const img = new Image();
        img.onload = () => ok(img);
        img.onerror = no;
        img.src = `/assets/reference/hero_clean/gait/${name}_sheet.jpg`;
      });
      const [W, H] = [drawing.width, drawing.height];
      const [cw, ch] = [W / 6, H / 3];
      // Where his left foot is furthest ahead of his hips: the first moment.
      const foot = api.bone('LeftFoot')!;
      const hipsAt = api.bone('Hips')!;
      let [best, t0] = [-Infinity, 0];
      // (A move fitted to the drawing says where the drawing's first moment is in it.)
      if (typeof (move as { phase0?: number }).phase0 === 'number') [best, t0] = [Infinity, (move as { phase0?: number }).phase0!];
      for (let i = 0; i < 60 && best !== Infinity; i++) {
        const t = (i / 60) * move.duration;
        pose(move, t);
        hero.updateMatrixWorld(true);
        const ahead = foot.getWorldPosition(V(0, 0, 0)).sub(hipsAt.getWorldPosition(V(0, 0, 0))).dot(V(0, 0, 1).applyQuaternion(hero.quaternion));
        if (ahead > best) [best, t0] = [ahead, t];
      }
      // Only him, on white, seen without perspective; put back as it was afterwards.
      const hidden = scene.children.filter((o) => o !== hero && o.visible && !(o as THREE.Light).isLight);
      for (const o of hidden) o.visible = false;
      const [background, fog] = [scene.background, scene.fog];
      scene.background = new THREE.Color(0xffffff);
      scene.fog = null;
      const tall = 2.05; // metres of him and round him in a cell's height, as the drawing has its figure
      const ortho = new THREE.OrthographicCamera((-tall * cw) / ch / 2, (tall * cw) / ch / 2, tall / 2, -tall / 2, 0.05, 50);
      const out = document.createElement('canvas');
      [out.width, out.height] = [W, H * 2];
      const g = out.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H * 2);
      g.drawImage(drawing, 0, 0);
      resize(Math.round(cw), Math.round(ch));
      const facing = V(0, 0, 1).applyQuaternion(hero.quaternion);
      const left = V(1, 0, 0).applyQuaternion(hero.quaternion);
      const views = [left.clone().multiplyScalar(-6), facing.clone().multiplyScalar(6), facing.clone().multiplyScalar(-6)];
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 6; col++) {
          pose(move, t0 + ((col / 6 + start) % 1) * move.duration);
          hero.updateMatrixWorld(true);
          const middle = hero.position.clone().add(V(0, 0.9, 0));
          ortho.position.copy(middle).add(views[row]);
          ortho.lookAt(middle);
          ortho.updateMatrixWorld(true);
          renderer.render(scene, ortho);
          g.drawImage(renderer.domElement, col * cw, H + row * ch, cw, ch);
        }
      }
      g.fillStyle = '#c33';
      g.font = '22px sans-serif';
      g.fillText('drawing', 12, 26);
      g.fillText(`him: ${name}, from his left foot furthest ahead`, 12, H + 26);
      for (const o of hidden) o.visible = true;
      [scene.background, scene.fog] = [background, fog];
      resize(window.innerWidth, window.innerHeight);
      return out.toDataURL('image/png');
    },
    /** Put him as the frames of a move given here have him (not loaded by name): for measuring a file not yet in place. */
    poseFrames: (move: Baked, t: number) => {
      pose(move, t);
      hero.updateMatrixWorld(true);
    },
    /** Show a scene at one moment, from its start (the animals and the ground going by are run up to it). */
    at: async (name: string, t: number) => {
      travelled = 0;
      lastT = 0;
      for (let s = 0; s < t; s += 1 / 30) await show(name, s, 1 / 30);
      await show(name, t, 1 / 30);
    },
    /**
     * Film a scene: it is played in real time at 30 frames a second onto the page and recorded from it. Returns the
     * film as a data address (mp4 where the browser can make one, else webm), and how many frames came late.
     */
    film: async (name: string, w = 1280, h = 720, fps = 30) => {
      resize(w, h);
      travelled = 0;
      lastT = 0;
      const sc = SCENES[name];
      for (const p of sc.parts) await load(p.move);
      await show(name, 0, 1 / fps);
      const type = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m))!;
      const stream = renderer.domElement.captureStream(0);
      const track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
      const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12_000_000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const done = new Promise((r) => (recorder.onstop = r));
      recorder.start();
      const begun = performance.now();
      let late = 0;
      const count = Math.round(sc.length * fps);
      for (let n = 0; n <= count; n++) {
        const due = begun + (n * 1000) / fps;
        const wait = due - performance.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        else if (wait < -1000 / fps) late++;
        await show(name, n / fps, 1 / fps);
        track.requestFrame?.();
      }
      await new Promise((r) => setTimeout(r, 200));
      recorder.stop();
      await done;
      const blob = new Blob(chunks, { type });
      const data = await new Promise<string>((r) => {
        const reader = new FileReader();
        reader.onload = () => r(reader.result as string);
        reader.readAsDataURL(blob);
      });
      return { type, late, frames: count + 1, data };
    },
  };
  (window as unknown as { __STAGE__: typeof api }).__STAGE__ = api;
}
