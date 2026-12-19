import * as THREE from 'three';
import { LeafThroughObject } from 'leafthrough';
import { BOOKS } from '../home/builds';
import { paintBook, PAGE_ASPECT } from '../home/bookPages';
import { trailTheHand } from '../home/bookFlex';
import { addBoards, type Boards } from '../home/bookBoards';

/**
 * The book lab: `?book`. A book alone on a table in 3D, its leaves drawn by bookPages.ts and turned
 * by LeafThrough (docs/house-building.md): drag a page by its corner, or turn with the arrows.
 * Time can be stopped, stepped and slowed, and the camera put at fixed views, so that a turn can be
 * looked at frame by frame and two attempts set side by side.
 *
 * From a script, `__BOOK__` in the page, or `npm run play -- "?book" run=scripts/runs/book-turn.js`:
 *   step(seconds)               time goes on by this much (frames of 1/60 s), drawn
 *   next(), prev(), goTo(page)  turn the leaves
 *   drag([x, y], [x, y], s)     press at the first point on screen (0..1 of the view), drag to the second over s seconds, let go
 *   view(name)                  'reading' | 'low' | 'corner' | 'top'
 *   book, scene, camera, renderer
 * `?book=<id>` picks the book (default simple_furniture); `&blank=<n>` its blank leaves at the back; `&flex=0` without
 * the paper trailing the hand when a page is pulled back (bookFlex.ts), to compare; `&paper=<mm>` how thick a leaf is (0.5); `&boards=0`
 * without the hard covers (bookBoards.ts).
 */

const VIEWS: Record<string, { at: [number, number, number]; look: [number, number, number]; fov: number }> = {
  // As the hero would hold it to read: from above and in front, the whole spread.
  reading: { at: [0, 2.25, 1.55], look: [0, 0, 0.12], fov: 40 },
  // Low over the table, to see the thickness of the block and how high a turning leaf rises.
  low: { at: [0, 0.55, 2.6], look: [0, 0.12, 0], fov: 38 },
  // Close on the right page's outer corner, where a page is taken to turn it.
  corner: { at: [1.55, 0.95, 1.35], look: [0.75, 0, -0.35], fov: 34 },
  // Straight down, for the outlines of the leaves.
  top: { at: [0, 3.2, 0.001], look: [0, 0, 0], fov: 40 },
};

export async function startBookLab(): Promise<void> {
  document.getElementById('app')?.remove();
  document.getElementById('toast')?.remove();
  document.title = 'Book lab';
  document.body.style.margin = '0';
  document.body.style.background = '#1d140d';
  const query = new URLSearchParams(location.search);
  const bookId = query.get('book') || 'simple_furniture';

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  document.body.appendChild(renderer.domElement);
  Object.assign(renderer.domElement.style, { display: 'block', touchAction: 'none' });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1d140d);
  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.05, 40);

  // A plain wooden table, in warm light from one side, as by a window.
  const table = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), new THREE.MeshStandardMaterial({ color: 0x5a3d26, roughness: 0.85 }));
  table.rotation.x = -Math.PI / 2;
  // (A little under the boards, for the spine to round out beneath an open book: bookBoards.ts FLOOR.)
  table.position.y = -0.04;
  table.receiveShadow = true;
  scene.add(table);
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x3a2a1c, 1.25));
  const sun = new THREE.DirectionalLight(0xffe2b8, 2.4);
  sun.position.set(-2.2, 4, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 12 });
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  const status = document.createElement('div');
  Object.assign(status.style, { position: 'fixed', left: '12px', bottom: '10px', color: '#e8d6b0', font: '13px Georgia, serif', opacity: '0.8' });
  status.textContent = 'Drawing the pages…';
  document.body.appendChild(status);

  /** How thick a leaf is, in millimetres: what makes the block of leaves stand. */
  const PAPER_MM = Number(query.get('paper') ?? 0.5);
  const pages = await paintBook(bookId, { stock: () => 0, made: () => 0, blankLeaves: Number(query.get('blank') ?? 6) });

  const book = new LeafThroughObject(
    { renderer, camera },
    {
      pages,
      layout: 'spread',
      pageAspect: PAGE_ASPECT,
      preload: Infinity,
      paper: {
        // The paper is in the pages themselves (bookPages.ts): no grain of its own, no sheen, old ink is matte.
        grain: false,
        showThrough: 0.05,
        inkGloss: 0,
        roughness: 0.95,
        metalness: 0,
        backColor: '#e6d6ae',
        cutout: true,
        // Each leaf this thick, in millimetres, on a page 170 mm wide: heavy old rag paper. `&paper=<mm>` to try another.
        sheetGap: PAPER_MM / 170,
        wrinkles: 0.8,
        bulge: 1.2,
      },
      lighting: { shadows: true, sun: { position: [-2.2, 2.4, 4] } },
      motion: { jitter: true },
      interaction: { drag: true, click: true, hold: false, hover: true, keyboard: 'global' },
    }
  );
  // Its pages stand on z = 0 facing +z: laid on the table, facing up.
  book.rotation.x = -Math.PI / 2;
  book.traverse((o) => {
    o.castShadow = true;
    o.receiveShadow = true;
  });
  scene.add(book);

  let viewName = 'reading';
  const view = (name: string) => {
    const v = VIEWS[name];
    if (!v) return;
    viewName = name;
    camera.fov = v.fov;
    // On a narrow screen, back off: the spread is twice as wide as it is tall.
    const back = Math.max(1, 1.6 / camera.aspect);
    camera.position.set(v.look[0] + (v.at[0] - v.look[0]) * back, v.look[1] + (v.at[1] - v.look[1]) * back, v.look[2] + (v.at[2] - v.look[2]) * back);
    camera.lookAt(...v.look);
    camera.updateProjectionMatrix();
    // (At once, not at the next drawing: a script measures with it straight after.)
    camera.updateMatrixWorld();
  };
  view(query.get('view') ?? 'reading');
  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    view(viewName);
  });

  // ----- Time: its own clock, so it can be stopped, stepped and slowed -----
  // LeafThrough starts each turn at performance.now() and moves it on by the time given to tick(): the two have to be
  // one clock. A clock of the lab's own, starting at 0, left every page that was let go waiting in the air for a time
  // that never came (the browser's clock was already seconds on, from drawing the pages). So in the lab the browser's
  // clock is the lab's: it runs at the lab's speed, stops when the lab is paused, and steps when the lab steps.
  const realNow = performance.now.bind(performance);
  let clock = realNow();
  performance.now = () => clock;
  let speed = 1;
  let paused = false;
  /** Set by a script: the page's own frames stop, and only `step` moves time. */
  let manual = false;
  // A held page bends toward the hand both ways (bookFlex.ts); `&flex=0` leaves LeafThrough as it is, to compare.
  let flex = query.get('flex') === '0';
  // Hard covers and a spine (bookBoards.ts), once its pages are laid out; `&boards=0` without, to compare.
  let boards: Boards | null = null;
  let boarding = query.get('boards') === '0';
  const frame = (dt: number) => {
    if (!flex) flex = trailTheHand(book);
    if (!boarding && (book as unknown as { view?: { engine?: unknown } }).view?.engine) {
      boarding = true;
      void addBoards(book, BOOKS[bookId]?.title ?? bookId, PAGE_ASPECT).then((b) => (boards = b));
    }
    clock += dt * 1000;
    book.tick(clock);
    boards?.update();
    renderer.render(scene, camera);
  };
  let last = realNow();
  const loop = () => {
    const now = realNow();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!manual) frame(paused ? 0 : dt * speed);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  const step = (seconds: number) => {
    for (let i = 0, n = Math.max(1, Math.round(seconds * 60)); i < n; i++) frame(1 / 60);
  };

  /** A pointer event at a point of the view given as 0..1 across and down. */
  const pointer = (type: string, at: [number, number]) => {
    const r = renderer.domElement.getBoundingClientRect();
    renderer.domElement.dispatchEvent(new PointerEvent(type, { clientX: r.left + at[0] * r.width, clientY: r.top + at[1] * r.height, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true }));
  };
  /** Press, drag and let go, with time going on between, frame by frame. `each` is called after every frame (for pictures). */
  const drag = async (from: [number, number], to: [number, number], seconds = 0.8, each?: (k: number) => Promise<void> | void) => {
    pointer('pointerdown', from);
    const n = Math.max(2, Math.round(seconds * 60));
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      pointer('pointermove', [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]);
      step(1 / 60);
      await each?.(i);
    }
    pointer('pointerup', to);
  };

  // ----- The bar -----
  const bar = document.createElement('div');
  bar.id = 'book-lab-bar';
  Object.assign(bar.style, { position: 'fixed', top: '10px', left: '10px', display: 'flex', flexWrap: 'wrap', gap: '6px', font: '13px Georgia, serif' });
  const button = (label: string, act: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    Object.assign(b.style, { background: '#3a271a', color: '#ecdcb8', border: '1px solid #6e4c32', borderRadius: '4px', padding: '4px 9px', cursor: 'pointer', font: 'inherit' });
    b.addEventListener('click', act);
    bar.appendChild(b);
  };
  button('◀ turn back', () => book.prev());
  button('turn on ▶', () => book.next());
  button('cover', () => book.goTo(0));
  button('stool', () => book.goTo(3));
  button('pause', () => (paused = !paused));
  button('step', () => {
    paused = true;
    frame(1 / 60);
  });
  button('0.25×', () => (speed = speed === 1 ? 0.25 : 1));
  for (const name of Object.keys(VIEWS)) button(name, () => view(name));
  document.body.appendChild(bar);

  const tell = () => {
    status.textContent = `${BOOKS[bookId]?.title ?? bookId} · page ${book.page} of ${book.pageCount} · ${book.turning ? 'turning' : 'still'} · view ${viewName} · ${paused ? 'paused' : speed === 1 ? 'running' : `${speed}×`} · drag a page by its corner, or ← →`;
  };
  setInterval(tell, 250);

  const handle = {
    book,
    scene,
    camera,
    renderer,
    get ready() {
      return true;
    },
    get manual() {
      return manual;
    },
    set manual(on: boolean) {
      manual = on;
    },
    step,
    next: () => book.next(),
    prev: () => book.prev(),
    goTo: (n: number, animate = false) => book.goTo(n, { animate }),
    drag,
    view,
    pause: (on = true) => (paused = on),
  };
  (window as unknown as Record<string, unknown>).__BOOK__ = handle;
}
