/**
 * The creation screen: http://localhost:5173/?create, and before play when no hero has been made yet.
 *
 * The quiet moment between dying and waking (docs/story-and-world.md): the hero alone on a little ground in the game's
 * own morning light, breathing (his baked idle), turning slowly. Drag to turn him, the wheel to come in to his face.
 * The player picks his outfit and the colour of his hair, eyes and skin, sees him change at once, and wakes.
 *
 * Everything shown is the game's own: his body as play loads it (loadBodyGlb, which lays the look on: heroLook.ts), his
 * hair (heroHairMesh.ts), his idle (public/assets/hero/moves/<body>/idle.json), the game's daylight (daylight.ts and
 * daytime.ts). The choices come from public/assets/palettes.json. See docs/character-creation.md.
 *
 * From a script: `__CREATE__` (see the end of this file): `choose({ eyes: 'green' })`, `view('face')`, `turn(0.6)`,
 * `light('evening')`, `step(1/60)`; `manual = true` stops its own clock.
 */
import * as THREE from 'three';
import { eyelids } from './eyelids';
import { attachInkOutline } from '../../engine3d/toonMaterial';
import { loadBodyGlb } from '../assets';
import { BASE_BODY } from './bodySkeleton';
import { addDaylight, setPicture, SUN_OFFSET } from '../world/daylight';
import { createDaytime } from '../world/daytime';
import { hairMeshFor, hairPlace, type HeroHairMesh } from './heroHairMesh';
import { currentLook, forgetWearers, loadPalette, OUTFITS, saveLook, showLook, type HeroLook, type Palette } from './heroLook';
import { skyUniforms } from '../world/skyLight';
import { tidySkinWeights } from './skinWeights';

interface Baked {
  fps: number;
  duration: number;
  loop: boolean;
  bones: string[];
  frames: number[][];
}

/** The hours the screen can be lit at: the hour he wakes, noon, and evening (for tuning colours in both). */
const HOURS = { morning: 9.5, noon: 12, evening: 17.4 } as const;
type Light = keyof typeof HOURS;

/** Where the camera looks from, whole (0) to his face (1): height looked at, distance, and how far above it it stands. */
const WHOLE = { at: 0.9, far: 4.6, up: 0.08 };
const FACE = { at: 1.6, far: 1.1, up: 0.02 };
/** How fast he turns on his own, radians a second, and how long after a drag before he starts again. */
const TURN_SPEED = 0.16;
const TURN_REST = 4;

const CSS = `
#create { position: fixed; inset: 0; overflow: hidden; background: #9fb3c4; font-family: ui-serif, Georgia, 'Times New Roman', serif; color: #2b2622; user-select: none; }
#create canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; cursor: grab; touch-action: none; }
#create canvas.dragging { cursor: grabbing; }
#create .veil { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(ellipse 70% 80% at 40% 55%, rgba(255,250,240,0) 55%, rgba(255,248,236,0.35) 100%); }
#create .panel { position: absolute; right: clamp(12px, 3vw, 40px); top: 50%; transform: translateY(-50%); width: min(340px, 42vw); padding: 22px 24px 20px; border-radius: 14px; background: rgba(250, 246, 238, 0.72); backdrop-filter: blur(6px); box-shadow: 0 6px 30px rgba(40, 34, 28, 0.12); display: flex; flex-direction: column; gap: 14px; }
#create h2 { margin: 0 0 2px; font-weight: 500; font-size: 22px; letter-spacing: 0.04em; }
#create .row { display: flex; flex-direction: column; gap: 7px; }
#create .label { display: flex; justify-content: space-between; font-size: 13px; letter-spacing: 0.06em; text-transform: uppercase; color: #6d6156; }
#create .label b { font-weight: 400; text-transform: none; letter-spacing: 0; color: #2b2622; font-style: italic; }
#create .choices { display: flex; flex-wrap: wrap; gap: 7px; }
#create .swatch { width: 26px; height: 26px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.9); box-shadow: 0 0 0 1px rgba(60,50,40,0.25); padding: 0; cursor: pointer; }
#create .swatch.on { box-shadow: 0 0 0 2px #2b2622; }
#create .outfit { flex: 1; padding: 7px 4px; border-radius: 8px; border: 1px solid rgba(60,50,40,0.25); background: rgba(255,255,255,0.5); font: inherit; font-size: 13px; color: inherit; cursor: pointer; }
#create .outfit.on { background: #fffaf2; border-color: #2b2622; }
#create .views { display: flex; gap: 6px; font-size: 12px; }
#create .views button { flex: 1; padding: 4px; border-radius: 6px; border: 1px solid rgba(60,50,40,0.2); background: transparent; font: inherit; color: #6d6156; cursor: pointer; }
#create .wake { margin-top: 6px; padding: 11px; border-radius: 10px; border: none; background: #3a2f27; color: #f6efe3; font: inherit; font-size: 17px; letter-spacing: 0.08em; cursor: pointer; }
#create .wake:hover { background: #4a3d33; }
#create .hint { font-size: 12px; color: #8a7d70; text-align: center; }
#create .loading { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); font-style: italic; color: #4a4038; }
@media (max-width: 640px) { #create .panel { top: auto; bottom: 10px; transform: none; left: 10px; right: 10px; width: auto; } }
`;

export async function startCreation(): Promise<void> {
  document.getElementById('app')?.remove();
  document.getElementById('toast')?.remove();
  document.title = 'The Spire';
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement('div');
  root.id = 'create';
  root.innerHTML = `<canvas></canvas><div class="veil"></div><div class="loading">…</div>`;
  document.body.appendChild(root);
  const canvas = root.querySelector('canvas')!;

  // ----- The stage: a little ground in the game's own light -----
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  setPicture(renderer);
  const scene = new THREE.Scene();
  const sky = new THREE.Color(0xb9c9d6);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 7, 22);
  const sun = addDaylight(scene);
  const ambient = scene.children.find((o): o is THREE.HemisphereLight => (o as THREE.HemisphereLight).isHemisphereLight)!;
  const daytime = createDaytime(scene, sun, new URLSearchParams(`hour=${HOURS.morning}`));
  daytime.running = false;
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.05, 80);
  const ground = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    r.addColorStop(0, '#7d8f5a');
    r.addColorStop(0.55, '#748a55');
    r.addColorStop(1, '#748a55');
    g.fillStyle = r;
    g.fillRect(0, 0, 256, 256);
    let luck = 5;
    const chance = () => (luck = (Math.imul(luck, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 2600; i++) {
      const [x, y] = [chance() * 256, chance() * 256];
      const s = 80 + chance() * 60;
      g.strokeStyle = `rgba(${s * 0.75},${s * 1.1},${s * 0.5},0.4)`;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (chance() - 0.5) * 3, y - 2 - chance() * 4);
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(10, 10);
    const m = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
    return m;
  })();
  scene.add(ground);

  const resize = () => {
    const w = Math.max(320, root.clientWidth);
    const h = Math.max(240, root.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  // ----- The hero: his body as play loads it, his hair, his idle -----
  const [palette, body] = await Promise.all([loadPalette(), loadBodyGlb(`armour/set_${BASE_BODY}.glb`)]);
  let look: HeroLook = await currentLook();
  const hero = new THREE.Group();
  scene.add(hero);
  let hair: HeroHairMesh | null = null;
  const bones = new Map<string, THREE.Bone>();
  if (body) {
    hero.add(body);
    const meshes: THREE.SkinnedMesh[] = [];
    body.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone);
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
    });
    // (Gathered first: the ink line is a mesh added inside each, which a traverse would walk into.)
    hero.updateMatrixWorld(true);
    for (const m of meshes) {
      tidySkinWeights(m);
      m.castShadow = true;
      m.frustumCulled = false;
      // The same line as round him in play (equipment.ts setBody), measured in his own scale.
      const size = m.getWorldScale(new THREE.Vector3()).x;
      attachInkOutline(m, 0.0095 / Math.max(size, 0.05), 0x1b1412, 0.045);
    }
    hero.updateMatrixWorld(true);
    let mesh: THREE.SkinnedMesh | null = null;
    body.traverse((o) => {
      if (!mesh && (o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh;
    });
    const at = mesh ? hairPlace(mesh) : null;
    if (at) hair = await hairMeshFor(BASE_BODY, at.head, at.place);
  }
  const hipsBone = [...bones.values()].find((b) => /Hips$/.test(b.name));
  let idle: Baked | null = null;
  try {
    idle = await (await fetch(`${import.meta.env.BASE_URL}assets/hero/moves/${BASE_BODY}/idle.json`)).json();
  } catch {
    idle = null; // he stands as he was made
  }
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  /** His bones as the baked idle has them at a time (as the move stage plays a move). */
  const pose = (t: number) => {
    if (!idle || !hipsBone) return;
    const n = idle.frames.length;
    const f = (((t * idle.fps) % n) + n) % n;
    const i = Math.floor(f);
    const j = (i + 1) % n;
    const u = f - i;
    const [a, b] = [idle.frames[i], idle.frames[j]];
    idle.bones.forEach((name, k) => {
      const bone = bones.get(name);
      if (bone) bone.quaternion.copy(qa.fromArray(a, 3 + k * 4).slerp(qb.fromArray(b, 3 + k * 4), u));
    });
    hipsBone.position.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
  };

  // ----- The choices -----
  root.querySelector('.loading')?.remove();
  const panel = document.createElement('div');
  panel.className = 'panel';
  root.appendChild(panel);
  const hex = (c: string) => c;
  const rows: Array<{ key: keyof HeroLook; label: string; options: Array<{ id: string; name: string; paint: string }>; kind: 'swatch' | 'outfit' }> = [
    { key: 'outfit', label: 'Clothes', kind: 'outfit', options: OUTFITS.map((o) => ({ id: o.id, name: o.name, paint: '' })) },
    { key: 'hair', label: 'Hair', kind: 'swatch', options: palette.hair.map((h) => ({ id: h.name, name: h.name, paint: `linear-gradient(160deg, ${hex(h.shine)} 0%, ${hex(h.tip)} 35%, ${hex(h.root)} 100%)` })) },
    { key: 'eyes', label: 'Eyes', kind: 'swatch', options: palette.eyes.colours.map((c) => ({ id: c.name, name: c.name, paint: c.colour })) },
    { key: 'skin', label: 'Skin', kind: 'swatch', options: palette.skin.colours.map((c) => ({ id: c.name, name: c.name, paint: c.colour })) },
  ];
  panel.innerHTML = `<h2>Before you wake</h2>`;
  const refreshers: Array<() => void> = [];
  for (const row of rows) {
    const el = document.createElement('div');
    el.className = 'row';
    const label = document.createElement('div');
    label.className = 'label';
    label.innerHTML = `<span>${row.label}</span><b></b>`;
    const choices = document.createElement('div');
    choices.className = 'choices';
    const buttons = row.options.map((o) => {
      const b = document.createElement('button');
      b.className = row.kind;
      b.title = o.name;
      b.dataset.choice = `${row.key}:${o.id}`;
      if (row.kind === 'outfit') b.textContent = o.name;
      else b.style.background = o.paint;
      b.addEventListener('click', () => void choose({ [row.key]: o.id }));
      choices.appendChild(b);
      return { b, o };
    });
    refreshers.push(() => {
      for (const { b, o } of buttons) b.classList.toggle('on', look[row.key] === o.id);
      label.querySelector('b')!.textContent = row.options.find((o) => o.id === look[row.key])?.name ?? '';
    });
    el.append(label, choices);
    panel.appendChild(el);
  }
  const views = document.createElement('div');
  views.className = 'views';
  views.innerHTML = `<button data-view="body">Whole</button><button data-view="face">Face</button>`;
  views.addEventListener('click', (e) => {
    const v = (e.target as HTMLElement).dataset.view;
    if (v) view(v as 'face' | 'body');
  });
  panel.appendChild(views);
  const wakeButton = document.createElement('button');
  wakeButton.className = 'wake';
  wakeButton.textContent = 'Wake up';
  wakeButton.addEventListener('click', () => void wake());
  panel.appendChild(wakeButton);
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = 'Drag to turn him · scroll to come closer';
  panel.appendChild(hint);
  const refresh = () => refreshers.forEach((r) => r());
  refresh();

  let changing = Promise.resolve();
  const choose = (pick: Partial<HeroLook>) => {
    look = { ...look, ...pick };
    refresh();
    changing = showLook(look);
    return changing;
  };

  // ----- Turning and coming close -----
  let turn = 0.35;
  let restFor = 0;
  let near = 0; // 0 whole .. 1 face
  let nearAim = 0;
  let dragging: { x: number; turn: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = { x: e.clientX, turn };
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    turn = dragging.turn + (e.clientX - dragging.x) * 0.01;
    restFor = TURN_REST;
  });
  const letGo = () => {
    dragging = null;
    canvas.classList.remove('dragging');
  };
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointercancel', letGo);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      nearAim = THREE.MathUtils.clamp(nearAim - e.deltaY * 0.0015, 0, 1);
    },
    { passive: false }
  );
  const view = (v: 'face' | 'body' | 'three-quarter') => {
    nearAim = v === 'body' ? 0 : 1;
    if (v === 'three-quarter') turn = 0.6;
    else if (v === 'face') turn = 0;
    restFor = TURN_REST;
  };

  // ----- Light -----
  /** The daylight's own values, before the hour takes them down (as daylight.ts makes them). */
  const DAY = { sun: sun.color.clone(), sunI: sun.intensity, amb: ambient.color.clone(), ambI: ambient.intensity };
  const light = (which: Light) => {
    daytime.hour = HOURS[which];
  };
  const shine = () => {
    sun.color.copy(DAY.sun);
    sun.intensity = DAY.sunI;
    ambient.color.copy(DAY.amb);
    ambient.intensity = DAY.ambI;
    // The hour changes the sky's shared colours too: kept and put back, so the game finds them as they were.
    const keep = [skyUniforms.uSkyLow.value.clone(), skyUniforms.uSkyHigh.value.clone(), skyUniforms.uCloud.value.clone(), skyUniforms.uNight.value] as const;
    daytime.apply();
    sky.copy(skyUniforms.uSkyLow.value).lerp(new THREE.Color(0xe8e2d6), 0.35);
    (scene.fog as THREE.Fog).color.copy(sky);
    skyUniforms.uSkyLow.value.copy(keep[0]);
    skyUniforms.uSkyHigh.value.copy(keep[1]);
    skyUniforms.uCloud.value.copy(keep[2]);
    skyUniforms.uNight.value = keep[3];
  };

  // ----- Time -----
  let clock = 0;
  let plain = false;
  let last = performance.now();
  let running = true;
  const api = {
    ready: false,
    manual: false,
    palette: palette as Palette,
    get look() {
      return { ...look };
    },
    choose,
    view,
    /** Turn him to an angle (radians; 0 faces the camera) and hold him there. */
    turn(a: number) {
      turn = a;
      restFor = 1e9;
    },
    /** Come in from the whole of him (0) to his face (1). */
    near(n: number) {
      nearAim = near = THREE.MathUtils.clamp(n, 0, 1);
    },
    light,
    /** For pictures: the panel hidden and he stands in the middle (`false` puts them back). */
    plain(on = true) {
      plain = on;
      panel.style.display = on ? 'none' : '';
    },
    step(dt: number) {
      frame(dt);
    },
    render() {
      frame(0);
    },
    wake,
  };
  function frame(dt: number) {
    clock += dt;
    if (restFor > 0) restFor -= dt;
    else if (!dragging) turn += dt * TURN_SPEED;
    near += (nearAim - near) * Math.min(1, dt * 5 || 1);
    hero.rotation.y = turn;
    pose(clock);
    hero.updateMatrixWorld(true);
    hair?.update(dt, null);
    eyelids.update(dt, 0, -1, false);
    shine();
    const k = THREE.MathUtils.smoothstep(near, 0, 1);
    const at = THREE.MathUtils.lerp(WHOLE.at, FACE.at, k);
    const far = THREE.MathUtils.lerp(WHOLE.far, FACE.far, k);
    const up = THREE.MathUtils.lerp(WHOLE.up, FACE.up, k);
    // Offset to the left of the panel: he stands left of the middle of the screen.
    const aside = plain ? 0 : THREE.MathUtils.lerp(0.55, 0.14, k) * Math.min(1, camera.aspect / 1.4);
    camera.position.set(aside, at + up * far, far);
    camera.lookAt(aside, at, 0);
    sun.target.position.set(0, 0.8, 0);
    sun.position.copy(sun.target.position).add(SUN_OFFSET);
    renderer.render(scene, camera);
  }
  const loop = (now: number) => {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (!api.manual) frame(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Enter') void wake();
  };
  window.addEventListener('keydown', onKey);

  // ----- Waking -----
  let woken = false;
  async function wake() {
    if (woken) return;
    woken = true;
    await changing;
    saveLook({ ...look, outfit: OUTFITS.some((o) => o.id === look.outfit) ? look.outfit : OUTFITS[0].id });
    // The loading screen comes back over him while the woods are made; the game takes it away (docs/loading.md).
    const cover = document.getElementById('loading');
    if (cover) {
      cover.classList.remove('gone');
      const fill = document.getElementById('loading-fill');
      if (fill) fill.style.width = '4%';
      const text = document.getElementById('loading-text');
      if (text) text.textContent = 'Waking';
      await new Promise((r) => setTimeout(r, 600));
    }
    running = false;
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', resize);
    forgetWearers();
    renderer.dispose();
    renderer.forceContextLoss();
    root.remove();
    style.remove();
    // The address keeps everything but `create`, so a reload plays.
    const q = new URLSearchParams(location.search);
    q.delete('create');
    history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}${location.hash}`);
    delete (window as unknown as Record<string, unknown>).__CREATE__;
    const game = await import('../game');
    game.startGame({ awake: true });
  }

  frame(0);
  // The page's loading screen (index.html) was up while he was made; it fades now, and is kept for waking.
  const cover = document.getElementById('loading');
  if (navigator.webdriver) cover?.remove();
  else cover?.classList.add('gone');
  api.ready = true;
  (window as unknown as Record<string, unknown>).__CREATE__ = api;
}
