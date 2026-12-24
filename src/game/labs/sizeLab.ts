/**
 * The size lab: `?size`.
 *
 * The hero's gift (src/game/gift/) tried with no hero and no world: on a bare floor in the game's own light,
 * with a post of his height for scale, stand a pebble, a turnip, the game's log, a stool, a real slime and a
 * real boar. Each can be made small, normal or big at a button; time stops, steps and slows; what he has
 * trained can be set; and a readout says each thing's size, the hold it has left, its mass and its solid part.
 *
 * Marks, with nothing to read: a ring under a changed thing that empties as its hold runs out (red when it
 * was asked past his reach), a tremble before it goes, and the post shaking while he would stagger.
 *
 * From a script: `__SIZE__` (see the end of this file), and `npm run play -- "?size&blind" run=scripts/runs/size-lab.js`.
 * What he trains here is kept under a key of the lab's own, never the player's. See docs/size-gift.md.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../engine3d/toonMaterial';
import { loadStaticGlb } from '../assets';
import { CREATURES, type Subject } from '../creatures/creatures';
import { sizeableCritter, sizeableObject, sizeableUsable, Sizeables, type Sizeable } from '../gift/sizeable';
import { CLASSES, COUNT_TOP, Gift, HOLD_TOP, holdSeconds, REACH_TOP, SCALE, type Asked, type Size, type Training } from '../gift/sizing';
import { PLANS, partLength, WOOD, type PartDef } from '../home/builds';
import { makeStick, STICK } from '../home/sticks';
import { makeLog } from '../home/woodcutting';
import { addDaylight, setPicture, SUN_OFFSET } from '../world/daylight';
import { FOREST, type Level, type Usable } from '../world/level';

const FRAME = 1 / 60;
const SPEEDS = [1, 0.5, 0.25, 0.1];
/** The lab's own training, apart from the player's (`spire.gift.v1`). */
const LAB_KEY = 'spire.gift.lab.v1';
/** Where each thing stands along the row, in metres from the middle. The boar has room to be big. */
const PLACES = { pebble: -5.5, turnip: -4.5, log: -3.0, stool: -0.9, slime: 1.3, boar: 4.2 } as const;
export type ThingName = keyof typeof PLACES;
const NAMES = Object.keys(PLACES) as ThingName[];

/** A pebble: a lump of stone 9 cm across, lying on its flat side. */
function makePebble(): THREE.Mesh {
  const shape = new THREE.IcosahedronGeometry(0.045, 2);
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const lump = 1 + 0.16 * Math.sin(x * 70 + 1) * Math.sin(y * 55 + 2) + 0.1 * Math.sin(z * 90);
    at.setXYZ(i, x * lump * 1.15, y * lump * 0.62, z * lump * 0.9);
  }
  shape.computeVertexNormals();
  const pebble = new THREE.Mesh(shape, createToonMaterial({ color: 0x8d8a84 }));
  pebble.name = 'Pebble';
  return pebble;
}

/** A turnip: a white root with a purple shoulder, and three leaves. 9 cm across, 21 cm with its leaves. Its origin is under it. */
function makeTurnip(): THREE.Group {
  const turnip = new THREE.Group();
  turnip.name = 'Turnip';
  const outline = [[0, 0], [0.012, 0.004], [0.03, 0.03], [0.043, 0.06], [0.045, 0.078], [0.036, 0.098], [0.016, 0.108], [0, 0.11]].map(([r, y]) => new THREE.Vector2(r, y));
  const root = new THREE.LatheGeometry(outline, 16);
  const colours = new Float32Array(root.getAttribute('position').count * 3);
  const [white, purple, c] = [new THREE.Color(0xf1ead8), new THREE.Color(0x8d4a8a), new THREE.Color()];
  for (let i = 0; i < colours.length / 3; i++) {
    const y = root.getAttribute('position').getY(i);
    c.lerpColors(white, purple, THREE.MathUtils.smoothstep(y, 0.055, 0.09)).toArray(colours, i * 3);
  }
  root.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const skin = createToonMaterial({ color: 0xffffff });
  skin.vertexColors = true;
  turnip.add(new THREE.Mesh(root, skin));
  const green = createToonMaterial({ color: 0x4f8a3c });
  green.side = THREE.DoubleSide;
  for (let i = 0; i < 3; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6).scale(0.55, 1.9, 0.18).translate(0, 0.055, 0), green);
    leaf.position.y = 0.1;
    leaf.rotation.set(0.5, (i * Math.PI * 2) / 3 + 0.4, 0, 'YXZ');
    turnip.add(leaf);
  }
  return turnip;
}

/**
 * The stool of the first book (builds.ts `PLANS.stool`), finished: each part where the plan has it, drawn
 * plainly as the game draws them (rails as split wood, a half log, sticks). Made here from the plan and not
 * by `createBuilds`, which keeps what it makes in the player's saved house.
 */
function makeStool(): THREE.Group {
  const stool = new THREE.Group();
  stool.name = 'Stool';
  const [bark, split] = [createToonMaterial({ color: 0x3f2c1c }), createToonMaterial({ color: 0x9c7a4e })];
  const piece = (part: PartDef, index: number): THREE.Object3D => {
    if (part.material === 'stick') {
      const stick = makeStick(index);
      const thin = WOOD.stick.side / 2 / STICK.radius;
      stick.scale.set(partLength(part) / STICK.length, thin, thin);
      return stick;
    }
    if (part.material === 'half_log') {
      const { length, radius } = WOOD.half_log;
      const half = new THREE.Group();
      // (As builds.ts `halfLogShape`: lying along x, its flat face up, the middle of that face at the origin.)
      half.add(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 14, 1, false, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), bark));
      half.add(new THREE.Mesh(new THREE.PlaneGeometry(length, 2 * radius).rotateX(-Math.PI / 2), split));
      return half;
    }
    return new THREE.Mesh(new THREE.BoxGeometry(partLength(part), WOOD.rail.side, WOOD.rail.side), [split, split, bark, split, bark, split]);
  };
  PLANS.stool.parts.forEach((part, index) => {
    const one = piece(part, index);
    one.position.set(...part.at);
    one.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(...part.along).normalize());
    stool.add(one);
  });
  return stool;
}

export async function startSizeLab(): Promise<void> {
  const modes = new URLSearchParams(location.search);
  document.getElementById('app')?.remove();
  document.getElementById('toast')?.remove();
  document.getElementById('loading')?.remove();
  document.title = 'Size lab';
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#8f96a3';
  const bar = document.createElement('div');
  bar.id = 'size-bar';
  bar.style.cssText = 'position:fixed;left:0;top:0;padding:8px;display:flex;flex-direction:column;gap:5px;font:13px/1.2 ui-monospace,Menlo,monospace;color:#fff;z-index:2;max-width:92vw';
  document.body.appendChild(bar);
  const info = document.createElement('div');
  info.id = 'size-info';
  info.style.cssText = 'position:fixed;left:8px;bottom:8px;font:12px/1.4 ui-monospace,Menlo,monospace;color:#fff;text-shadow:0 1px 2px #000;z-index:2;white-space:pre';
  document.body.appendChild(info);

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  setPicture(renderer);
  renderer.domElement.style.cssText = 'display:block';
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8f96a3);
  const sun = addDaylight(scene);
  // (At the middle of the woods, as the creature lab: the boar leans to the real land's slope, which is level there.)
  const [ox, oz] = [FOREST.x, FOREST.z];
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: 0x6f7a52, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(ox, 0, oz);
  floor.receiveShadow = true;
  const grid = new THREE.GridHelper(90, 90, 0x4a5238, 0x5d6745);
  grid.position.set(ox, 0.002, oz);
  // The hero's height, 1.75 m, as a plain post: for scale. It shakes while he would stagger.
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.75, 12).translate(0, 0.875, 0), new THREE.MeshStandardMaterial({ color: 0xd8c7a8 }));
  post.position.set(ox - 6.6, 0, oz);
  post.castShadow = true;
  scene.add(floor, grid, post);
  const open: Level = {
    group: new THREE.Group(),
    surfaces: [{ x0: ox - 90, x1: ox + 90, z0: oz - 90, z1: oz + 90, y0: 0, y1: 0 }],
    blockers: [],
    spawn: { x: ox, y: 0, z: oz },
    cameraSolids: [],
    usables: [],
    trees: [],
    placeName: () => '',
  };

  // ----- The gift, and the six things -----
  const gift = new Gift({ store: localStorage, key: LAB_KEY });
  const sizeables = new Sizeables(gift);
  const things = {} as Record<ThingName, Sizeable>;
  const creatures = new Map<ThingName, Subject>();
  const stand = (object: THREE.Object3D, name: ThingName, y = 0) => {
    object.position.set(ox + PLACES[name], y, oz);
    object.traverse((o) => (o.castShadow = true));
    scene.add(object);
    return object;
  };
  // A pebble of 0.25 kg (stone, 2,600 kg/m³) and a turnip of 0.2 kg.
  things.pebble = sizeables.add(sizeableObject('pebble', stand(makePebble(), 'pebble', 0.028), { klass: 'pebble', mass: 0.25, radius: 0.05, height: 0.056, rest: 0.028 }));
  things.turnip = sizeables.add(sizeableObject('turnip', stand(makeTurnip(), 'turnip'), { klass: 'hand', mass: 0.2, radius: 0.045, height: 0.21 }));
  // The game's own log (woodcutting.ts `makeLog`: hung from its middle), as the level has it: something to carry.
  const logModel = await loadStaticGlb('land/log_oak.glb');
  const log = logModel ? makeLog(logModel) : new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.66, 18).rotateZ(Math.PI / 2), createToonMaterial({ color: 0x6e5236 }));
  const logUse: Usable = { kind: 'carry', label: 'log', x: ox + PLACES.log, z: oz, radius: 0, height: 0.11, object: stand(log, 'log', 0.112) };
  open.usables.push(logUse);
  things.log = sizeables.add(sizeableUsable('log', logUse, { klass: 'hand', mass: 8, radius: 0.33, height: 0.224, rest: 0.112 }));
  // A stool of some 9 kg: three short rails, a half log and three sticks.
  things.stool = sizeables.add(sizeableObject('stool', stand(makeStool(), 'stool'), { klass: 'furniture', mass: 9, radius: 0.34, height: PLANS.stool.height }));
  // The real slime and the real boar. Strength and mass are guessed: docs/size-gift.md.
  // (`?own=none` sizes them by their object alone, to see what that does to their steps.)
  const ownAs = modes.get('own') === 'none' ? 'none' : null;
  for (const [name, kind, strength, mass, own] of [['slime', 'slime', 1, 30, 'all'], ['boar', 'boar', 4, 90, 'steps']] as const) {
    const one = await CREATURES[kind].make();
    if (!one) continue;
    one.placeAt(ox + PLACES[name], oz, name === 'boar' ? Math.PI / 2 : 0);
    one.object.traverse((o) => (o.castShadow = true));
    scene.add(one.object);
    creatures.set(name, one);
    things[name] = sizeables.add(sizeableCritter(name, one, { klass: 'creature', mass, strength, own: ownAs ?? own }));
  }
  const present = NAMES.filter((n) => things[n]);

  // ----- Marks: a ring under each changed thing, emptying as its hold runs out -----
  const rings = new Map<ThingName, { mesh: THREE.Mesh; step: number }>();
  const ringMaterial = { fine: new THREE.MeshBasicMaterial({ color: 0xffd76a, side: THREE.DoubleSide }), over: new THREE.MeshBasicMaterial({ color: 0xe2543c, side: THREE.DoubleSide }) };
  const markRings = () => {
    for (const name of present) {
      const share = gift.shareLeft(name);
      let ring = rings.get(name);
      if (share === null) {
        if (ring) ring.mesh.visible = false;
        continue;
      }
      const step = Math.ceil(share * 48);
      if (!ring) {
        ring = { mesh: new THREE.Mesh(new THREE.BufferGeometry(), ringMaterial.fine), step: -1 };
        ring.mesh.rotation.x = -Math.PI / 2;
        scene.add(ring.mesh);
        rings.set(name, ring);
      }
      const thing = things[name];
      const r = Math.max(0.12, thing.radius) + 0.08 * thing.scale;
      if (ring.step !== step) {
        ring.mesh.geometry.dispose();
        ring.mesh.geometry = new THREE.RingGeometry(1, 1.14, 48, 1, Math.PI / 2, (step / 48) * Math.PI * 2);
        ring.step = step;
      }
      ring.mesh.material = gift.changeOf(name)?.overreach ? ringMaterial.over : ringMaterial.fine;
      ring.mesh.visible = true;
      ring.mesh.scale.setScalar(r);
      ring.mesh.position.set(thing.object.position.x, 0.006, thing.object.position.z);
    }
  };

  // ----- Views -----
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 200);
  const VIEWS: Record<string, { eye: [number, number, number]; at: [number, number, number] }> = {
    all: { eye: [-0.5, 2.4, 15.2], at: [-0.5, 0.85, 0] },
    low: { eye: [-0.6, 0.9, 17.5], at: [-0.6, 0.9, 0] },
    top: { eye: [-0.6, 21, 0.01], at: [-0.6, 0, 0] },
    end: { eye: [-13, 2.2, 5], at: [0, 0.6, 0] },
  };
  let view = 'all';
  let close: ThingName | null = null;
  const focus = new THREE.Vector3();
  const draw = () => {
    if (close && things[close]) {
      const thing = things[close];
      const far = Math.max(0.35, thing.height, thing.radius * 2) * 4.2;
      const p = thing.object.position;
      focus.set(p.x, thing.height * 0.5, p.z);
      camera.position.set(p.x + far * 0.45, thing.height * 0.5 + far * 0.3, p.z + far);
    } else {
      const v = VIEWS[view] ?? VIEWS.all;
      focus.set(ox + v.at[0], v.at[1], oz + v.at[2]);
      camera.position.set(ox + v.eye[0], v.eye[1], oz + v.eye[2]);
    }
    camera.lookAt(focus);
    sun.target.position.set(ox, 0, oz);
    sun.position.copy(sun.target.position).add(SUN_OFFSET);
    const [w, h] = [window.innerWidth, window.innerHeight];
    if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio())) {
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(w, h);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };

  // ----- Time -----
  let stopped = false;
  let speed = 1;
  let clock = 0;
  let stagger = 0;
  let last: (Asked & { thing: string; size: Size }) | null = null;
  const advance = (dt: number) => {
    clock += dt;
    stagger = Math.max(0, stagger - dt);
    sizeables.update(dt);
    for (const [name, one] of creatures) {
      // Its own time runs slow when it is big and quick when it is small.
      one.update(dt * things[name].pace, open);
      if (Math.hypot(one.body.x - ox - PLACES[name], one.body.z - oz) > 12) one.placeAt(ox + PLACES[name], oz, one.yaw);
    }
    post.rotation.z = stagger > 0 ? Math.sin(clock * 34) * 0.07 * Math.min(1, stagger * 4) : 0;
    markRings();
  };
  const step = (seconds = FRAME, drawn = false) => {
    stopped = true;
    for (let i = 0; i < Math.max(1, Math.round(seconds / FRAME)); i++) advance(FRAME);
    if (drawn) draw();
    return state();
  };

  // ----- What it says -----
  const round = (n: number, places = 3) => (Number.isFinite(n) ? Math.round(n * 10 ** places) / 10 ** places : n);
  const stateOf = (name: ThingName) => {
    const thing = things[name];
    const change = gift.changeOf(name);
    return {
      klass: thing.klass,
      living: thing.living,
      size: gift.sizeOf(name),
      scale: round(thing.scale, 4),
      phase: change?.phase ?? 'normal',
      holds: change ? round(change.holds) : 0,
      left: change && change.phase !== 'back' ? round(Math.max(0, change.left)) : 0,
      overreach: change?.overreach ?? false,
      ended: change?.ended ?? null,
      mass: round(thing.mass),
      radius: round(thing.radius, 4),
      height: round(thing.height, 4),
      pace: round(thing.pace),
      tough: round(thing.tough),
      drawn: thing.object.scale.toArray().map((v) => round(v, 4)),
      y: round(thing.object.position.y, 4),
    };
  };
  const state = () => ({
    time: round(clock),
    training: { ...gift.training },
    reachClass: gift.reachClass,
    holdSeconds: round(holdSeconds(gift.training.hold)),
    most: gift.most,
    held: gift.held.map((c) => c.id),
    stagger: round(stagger),
    last,
    things: Object.fromEntries(present.map((n) => [n, stateOf(n)])) as Record<ThingName, ReturnType<typeof stateOf>>,
  });
  const report = () => {
    const t = gift.training;
    const lines = present.map((n) => {
      const s = stateOf(n);
      const hold = s.phase === 'held' || s.phase === 'out' ? (Number.isFinite(s.holds) ? `${s.left.toFixed(1)} s of ${s.holds.toFixed(1)}` : 'until let go') : s.phase === 'back' ? `back (${s.ended})` : '';
      return `${n.padEnd(7)} ${s.klass.padEnd(9)} ${s.size.padEnd(6)} ×${s.scale.toFixed(2)}  ${String(round(s.mass, 2)).padStart(8)} kg  r ${s.radius.toFixed(2)} m  h ${s.height.toFixed(2)} m  ${s.overreach ? 'PAST REACH  ' : ''}${hold}`;
    });
    const said = last ? `last: ${last.thing} ${last.size}: ${last.kind}${last.stagger ? `, staggered ${last.stagger} s` : ''}${last.dropped.length ? `, let go of ${last.dropped.join(', ')}` : ''}` : '';
    info.textContent = `reach ${t.reach.toFixed(2)} (${gift.reachClass})   hold ${t.hold.toFixed(2)} (${Number.isFinite(holdSeconds(t.hold)) ? `${holdSeconds(t.hold).toFixed(1)} s` : 'until let go'})   count ${t.count.toFixed(2)} (${gift.held.length} of ${gift.most})\n${said}\n${lines.join('\n')}`;
  };

  // ----- What it does -----
  const ask = (name: ThingName | 'all', size: Size): Asked | null | Record<string, Asked | null> => {
    if (name === 'all') return Object.fromEntries(present.map((n) => [n, ask(n, size) as Asked | null]));
    const answer = sizeables.ask(name, size);
    if (answer) {
      stagger = Math.max(stagger, answer.stagger);
      last = { ...answer, thing: name, size };
    }
    return answer;
  };
  /** Everything normal at once with no pop, the creatures back in their places and at rest, the clock at nought. What he has trained stays. */
  const reset = () => {
    gift.clear();
    for (const name of present) things[name].setScale(1);
    for (const [name, one] of creatures) {
      one.placeAt(ox + PLACES[name], oz, name === 'boar' ? Math.PI / 2 : 0);
      one.play('idle');
    }
    clock = stagger = 0;
    last = null;
    markRings();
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
  for (const name of [...present, 'all'] as const) {
    const line = row(name);
    for (const size of ['small', 'normal', 'big'] as const) button(line, size, () => ask(name, size), () => name !== 'all' && gift.sizeOf(name) === size);
    if (name !== 'all') button(line, 'close', () => (close = close === name ? null : name), () => close === name);
    const one = name !== 'all' ? creatures.get(name) : undefined;
    if (one) for (const act of name === 'boar' ? ['idle', 'walk', 'trot'] : ['idle', 'hop', 'happy']) button(line, act, () => one.play(act), () => one.act === act);
  }
  const train = row('trained');
  for (const [what, top, low] of [['reach', REACH_TOP, 0], ['hold', HOLD_TOP, 0], ['count', COUNT_TOP, 1]] as const) {
    button(train, `${what} −`, () => gift.train({ [what]: Math.max(low, Math.ceil(gift.training[what]) - 1) }));
    button(train, `${what} +`, () => gift.train({ [what]: Math.min(top, Math.floor(gift.training[what]) + 1) }));
  }
  button(train, 'untrained', () => gift.forget());
  button(train, 'all of it', () => gift.train({ reach: REACH_TOP, hold: HOLD_TOP, count: COUNT_TOP }));
  const time = row('time');
  button(time, 'stop / go', () => (stopped = !stopped), () => stopped);
  button(time, 'one frame', () => step(FRAME, true));
  for (const s of SPEEDS) button(time, s === 1 ? 'full speed' : `${s}×`, () => (speed = s), () => speed === s);
  button(time, 'let go of all', () => gift.release());
  button(time, 'start over', reset);
  const views = row('view');
  for (const v of Object.keys(VIEWS)) button(views, v, () => ((view = v), (close = null)), () => !close && view === v);

  // (`?blind`: nothing is drawn but what a script asks for, where there is no graphics chip.)
  const blind = modes.has('blind');
  /** Driven from a script: time goes only by `step`. */
  let manual = false;
  let before = performance.now();
  const tick = (now: number) => {
    const dt = Math.min((now - before) / 1000, 0.05);
    before = now;
    if (!manual) {
      if (!stopped) advance(dt * speed);
      if (!blind) draw();
      report();
      lights.forEach((show) => show());
    }
    requestAnimationFrame(tick);
  };
  markRings();
  requestAnimationFrame(tick);

  (window as unknown as Record<string, unknown>).__SIZE__ = {
    ready: true,
    get manual() {
      return manual;
    },
    set manual(on: boolean) {
      manual = on;
    },
    /** The things there are: pebble, turnip, log, stool, slime, boar. `'all'` stands for every one, in that order. */
    names: present,
    sizes: SCALE,
    classes: CLASSES,
    /** Ask a thing to be big, small or normal: the gift's answer (`kind`, `holds`, `stagger`, `dropped`). */
    grow: (name: ThingName | 'all') => ask(name, 'big'),
    shrink: (name: ThingName | 'all') => ask(name, 'small'),
    normal: (name: ThingName | 'all') => ask(name, 'normal'),
    ask,
    /** Let go of one thing, or of all. */
    release: (name?: ThingName) => gift.release(name),
    reset,
    /** Every number: what he has trained, what is held, and each thing's size, hold, mass and solid part. */
    state,
    /** Set what he has trained: `{ reach: 0..6, hold: 0..10, count: 1..6 }`, any of them. Kept under the lab's own key. */
    train: (to: Partial<Training>) => gift.train(to),
    forget: () => gift.forget(),
    /** Stops time and goes this many seconds on, a sixtieth at a time (one frame when left out); draws if `drawn`. Says the state. */
    step,
    go: () => (stopped = false),
    draw,
    /** A view of the row: `all`, `low`, `top`, `end`. */
    view: (name: string) => ((view = name), (close = null)),
    /** Close on one thing, or null for the row. */
    close: (name: ThingName | null) => (close = name),
    /** A creature's act: `act('boar', 'walk')`. */
    act: (name: ThingName, act: string) => creatures.get(name)?.play(act),
    /** Where a creature's feet (or base) are as drawn, and which are down: for measuring what size does to its steps. */
    contacts: (name: ThingName) => creatures.get(name)?.contacts().map((c) => ({ name: c.name, down: c.down, at: c.at.toArray() })) ?? [],
    /** The box round a thing as drawn (a skinned body's box is that of its rest pose). */
    box: (name: ThingName) => {
      things[name].object.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(things[name].object);
      return { min: box.min.toArray(), max: box.max.toArray(), size: box.getSize(new THREE.Vector3()).toArray() };
    },
    gift,
    sizeables,
    things,
    creatures,
    usables: open.usables,
    post,
    scene,
    camera,
    renderer,
  };
}
