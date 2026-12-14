/**
 * The creature lab: `?creature=slime`, `?creature=horned_rabbit`.
 *
 * One creature alone on a plain floor, in the game's own light, played by the game's own code:
 * every act and every expression at the press of a button, with time that stops, steps and slows,
 * and its colour and see-through changed live. The large view follows it from a corner; the small
 * ones are straight on from the front, its left and the back.
 *
 * From a script: `__CREATURE__` (see the end of this file).
 */
import * as THREE from 'three';
import { addDaylight, setPicture, SUN_OFFSET } from './daylight';
import { FOREST, type Level } from './level';
import type { Critter } from './herd';
import { Rabbit, RABBIT_ACTS, RABBIT_FACES } from './rabbit';
import { Slime, SLIME_ACTS, SLIME_FACES } from './slime';

/** What the lab needs of a creature. */
interface Subject extends Critter {
  act: string;
  readonly busy: boolean;
  forcedFace: string | null;
  placeAt(x: number, z: number, yaw?: number): void;
  play(act: string): void;
  measure(): object;
  setColour?(colour: number): void;
  setOpacity?(opacity: number): void;
}

/** The creatures it can show: what they do, their faces, and the height it looks at and how much it takes in. */
const CREATURES: Record<string, { make: () => Promise<unknown>; acts: string[]; faces: string[]; middle: number; half: number }> = {
  slime: { make: () => Slime.make(), acts: SLIME_ACTS, faces: Object.keys(SLIME_FACES), middle: 0.26, half: 0.36 },
  horned_rabbit: { make: () => Rabbit.make(), acts: RABBIT_ACTS, faces: RABBIT_FACES, middle: 0.28, half: 0.4 },
};

const SPEEDS = [1, 0.5, 0.25, 0.1];
const FRAME = 1 / 60;

export async function startCreatureLab(name: string): Promise<void> {
  document.getElementById('app')?.remove();
  document.getElementById('toast')?.remove();
  document.title = `Creature lab: ${name}`;
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#8f96a3';
  const bar = document.createElement('div');
  bar.id = 'creature-bar';
  bar.style.cssText = 'position:fixed;left:0;top:0;padding:8px;display:flex;flex-direction:column;gap:5px;font:13px/1.2 ui-monospace,Menlo,monospace;color:#fff;z-index:2;max-width:70vw';
  document.body.appendChild(bar);
  const kind = CREATURES[name];
  const slime = kind ? ((await kind.make()) as Subject | null) : null;
  if (!slime) {
    bar.textContent = `There is no creature called "${name}", or its model is missing. There are: ${Object.keys(CREATURES).join(', ')}.`;
    return;
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  setPicture(renderer);
  renderer.domElement.style.cssText = 'display:block';
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8f96a3);
  const sun = addDaylight(scene);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: 0x6f7a52, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(FOREST.x, 0, FOREST.z);
  floor.receiveShadow = true;
  const grid = new THREE.GridHelper(90, 180, 0x4a5238, 0x5d6745);
  grid.position.set(FOREST.x, 0.002, FOREST.z);
  scene.add(floor, grid, slime.object);
  const open: Level = {
    group: new THREE.Group(),
    surfaces: [{ x0: FOREST.x - 90, x1: FOREST.x + 90, z0: FOREST.z - 90, z1: FOREST.z + 90, y0: 0, y1: 0 }],
    blockers: [],
    spawn: { x: FOREST.x, y: 0, z: FOREST.z },
    cameraSolids: [],
    usables: [],
    trees: [],
    placeName: () => '',
  };
  slime.placeAt(FOREST.x, FOREST.z);

  // ----- Views -----
  const big = new THREE.PerspectiveCamera(30, 1, 0.05, 80);
  const small = [0, Math.PI / 2, Math.PI].map((turn) => ({ turn, eye: new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.05, 20) }));
  let turn = 0.6;
  const focus = new THREE.Vector3();
  const draw = () => {
    const [w, h] = [window.innerWidth, window.innerHeight];
    const [side, tall] = [Math.round(w * 0.28), Math.round(h / 3)];
    focus.set(slime.body.x, kind.middle, slime.body.z);
    sun.target.position.copy(focus);
    sun.position.copy(focus).add(SUN_OFFSET);
    renderer.setScissorTest(true);
    const view = (camera: THREE.Camera, x: number, y: number, vw: number, vh: number) => {
      renderer.setViewport(x, y, vw, vh);
      renderer.setScissor(x, y, vw, vh);
      renderer.render(scene, camera);
    };
    big.aspect = (w - side) / h;
    big.updateProjectionMatrix();
    big.position.set(focus.x + Math.sin(turn) * 2.3, 0.85, focus.z + Math.cos(turn) * 2.3);
    big.lookAt(focus);
    view(big, 0, 0, w - side, h);
    small.forEach(({ turn: at, eye }, i) => {
      const half = kind.half;
      Object.assign(eye, { left: (-half * side) / tall, right: (half * side) / tall, top: half, bottom: -half });
      eye.updateProjectionMatrix();
      const yaw = slime.yaw + at;
      eye.position.set(focus.x + Math.sin(yaw) * 4, kind.middle + 0.04, focus.z + Math.cos(yaw) * 4);
      eye.lookAt(focus.x, kind.middle + 0.04, focus.z);
      view(eye, w - side, h - tall * (i + 1), side - 2, tall - 2);
    });
  };
  const fit = () => {
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  fit();
  window.addEventListener('resize', fit);

  // ----- Time -----
  let stopped = false;
  let speed = 1;
  let again = false;
  let act = slime.act;
  const advance = (dt: number) => {
    slime.update(dt, open);
    if (again && !slime.busy) slime.play(act);
    if (Math.hypot(slime.body.x - FOREST.x, slime.body.z - FOREST.z) > 30) slime.placeAt(FOREST.x, FOREST.z, slime.yaw);
  };
  const step = (frames = 1) => {
    stopped = true;
    for (let i = 0; i < frames; i++) advance(FRAME);
    draw();
    return slime.measure();
  };

  // ----- Controls -----
  const lights: Array<() => void> = [];
  const row = (title: string) => {
    const line = document.createElement('div');
    line.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;align-items:center;text-shadow:0 1px 2px #000';
    line.innerHTML = `<span style="width:56px">${title}</span>`;
    bar.appendChild(line);
    return line;
  };
  const button = (line: HTMLElement, text: string, press: () => void, lit: () => boolean = () => false) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'font:inherit;color:#fff;background:rgba(20,22,28,.72);border:1px solid rgba(255,255,255,.3);border-radius:4px;padding:4px 8px;cursor:pointer';
    b.addEventListener('click', press);
    lights.push(() => (b.style.background = lit() ? 'rgba(214,150,52,.92)' : 'rgba(20,22,28,.72)'));
    line.appendChild(b);
  };
  const play = (next: typeof act) => {
    act = next;
    slime.play(next);
  };
  const acts = row('do');
  for (const one of kind.acts) button(acts, one, () => (one === 'hurt' ? ((act = one), slime.struck(-Math.sin(slime.yaw), -Math.cos(slime.yaw))) : play(one)), () => slime.act === one);
  button(acts, 'again and again', () => (again = !again), () => again);
  const faces = row('face');
  button(faces, 'its own', () => (slime.forcedFace = null), () => slime.forcedFace === null);
  for (const one of kind.faces) button(faces, one, () => (slime.forcedFace = one), () => slime.forcedFace === one);
  const time = row('time');
  button(time, 'stop / go', () => (stopped = !stopped), () => stopped);
  button(time, 'one frame', () => step());
  for (const s of SPEEDS) button(time, s === 1 ? 'full speed' : `${s}×`, () => (speed = s), () => speed === s);
  const view = row('view');
  for (const [text, at] of [['front', 0], ['corner', 0.6], ['side', Math.PI / 2], ['back', Math.PI]] as const) button(view, text, () => (turn = at), () => turn === at);
  if (slime.setColour) {
    const look = row('colour');
    for (const [text, hex] of [['blue', 0x3fa9f8], ['mint', 0x7fd6ab], ['lilac', 0xb096e8], ['rose', 0xee8fa0], ['amber', 0xecbb58]] as const) button(look, text, () => slime.setColour!(hex));
    for (const solid of [1, 0.85, 0.7, 0.5]) button(look, solid === 1 ? 'solid' : `${Math.round(solid * 100)}%`, () => slime.setOpacity!(solid));
  }

  let last = performance.now();
  const tick = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (!stopped) {
      advance(dt * speed);
    }
    draw();
    lights.forEach((show) => show());
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  (window as unknown as Record<string, unknown>).__CREATURE__ = {
    creature: slime,
    acts: kind.acts,
    faces: kind.faces,
    play,
    face: (one: string | null) => (slime.forcedFace = one),
    /** Stops time, goes this many sixtieths of a second on, and says how it stands. */
    step,
    go: () => (stopped = false),
    turn: (to: number) => (turn = to),
    measure: () => slime.measure(),
  };
}
