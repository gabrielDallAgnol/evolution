/**
 * The joint inspector: `?look=wrists` (or elbows, shoulders, neck, face, hands, hips, knees,
 * ankles, body).
 *
 * A character is judged in the game: toon-shaded, inked, in whatever pose it is in, from the
 * camera the player happens to have. A model that looks right standing still in Blender can show
 * a ledge, a pinch or a band there. So this puts the game in a pane on the left, played as usual,
 * and on the right the same frame seen close up from four sides at each joint asked for, with no
 * perspective, so the two sides and two frames can be compared. Under the views it writes how far
 * each wrist is bent and turned and each elbow folded, since most of what goes wrong at a joint
 * goes wrong at an angle.
 *
 *   P        stop and start time
 *   .        one frame on, while stopped
 *   [ and ]  the joint before and after
 *
 * From the console, or a script: `__LOOK__.region('elbows')`, `__LOOK__.measure()`,
 * `__LOOK__.freeze()`, `__LOOK__.step(frames)`, `__LOOK__.run()`.
 */
import * as THREE from 'three';

export interface LookGame {
  manual: boolean;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  step: (dt: number, render?: boolean) => void;
  readonly heroModel: THREE.Object3D | null;
}

interface Region {
  /** One bone for something in the middle of the body, two for a pair. */
  bones: string[];
  /** Metres across, in each view. */
  span: number;
  /** Metres above the bone to look at. */
  lift?: number;
}

const REGIONS: Record<string, Region> = {
  wrists: { bones: ['LeftHand', 'RightHand'], span: 0.3 },
  hands: { bones: ['LeftHandMiddle1', 'RightHandMiddle1'], span: 0.26 },
  elbows: { bones: ['LeftForeArm', 'RightForeArm'], span: 0.38 },
  shoulders: { bones: ['LeftArm', 'RightArm'], span: 0.44 },
  neck: { bones: ['Neck'], span: 0.46 },
  face: { bones: ['Head'], span: 0.42, lift: 0.1 },
  hips: { bones: ['Hips'], span: 0.62 },
  knees: { bones: ['LeftLeg', 'RightLeg'], span: 0.42 },
  ankles: { bones: ['LeftFoot', 'RightFoot'], span: 0.38 },
  body: { bones: ['Spine1'], span: 1.95, lift: -0.25 },
};

/** Where each view stands, as a turn about the hero from straight in front, and what it is called. */
const VIEWS: Array<[turn: number, name: string]> = [
  [0, 'front'],
  [Math.PI / 2, 'its left'],
  [Math.PI, 'back'],
  [-Math.PI / 2, 'its right'],
];

/**
 * The views draw the hero and what it carries, and nothing of the world: a wall or a bush beside
 * the hero would otherwise stand in front of the joint. Lights have to be on the layer too, or
 * the hero would be drawn unlit. Anything else that should show in them is put on this layer.
 */
export const HERO_ONLY = 7;

export interface Look {
  regions: string[];
  region(name: string): string;
  readonly current: string;
  measure(): Record<string, number | null>;
  freeze(): void;
  step(frames?: number): void;
  run(): void;
  readonly stopped: boolean;
}

const deg = (rad: number) => Math.round((rad * 180) / Math.PI);

/** `gameShare` is how much of the screen's width the game keeps. */
export function startLook(game: LookGame, root: HTMLElement, asked: string, gameShare = 0.3): Look {
  const GAME_SHARE = gameShare;
  const names = Object.keys(REGIONS);
  let regionName = names.includes(asked) ? asked : 'wrists';

  const bones = new Map<string, THREE.Bone>();
  /** Each bone's turn against its parent as the skin was bound: what "not bent" means. */
  const restTurn = new Map<string, THREE.Quaternion>();
  const short = (name: string) => name.replace(/^mixamorig:?/, '');

  const findBones = (): boolean => {
    const hero = game.heroModel;
    if (!hero) return false;
    bones.clear();
    hero.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones.set(short(o.name), o as THREE.Bone);
    });
    let skinned: THREE.SkinnedMesh | null = null;
    hero.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh && !m.name.endsWith('_outline') && (!skinned || m.skeleton.bones.length > skinned.skeleton.bones.length)) skinned = m;
    });
    const mesh = skinned as THREE.SkinnedMesh | null;
    if (!mesh || !bones.size) return false;
    const world = new Map<THREE.Object3D, THREE.Matrix4>();
    mesh.skeleton.bones.forEach((b, i) => world.set(b, mesh.skeleton.boneInverses[i].clone().invert()));
    restTurn.clear();
    for (const [bone, at] of world) {
      const parent = bone.parent && world.get(bone.parent);
      if (!parent) continue;
      const local = parent.clone().invert().multiply(at);
      restTurn.set(short(bone.name), new THREE.Quaternion().setFromRotationMatrix(local));
    }
    return true;
  };

  // ----- What is measured -----
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const at = (name: string, into: THREE.Vector3) => bones.get(name)?.getWorldPosition(into) ?? into.set(0, 0, 0);

  /** A joint's turn away from how it was bound, split into bending and turning about the bone's own length. */
  const bendAndTwist = (name: string): { bend: number; twist: number } | null => {
    const bone = bones.get(name);
    const rest = restTurn.get(name);
    if (!bone || !rest) return null;
    const turn = rest.clone().invert().multiply(bone.quaternion);
    // Mixamo's bones run along their own Y.
    const twist = new THREE.Quaternion(0, turn.y, 0, turn.w).normalize();
    const bend = turn.clone().multiply(twist.clone().invert());
    const angle = (q: THREE.Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(q.w)));
    return { bend: deg(angle(bend)), twist: deg(2 * Math.atan2(twist.y, twist.w)) };
  };

  const fold = (from: string, joint: string, to: string): number => {
    at(from, a);
    at(joint, b);
    at(to, c);
    return deg(a.sub(b).angleTo(c.sub(b)));
  };

  const measure = () => {
    const out: Record<string, number | null> = {};
    for (const side of ['Left', 'Right']) {
      const wrist = bendAndTwist(`${side}Hand`);
      out[`${side} wrist bent`] = wrist?.bend ?? null;
      out[`${side} wrist turned`] = wrist ? ((wrist.twist + 540) % 360) - 180 : null;
      out[`${side} elbow`] = 180 - fold(`${side}Arm`, `${side}ForeArm`, `${side}Hand`);
      out[`${side} knee`] = 180 - fold(`${side}UpLeg`, `${side}Leg`, `${side}Foot`);
    }
    return out;
  };

  // ----- The views -----
  /** How far off the views stand. */
  const STAND_OFF = 4;
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, STAND_OFF * 2);
  eye.layers.set(HERO_ONLY);
  let frames = 0;
  const target = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const sideways = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const size = new THREE.Vector2();

  const panel = document.createElement('div');
  panel.id = 'look-panel';
  panel.style.cssText = 'position:absolute;inset:0;pointer-events:none;font:12px/1.3 ui-monospace,Menlo,monospace;color:#fff;text-shadow:0 1px 2px #000,0 0 4px #000;z-index:20';
  root.appendChild(panel);
  const readout = document.createElement('div');
  readout.style.cssText = `position:absolute;left:${GAME_SHARE * 100}%;right:0;bottom:0;padding:6px 10px;background:rgba(0,0,0,.55);white-space:pre-wrap`;
  const labels: HTMLDivElement[] = [];

  const READOUT_HIGH = 62;
  /**
   * Where each view goes: as a fraction of the pane beside the game. The views are laid out
   * whichever way leaves them nearest square, a joint to a row or a joint to a column.
   */
  const tiles = (paneWide: number, paneHigh: number) => {
    const region = REGIONS[regionName];
    const count = region.bones.length;
    const across = count === 1 ? [4, 2, 1] : [4, count];
    const squareness = (cols: number) => {
      const rows = (count * VIEWS.length) / cols;
      return Math.abs(Math.log(paneWide / cols / (paneHigh / rows)));
    };
    const cols = across.reduce((best, n) => (squareness(n) < squareness(best) ? n : best));
    const rows = (count * VIEWS.length) / cols;
    const out: Array<{ bone: string; view: number; col: number; row: number; cols: number; rows: number }> = [];
    for (let bi = 0; bi < count; bi++) {
      for (let v = 0; v < VIEWS.length; v++) {
        const byRow = cols === VIEWS.length; // a joint to a row
        const col = byRow ? v : count > 1 ? bi : v % cols;
        const row = byRow ? bi : count > 1 ? v : Math.floor(v / cols);
        out.push({ bone: region.bones[bi], view: v, col, row, cols, rows });
      }
    }
    return out;
  };

  const layOut = () => {
    panel.replaceChildren(readout);
    labels.length = 0;
    game.renderer.getSize(size);
    for (const t of tiles(size.x * (1 - GAME_SHARE), size.y - READOUT_HIGH)) {
      const label = document.createElement('div');
      const left = GAME_SHARE + ((1 - GAME_SHARE) * t.col) / t.cols;
      label.style.cssText = `position:absolute;left:${left * 100}%;top:calc((100% - ${READOUT_HIGH}px) * ${t.row / t.rows});padding:3px 6px`;
      label.textContent = `${t.bone.replace(/([a-z])([A-Z0-9])/g, '$1 $2').toLowerCase()} · ${VIEWS[t.view][1]}`;
      panel.appendChild(label);
      labels.push(label);
    }
  };
  window.addEventListener('resize', layOut);

  let stopped = false;
  const describe = () => {
    const m = measure();
    const line = (side: string) =>
      `${side.padEnd(5)} wrist bent ${String(m[`${side} wrist bent`]).padStart(3)}°  turned ${String(m[`${side} wrist turned`]).padStart(4)}°   elbow ${String(m[`${side} elbow`]).padStart(3)}°   knee ${String(m[`${side} knee`]).padStart(3)}°`;
    readout.textContent = `${line('Left')}\n${line('Right')}\nlooking at: ${regionName}  ([ ] to change)   ${stopped ? 'stopped: . steps a frame, P goes on' : 'P stops time'}`;
  };

  const drawn = game.renderer.render.bind(game.renderer);
  let within = false;
  let lastScene: THREE.Object3D | null = null;
  (game.renderer as { render: THREE.WebGLRenderer['render'] }).render = (scene, camera) => {
    if (within || camera !== game.camera || !bones.size) return drawn(scene, camera);
    within = true;
    lastScene = scene;
    const renderer = game.renderer;
    renderer.getSize(size);
    const gameWide = Math.round(size.x * GAME_SHARE);
    renderer.setScissorTest(true);

    // The game, in its pane, keeping its own shape.
    renderer.setViewport(0, 0, gameWide, size.y);
    renderer.setScissor(0, 0, gameWide, size.y);
    const shape = game.camera.aspect;
    game.camera.aspect = gameWide / size.y;
    game.camera.updateProjectionMatrix();
    drawn(scene, camera);
    game.camera.aspect = shape;
    game.camera.updateProjectionMatrix();

    const hero = game.heroModel;
    hero?.traverse((o) => o.layers.enable(HERO_ONLY));
    if (frames++ % 90 === 0) {
      scene.traverse((o) => {
        if ((o as THREE.Light).isLight) o.layers.enable(HERO_ONLY);
      });
    }
    // The joints. Shadows were drawn once for the game's view and serve for all of these.
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    const region = REGIONS[regionName];
    // Which way the hero faces, from its hips: a view "from the front" stays in front as it turns.
    const hips = bones.get('Hips');
    ahead.set(0, 0, 1);
    if (hips) ahead.applyQuaternion(hips.getWorldQuaternion(new THREE.Quaternion()));
    ahead.y = 0;
    if (ahead.lengthSq() < 1e-6) ahead.set(0, 0, 1);
    ahead.normalize();
    sideways.crossVectors(UP, ahead); // the hero's left
    for (const t of tiles(size.x - gameWide, size.y - READOUT_HIGH)) {
      const wide = (size.x - gameWide) / t.cols;
      const high = (size.y - READOUT_HIGH) / t.rows;
      at(t.bone, target);
      target.y += region.lift ?? 0;
      const turn = VIEWS[t.view][0];
      eye.position.copy(target).addScaledVector(ahead, Math.cos(turn) * STAND_OFF).addScaledVector(sideways, Math.sin(turn) * STAND_OFF);
      eye.up.copy(UP);
      eye.lookAt(target);
      // the span is what the shorter side of the view shows
      const half = region.span / 2;
      eye.top = wide < high ? (half * high) / wide : half;
      eye.right = wide < high ? half : (half * wide) / high;
      eye.bottom = -eye.top;
      eye.left = -eye.right;
      eye.updateProjectionMatrix();
      eye.updateMatrixWorld();
      const x = gameWide + t.col * wide;
      const y = size.y - (t.row + 1) * high; // counted from the bottom
      renderer.setViewport(x, y, wide, high);
      renderer.setScissor(x, y, wide, high);
      drawn(scene, eye);
    }
    renderer.shadowMap.autoUpdate = shadows;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, size.x, size.y);
    within = false;
    describe();
  };

  const api: Look = {
    regions: names,
    region(name: string) {
      if (!names.includes(name)) return regionName;
      regionName = name;
      layOut();
      return regionName;
    },
    get current() {
      return regionName;
    },
    get stopped() {
      return stopped;
    },
    measure,
    freeze() {
      stopped = true;
      game.manual = true;
      // Draw what is there again, with the note that time is stopped. (Not a step of no time:
      // the game divides by the time a step takes, and one of none comes out black.)
      if (lastScene) game.renderer.render(lastScene, game.camera);
    },
    /** While stopped: this many sixtieths of a second on, drawing the last. */
    step(frames = 1) {
      if (!stopped) api.freeze();
      for (let i = 0; i < frames; i++) game.step(1 / 60, i === frames - 1);
    },
    run() {
      stopped = false;
      game.manual = false;
    },
  };
  (window as unknown as Record<string, unknown>).__LOOK__ = api;

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyP') (stopped ? api.run : api.freeze)();
    else if (e.code === 'Period') api.step(1);
    else if (e.code === 'BracketRight') api.region(names[(names.indexOf(regionName) + 1) % names.length]);
    else if (e.code === 'BracketLeft') api.region(names[(names.indexOf(regionName) + names.length - 1) % names.length]);
  });

  // The hero loads after the game starts, and may change body after that.
  const ready = () => {
    if (!findBones()) return void setTimeout(ready, 200);
    layOut();
    // A body that takes the hero's place brings the same bones; what "not bent" means is still asked of the skin in use.
    setInterval(findBones, 2000);
  };
  ready();
  return api;
}
