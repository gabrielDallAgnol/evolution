/**
 * The character lab: `?lab` (or `?lab=elbows` to start on another joint).
 *
 * A place to look at the hero and nothing else. It is the game itself, running the same body,
 * the same skeleton and the same animation code, so whatever shows here shows in play; but the
 * world is not drawn. The hero stands on a plain floor with a grid, with only the things it can
 * pick up or work at around it, so no wall, tree or grass can stand between you and what you are
 * checking, and nothing in a picture has to be explained away.
 *
 * On the left, the stage, with the game's own camera (drag to look, wheel to zoom). On the right,
 * the same frame close up from four sides at one joint (see look.ts), and the angles that joint
 * is at. Along the top:
 *
 *   time     stop, go on one frame at a time, or run at a half, a quarter or a tenth of the speed
 *   do       walk, run, roll, strike, block, change tool, use, take a hit, be knocked down
 *   look at  which joint the close views are on
 *   camera   in front, either side, behind; whole figure or close
 *   go to    beside each thing the hero can pick up, carry or work at
 *   world    draw the world again, to see a thing where it happens
 *
 * `?lab&body=file` shows the body in the hero's own file, to set beside the one in use.
 * `?lab&gear=scavenger` shows a gear tier. From a script: `__LAB__` (see the end of this file).
 */
import * as THREE from 'three';
import { HERO_ONLY, startLook, type Look, type LookGame } from './look';
import { SkinStrain } from './skinStrain';
import type { EyesName, HeroFace } from '../hero/heroFace';
import type { HeroHair } from '../hero/heroHair';
import type { HeroHairMesh } from '../hero/heroHairMesh';

export interface LabGame extends LookGame {
  body: { x: number; y: number; z: number };
  level: {
    spawn: { x: number; y: number; z: number };
    usables: Array<{ kind: string; label: string; x: number; z: number; object?: THREE.Object3D }>;
  };
  teleport(x: number, y: number, z?: number): void;
  setCamera(yaw: number, pitch: number, distance?: number, height?: number): void;
  setScreen(next: 'playing'): void;
  readonly equipment: { readonly held: string | null; readonly bodyId: string | null; readonly face: HeroFace | null; readonly hair: HeroHair | null; readonly hairMesh?: HeroHairMesh | null } | null;
  /** For the places with food and water, which are not among the usables. */
  forest?: { fruitBushes: Array<{ x: number; z: number }> };
}

/** How much of the screen's width the stage keeps; the close views have the rest. */
const STAGE_SHARE = 0.42;
const STAGE_COLOUR = 0x8f96a3;
const SPEEDS = [1, 0.5, 0.25, 0.1];

export function startLab(game: LabGame, root: HTMLElement, joint: string): void {
  const look: Look = startLook(game, root, joint || 'wrists', STAGE_SHARE);
  const key = (code: string, down: boolean) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
  const held = new Set<string>();
  const hold = (code: string, down: boolean) => {
    if (down === held.has(code)) return;
    if (down) held.add(code);
    else held.delete(code);
    key(code, down);
  };
  const tap = (code: string) => {
    key(code, true);
    setTimeout(() => key(code, false), 60);
  };

  // ----- The stage -----
  const floor = new THREE.Group();
  const boards = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0xa3a9b4, roughness: 1 }));
  boards.rotation.x = -Math.PI / 2;
  boards.receiveShadow = true;
  const grid = new THREE.GridHelper(60, 60, 0x5c6470, 0x7d8490);
  grid.position.y = 0.002;
  floor.add(boards, grid);
  floor.traverse((o) => o.layers.set(HERO_ONLY));

  let scene: THREE.Scene | null = null;
  let world: { background: THREE.Scene['background']; fog: THREE.Scene['fog'] } | null = null;
  let bare = true;
  let frames = 0;
  const stageColour = new THREE.Color(STAGE_COLOUR);

  const dress = () => {
    if (!scene) return;
    if (!world) world = { background: scene.background, fog: scene.fog };
    scene.background = bare ? stageColour : world.background;
    scene.fog = bare ? null : world.fog;
    floor.visible = bare;
    if (bare) game.camera.layers.set(HERO_ONLY);
    else game.camera.layers.set(0);
  };

  // The first scene drawn to the screen hands over the scene. (The close views are drawn through this too.) Not one
  // drawn into a picture first: the pool's passes (water.ts) draw the same scene and put its sky and the camera's
  // layers back afterwards, which undid the bare stage once the stream ran near the lab (19 December 2026).
  const drawn = game.renderer.render.bind(game.renderer);
  (game.renderer as { render: THREE.WebGLRenderer['render'] }).render = (drawnScene, camera) => {
    if (!scene && (drawnScene as THREE.Scene).isScene && game.renderer.getRenderTarget() === null) {
      scene = drawnScene as THREE.Scene;
      scene.add(floor);
      dress();
    }
    if (camera === game.camera) {
      // The floor goes where the hero goes, a whole square at a time so the grid stays put under its feet.
      floor.position.set(Math.round(game.body.x), game.body.y, Math.round(game.body.z));
      if (frames++ % 45 === 0) for (const thing of game.level.usables) thing.object?.traverse((o) => o.layers.enable(HERO_ONLY));
    }
    drawn(drawnScene, camera);
  };

  // ----- Time -----
  let speed = 1;
  let last = performance.now();
  const clock = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    game.manual = true; // the lab keeps time, so it can slow it
    if (!look.stopped) game.step(dt * speed);
    requestAnimationFrame(clock);
  };

  // ----- Where the hero faces, for placing the camera -----
  const hipsTurn = new THREE.Quaternion();
  const ahead = new THREE.Vector3();
  const facing = (): number => {
    let hips: THREE.Object3D | null = null;
    game.heroModel?.traverse((o) => {
      if (!hips && (o as THREE.Bone).isBone && /Hips$/.test(o.name)) hips = o;
    });
    ahead.set(0, 0, 1);
    if (hips) ahead.applyQuaternion((hips as THREE.Object3D).getWorldQuaternion(hipsTurn));
    return Math.atan2(ahead.x, ahead.z); // the game's camera turn that looks at the hero's face
  };
  let reach = 4.2;
  let pitch = 0.12;
  const cameraFrom = (turn: number) => game.setCamera(facing() + turn, pitch, reach);

  // ----- The controls -----
  const bar = document.createElement('div');
  bar.id = 'lab-bar';
  bar.style.cssText = `position:absolute;left:0;top:0;width:${STAGE_SHARE * 100}%;box-sizing:border-box;padding:6px;display:flex;flex-direction:column;gap:4px;z-index:30;font:12px/1.2 ui-monospace,Menlo,monospace;color:#fff`;
  root.appendChild(bar);
  const buttons: Array<() => void> = [];
  const row = (name: string) => {
    const line = document.createElement('div');
    line.style.cssText = 'display:flex;flex-wrap:wrap;gap:3px;align-items:center';
    const label = document.createElement('span');
    label.textContent = name;
    label.style.cssText = 'width:52px;opacity:.85;text-shadow:0 1px 2px #000';
    line.appendChild(label);
    bar.appendChild(line);
    return line;
  };
  const button = (line: HTMLElement, text: string, press: () => void, lit?: () => boolean) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.style.cssText = 'font:inherit;color:#fff;background:rgba(20,22,28,.72);border:1px solid rgba(255,255,255,.3);border-radius:4px;padding:3px 7px;cursor:pointer';
    b.addEventListener('click', () => {
      press();
      b.blur(); // or Space and Enter, which the game listens for, would press it again
      buttons.forEach((show) => show());
    });
    if (lit) buttons.push(() => (b.style.background = lit() ? 'rgba(214,150,52,.92)' : 'rgba(20,22,28,.72)'));
    line.appendChild(b);
    return b;
  };

  const time = row('time');
  button(time, 'stop / go', () => (look.stopped ? look.run() : look.freeze()), () => look.stopped);
  button(time, 'one frame', () => look.step(1));
  for (const s of SPEEDS) button(time, s === 1 ? 'full speed' : `${s}×`, () => (speed = s), () => speed === s);

  const act = row('do');
  const moving = (run: boolean) => held.has('KeyW') && held.has('ShiftLeft') === run;
  const move = (run: boolean) => {
    const stop = moving(run);
    hold('KeyW', !stop);
    hold('ShiftLeft', !stop && run);
  };
  button(act, 'walk', () => move(false), () => moving(false));
  button(act, 'run', () => move(true), () => moving(true));
  button(act, 'roll', () => tap('Space'));
  button(act, 'strike', () => tap('KeyJ'));
  button(act, 'block', () => hold('KeyK', !held.has('KeyK')), () => held.has('KeyK'));
  button(act, 'change tool', () => tap('KeyQ'));
  button(act, 'use', () => tap('KeyE'));
  button(act, 'take a hit', () => tap('KeyH'));
  button(act, 'knock down', () => tap('KeyN'));
  button(act, 'stand still', () => [...held].forEach((code) => hold(code, false)));

  const joints = row('look at');
  for (const name of look.regions) button(joints, name, () => look.region(name), () => look.current === name);

  const cam = row('camera');
  button(cam, 'front', () => cameraFrom(0));
  button(cam, 'its left', () => cameraFrom(Math.PI / 2));
  button(cam, 'back', () => cameraFrom(Math.PI));
  button(cam, 'its right', () => cameraFrom(-Math.PI / 2));
  const framing = (to: number, tilt: number) => {
    reach = to;
    pitch = tilt;
    cameraFrom(0);
  };
  button(cam, 'whole', () => framing(4.2, 0.12), () => reach > 3);
  button(cam, 'close', () => framing(2.0, 0.05), () => reach <= 3);

  const places = row('go to');
  const open = { x: game.level.spawn.x + 28, z: -1.5 }; // open ground, clear of everything
  const goTo = (x: number, z: number) => {
    [...held].forEach((code) => hold(code, false));
    game.teleport(x, 0, z);
    cameraFrom(0);
  };
  button(places, 'open floor', () => goTo(open.x, open.z));
  for (const thing of game.level.usables) button(places, thing.label, () => goTo(thing.x - 0.9, thing.z));
  // A bush with fruit, the nearest to home, and the pool's edge: then 'use' eats or drinks.
  const walkUp = (yaw: number, seconds: number) => {
    game.setCamera(yaw, 0.2, reach);
    hold('KeyW', true);
    setTimeout(() => hold('KeyW', false), seconds * 1000);
  };
  button(places, 'fruit bush', () => {
    const home = game.level.spawn;
    const bush = [...(game.forest?.fruitBushes ?? [])].sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z))[0];
    if (!bush) return;
    goTo(bush.x, bush.z - 1.3);
    walkUp(Math.PI, 0.25);
  });
  button(places, 'pool', () => {
    goTo(-160.6, 2.2);
    walkUp(Math.PI / 2, 0.5);
  });

  // How much of the skin is crushed now (see skinStrain.ts): over SKIN_CRUSHED_LIMIT the animation check fails.
  const strain = document.createElement('div');
  strain.style.cssText = 'opacity:.9;text-shadow:0 1px 2px #000';
  bar.appendChild(strain);
  let meter: SkinStrain | null = null;
  let since = 0;
  const showStrain = () => {
    requestAnimationFrame(showStrain);
    if (since++ % 20) return;
    const mesh = game.heroModel ? SkinStrain.bodyOf(game.heroModel) : null;
    if (!mesh) return;
    if (meter?.mesh !== mesh) meter = new SkinStrain(mesh);
    const s = meter.sample();
    const worst = Object.entries(s.byBone).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([b, n]) => `${b} ${n}`).join(', ');
    strain.textContent = `skin: ${s.crushed} crushed, ${s.stretched} stretched (${worst})`;
  };
  requestAnimationFrame(showStrain);

  const show = row('world');
  button(show, 'draw the world', () => {
    bare = !bare;
    dress();
  }, () => !bare);
  // The face (src/game/hero/heroFace.ts): as play has it, pinned to one drawn face, or the body's painted one.
  const faceRow = row('face');
  const FACES: EyesName[] = ['calm', 'frown', 'blink', 'sleepy', 'glance', 'glance_other', 'effort', 'breath', 'pain', 'happy', 'surprised', 'chew'];
  const face = () => game.equipment?.face ?? null;
  const pin = (name: EyesName | null) => {
    const f = face();
    if (!f) return;
    f.enabled = true;
    f.pinned = { eyes: name, mouth: name };
  };
  button(faceRow, 'as in play', () => pin(null), () => !!face()?.enabled && !face()?.pinned.eyes);
  for (const name of FACES) button(faceRow, name, () => pin(name), () => !!face()?.enabled && face()?.pinned.eyes === name);
  button(faceRow, 'painted', () => {
    const f = face();
    if (f) f.enabled = !f.enabled;
  }, () => !!face() && !face()!.enabled);

  // The hair (src/game/hero/heroHair.ts): its length, grown again at once, and whether it moves.
  const hairRow = row('hair');
  const hair = () => game.equipment?.hair ?? null;
  for (const [label, length] of [['short', 0.065], ['as grown', 0.1], ['long', 0.15], ['longer', 0.21]] as const) {
    button(hairRow, label, () => hair()?.restyle({ length }), () => Math.abs((hair()?.style.length ?? 0) - length) < 1e-3);
  }
  // The modelled hair (src/game/hero/heroHairMesh.ts), when the body wears one: its length, of the style as made.
  const hairMesh = () => game.equipment?.hairMesh ?? null;
  for (const [label, k] of [['×0.75', 0.75], ['×1', 1], ['×1.5', 1.5], ['×2', 2], ['×2.5', 2.5], ['×3', 3]] as const) {
    button(hairRow, label, () => {
      const h = hairMesh();
      if (h) h.length = k;
    }, () => Math.abs((hairMesh()?.length ?? 0) - k) < 1e-3);
  }
  button(hairRow, 'still', () => {
    const h = hair() ?? hairMesh();
    if (h) h.freedom = h.freedom > 0 ? 0 : 1;
  }, () => (hair() ?? hairMesh())?.freedom === 0);

  const about = document.createElement('span');
  about.style.cssText = 'margin-left:6px;text-shadow:0 1px 2px #000';
  show.appendChild(about);
  setInterval(() => {
    about.textContent = `body: ${game.equipment?.bodyId ?? "the hero's own file"} · in hand: ${game.equipment?.held ?? 'nothing'}`;
    buttons.forEach((showLit) => showLit());
  }, 300);

  // ----- Begin -----
  const begin = () => {
    if (!game.heroModel || !game.equipment) return void setTimeout(begin, 200);
    game.setScreen('playing');
    goTo(open.x, open.z);
    requestAnimationFrame(clock);
  };
  begin();

  (window as unknown as Record<string, unknown>).__LAB__ = {
    look,
    hold,
    tap,
    goTo,
    cameraFrom,
    /** 1 is full speed. */
    setSpeed: (to: number) => (speed = to),
    /** With time stopped: this many sixtieths of a second on, then a picture. */
    step: (n = 1) => look.step(n),
    world: (on: boolean) => {
      bare = !on;
      dress();
    },
  };
}
