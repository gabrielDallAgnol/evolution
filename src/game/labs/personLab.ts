/**
 * The person lab: `?person`.
 *
 * People made from the hero's body (src/game/people/person.ts) on a bare floor in the game's own light, with no
 * hero and no world: none, one, five or twenty of them at a button. Each stands and breathes, can be made to walk
 * a short path there and back, to watch the camera, to step back, to do an act, and to show each mark. Time
 * stops, steps and slows. The readout says what the frame draws (draw calls, triangles) and what the people cost
 * the processor.
 *
 * `?person=5` starts with five. From a script: `__PERSON__` (see the end of this file), and
 * `npm run play -- "?person&blind" run=scripts/runs/person-lab.js size=160x100`. See docs/people.md.
 */
import * as THREE from 'three';
import { addDaylight, setPicture, SUN_OFFSET } from '../world/daylight';
import { CROWD_LOOKS, MARKS, Person, type ActName, type MarkKind } from '../people/person';

const FRAME = 1 / 60;
const VIEWS: Record<string, { from: [number, number, number]; to: [number, number, number] }> = {
  all: { from: [0, 2.6, 9.5], to: [0, 0.9, -1.5] },
  one: { from: [0.6, 1.5, 2.6], to: [0, 1.05, 0] },
  face: { from: [0.15, 1.62, 0.95], to: [0, 1.55, 0] },
  mark: { from: [0.5, 1.7, 2.3], to: [0, 1.62, 0] },
  side: { from: [7, 1.4, 0], to: [0, 1, 0] },
  top: { from: [0, 14, 0.01], to: [0, 0, 0] },
};

export async function startPersonLab(): Promise<void> {
  const modes = new URLSearchParams(location.search);
  document.getElementById('app')?.remove();
  document.getElementById('toast')?.remove();
  document.getElementById('loading')?.remove();
  document.title = 'Person lab';
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#8f96a3';
  const bar = document.createElement('div');
  bar.id = 'person-bar';
  bar.style.cssText = 'position:fixed;left:0;top:0;padding:8px;display:flex;flex-direction:column;gap:5px;font:13px/1.2 ui-monospace,Menlo,monospace;color:#fff;z-index:2;max-width:92vw';
  document.body.appendChild(bar);
  const info = document.createElement('div');
  info.id = 'person-info';
  info.style.cssText = 'position:fixed;left:8px;bottom:8px;font:12px/1.4 ui-monospace,Menlo,monospace;color:#fff;text-shadow:0 1px 2px #000;z-index:2;white-space:pre';
  document.body.appendChild(info);

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  setPicture(renderer);
  renderer.domElement.style.cssText = 'display:block';
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8f96a3);
  const sun = addDaylight(scene);
  sun.position.copy(SUN_OFFSET);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x6f7a52, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const grid = new THREE.GridHelper(60, 60, 0x4a5238, 0x5d6745);
  grid.position.y = 0.002;
  scene.add(floor, grid);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 200);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);

  // ----- The people -----
  const people: Person[] = [];
  /** Where the k-th of n stands: one in the middle; more, in rows of five facing the camera. */
  const placeOf = (k: number, n: number): [number, number] => {
    if (n === 1) return [0, 0];
    const [col, row] = [k % 5, Math.floor(k / 5)];
    const inRow = Math.min(5, n - row * 5);
    return [(col - (inRow - 1) / 2) * 1.3, -row * 1.5];
  };
  let making = Promise.resolve(0);
  /** Have `n` people on the floor. Resolves to how many there are. */
  const count = (n: number): Promise<number> => {
    making = making.then(async () => {
      while (people.length > n) people.pop()!.remove();
      for (let i = people.length; i < n; i++) {
        const one = await Person.make(CROWD_LOOKS[i % CROWD_LOOKS.length], i + 1);
        if (!one) break;
        scene.add(one.group);
        people.push(one);
      }
      people.forEach((p, k) => {
        p.place(...placeOf(k, people.length), 0);
        p.watch(null);
        p.update(0);
      });
      view = people.length <= 1 ? 'one' : 'all';
      return people.length;
    });
    return making;
  };

  let view = 'one';
  let stopped = false;
  let speed = 1;
  let clock = 0;
  /** Milliseconds the people's own frame took, smoothed. */
  let cost = 0;
  const advance = (dt: number) => {
    clock += dt;
    const from = performance.now();
    for (const p of people) p.update(dt);
    cost += (performance.now() - from - cost) * 0.05;
  };
  const draw = () => {
    const v = VIEWS[view] ?? VIEWS.all;
    camera.position.set(...v.from);
    camera.lookAt(...v.to);
    renderer.render(scene, camera);
  };
  const report = () => {
    const r = renderer.info.render;
    info.textContent = `${people.length} people   ${r.calls} draw calls, ${Math.round(r.triangles / 1000)}k triangles a frame   people's own frame ${cost.toFixed(2)} ms   t ${clock.toFixed(1)} s`;
  };
  const step = (seconds = FRAME, drawn = false) => {
    stopped = true;
    for (let i = 0; i < Math.max(1, Math.round(seconds / FRAME)); i++) advance(FRAME);
    if (drawn) draw();
    return people.map((p) => p.state());
  };

  // ----- What they can be told to do -----
  /** Each walks 3 m ahead and back to where they stood. */
  const walk = () => people.forEach((p) => p.walkTo({ x: p.x, z: p.z + 3 }, { x: p.x, z: p.z }));
  const stepBack = () => people.forEach((p) => p.stepBack(-Math.sin(p.yaw), -Math.cos(p.yaw), 0.6));
  const watch = (on: boolean) => people.forEach((p) => p.watch(on ? camera.position : null));
  const act = (name: ActName) => people.forEach((p) => p.act(name));
  const mark = (kind: MarkKind, seconds = 2, size = 1) => people.forEach((p) => p.mark(kind, seconds, size));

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
  const many = row('people');
  for (const n of [0, 1, 5, 20]) button(many, String(n), () => void count(n), () => people.length === n);
  const does = row('do');
  button(does, 'walk', walk);
  button(does, 'step back', stepBack);
  button(does, 'watch me', () => watch(true));
  button(does, 'look ahead', () => watch(false));
  for (const name of ['flinch', 'peer', 'think'] as const) button(does, name, () => act(name));
  const marks = row('mark');
  for (const kind of MARKS) button(marks, kind, () => mark(kind, 2.5, kind === 'astonish' ? 1.8 : 1));
  const time = row('time');
  button(time, 'stop / go', () => (stopped = !stopped), () => stopped);
  button(time, 'one frame', () => step(FRAME, true));
  for (const s of [1, 0.5, 0.25, 0.1]) button(time, s === 1 ? 'full speed' : `${s}×`, () => (speed = s), () => speed === s);
  const views = row('view');
  for (const v of Object.keys(VIEWS)) button(views, v, () => (view = v), () => view === v);

  // (`?blind`: nothing is drawn but what a script asks for, where there is no graphics chip.)
  const blind = modes.has('blind');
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
  await count(Math.max(0, Math.min(40, Number(modes.get('person')) || 1)));
  requestAnimationFrame(tick);

  (window as unknown as Record<string, unknown>).__PERSON__ = {
    ready: true,
    get manual() {
      return manual;
    },
    set manual(on: boolean) {
      manual = on;
    },
    people,
    /** Have this many people: `await __PERSON__.count(20)`. */
    count,
    /** Stops time and goes this many seconds on, a sixtieth at a time; draws if `drawn`. Says each person's state. */
    step,
    go: () => (stopped = false),
    draw,
    /** `all`, `one`, `face`, `mark`, `side`, `top`. */
    view: (name: string) => (view = name),
    walk,
    stepBack,
    watch,
    act,
    mark,
    marks: MARKS,
    looks: CROWD_LOOKS,
    scene,
    camera,
    renderer,
  };
}
