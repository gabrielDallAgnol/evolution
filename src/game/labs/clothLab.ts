/**
 * The cloth lab: a trial of three-drape (NeDO, a learned cloth solver run in WebGPU compute shaders) beside the game's
 * own WebGL drawing. Nothing in the game uses it; it is only here, at http://localhost:5173/?cloth. See docs/cloth.md.
 *
 *   ?cloth=flag   a banner pinned along its top edge, with wind changed live
 *   ?cloth=cape   a cape on the hero, pinned to his chest bone, as he walks and runs round a ring
 *   ?cloth=drop   a sheet dropped onto a ball
 *
 * Switches: `&res=16|32|64` cloth segments a side; `&dt=300` substeps a second (300 is what the network was trained at);
 * `&iter=15` optimizer iterations a substep; `&pending=1` every step finished before the next (measures a step whole);
 * `&self=1` cloth-cloth contact (off here; about twice the cost); `&backend=cpu` the library's CPU solver (slow);
 * `&gpu=0` as a browser without WebGPU: the cloth is shown still, with a warning.
 *
 * three-drape and its weights (public/assets/cloth/nedo-48.bin) are fetched only by this page: main.ts imports this
 * file only for `?cloth`, and the service worker does not keep the weights.
 *
 * From a script: `__CLOTH__.stats()` gives the numbers the overlay shows; `__CLOTH__.wind(x, y, z)`.
 */
import * as THREE from 'three';
import { addDaylight, setPicture } from '../world/daylight';
import { loadBodyGlb } from '../assets';
import { BASE_BODY } from '../hero/bodySkeleton';
import { tidySkinWeights } from '../hero/skinWeights';

type Case = 'flag' | 'cape' | 'drop';

interface Baked {
  fps: number;
  duration: number;
  speed: number;
  bones: string[];
  frames: number[][];
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export async function startClothLab(which: string | null): Promise<void> {
  const query = new URLSearchParams(location.search);
  const kind: Case = which === 'cape' || which === 'drop' ? which : 'flag';
  const res = Math.max(2, Math.min(128, Number(query.get('res')) || 32));
  const substepsPerSecond = Number(query.get('dt')) || 300;

  document.getElementById('app')?.remove();
  document.getElementById('toast')?.remove();
  document.title = `Cloth lab: ${kind}`;
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';
  const overlay = document.createElement('pre');
  overlay.style.cssText = 'position:fixed;left:8px;top:8px;margin:0;padding:6px 8px;font:12px ui-monospace,Menlo,monospace;color:#fff;background:rgba(0,0,0,.55);z-index:2;pointer-events:none';
  document.body.appendChild(overlay);
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;right:8px;top:8px;display:flex;flex-direction:column;gap:4px;font:12px ui-monospace,Menlo,monospace;color:#fff;background:rgba(0,0,0,.55);padding:6px 8px;z-index:2';
  document.body.appendChild(bar);

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  setPicture(renderer);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.domElement.style.cssText = 'display:block';
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const sky = new THREE.Color(0xa9c3d8);
  scene.background = sky;
  addDaylight(scene);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 100);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x5f7a3f, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const clothMaterial = new THREE.MeshStandardMaterial({ color: kind === 'cape' ? 0x7a1f24 : 0xc9a23a, roughness: 0.85, side: THREE.DoubleSide });

  // ----- WebGPU, or nothing: three-drape's CPU solver is only for tiny meshes, so without WebGPU the cloth stays still -----
  const wantCpu = query.get('backend') === 'cpu';
  let gpuReason = '';
  if (query.get('gpu') === '0') gpuReason = 'turned off with &gpu=0';
  else if (!wantCpu) {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    if (!gpu) gpuReason = 'navigator.gpu is missing';
    else if (!(await gpu.requestAdapter().catch(() => null))) gpuReason = 'no WebGPU adapter';
  }

  // ----- The things for each case -----
  /** A grid of `res` × `res` segments, w wide and h high, in the xy plane, centred on x, its top edge at y = 0. */
  const sheet = (w: number, h: number) => new THREE.PlaneGeometry(w, h, res, res).translate(0, -h / 2, 0);
  let cloth: THREE.Mesh;
  let camAt = V(0, 1.2, 0);
  let camFrom = V(2.6, 1.6, 3.2);
  /** The hero, for the cape. */
  let hero: {
    root: THREE.Group;
    body: THREE.SkinnedMesh;
    bones: Map<string, THREE.Bone>;
    hips: THREE.Bone;
    chest: THREE.Bone;
    walk: Baked;
    run: Baked;
  } | null = null;
  let sphere: THREE.Mesh | null = null;

  if (kind === 'flag') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 10), new THREE.MeshStandardMaterial({ color: 0x5b4632 }));
    pole.position.set(0, 1.3, 0);
    const bar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 8).rotateZ(Math.PI / 2), pole.material);
    bar2.position.set(0, 2.5, 0);
    scene.add(pole, bar2);
    cloth = new THREE.Mesh(sheet(1.2, 1.6), clothMaterial);
    cloth.position.set(0, 2.48, 0.04);
    camAt = V(0, 1.8, 0);
    camFrom = V(2.4, 1.9, 3.2);
  } else if (kind === 'drop') {
    sphere = new THREE.Mesh(new THREE.SphereGeometry(0.38, 32, 16), new THREE.MeshStandardMaterial({ color: 0x8b877c, roughness: 0.9 }));
    sphere.position.set(0, 0.6, 0);
    scene.add(sphere);
    cloth = new THREE.Mesh(sheet(1.4, 1.4).rotateX(-Math.PI / 2).translate(0, 0, -0.7), clothMaterial);
    cloth.position.set(0.1, 1.5, 0.05);
    camAt = V(0, 0.6, 0);
    camFrom = V(1.9, 1.5, 2.2);
  } else {
    const body0 = await loadBodyGlb(`armour/set_${BASE_BODY}.glb`);
    if (!body0) {
      overlay.textContent = 'The hero body could not be loaded.';
      return;
    }
    let body: THREE.SkinnedMesh | null = null;
    body0.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      tidySkinWeights(m);
      m.castShadow = true;
      m.frustumCulled = false;
      if (!m.name.endsWith('_outline') && (!body || m.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = m;
    });
    const root = new THREE.Group();
    root.add(body0);
    scene.add(root);
    const bones = new Map<string, THREE.Bone>();
    body0.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone);
    });
    const named = (re: RegExp) => [...bones.values()].find((b) => re.test(b.name))!;
    const move = async (file: string) => (await (await fetch(`/assets/hero/moves/${BASE_BODY}/${file}.json`)).json()) as Baked;
    hero = { root, body: body!, bones, hips: named(/Hips$/), chest: named(/Spine2$/), walk: await move('walk'), run: await move('run') };
    // The cape as he stands: across his back, its top edge just behind and above the shoulders.
    poseHero(hero, hero.walk, 0);
    root.updateMatrixWorld(true);
    const shoulders = named(/Spine2$/).getWorldPosition(new THREE.Vector3());
    cloth = new THREE.Mesh(sheet(0.56, 0.95), clothMaterial);
    cloth.position.set(0, shoulders.y + 0.16, shoulders.z - 0.13);
    // Hang a little away from his back so the rest shape starts outside the collider.
    cloth.rotation.x = 0.12;
    camAt = V(0, 1.1, 0);
    camFrom = V(2.4, 1.6, -3.0);
  }
  cloth.castShadow = true;
  scene.add(cloth);
  const triangles = (cloth.geometry.index?.count ?? cloth.geometry.attributes.position.count) / 3;

  // ----- The solver -----
  let backend = 'none (static)';
  let drape: import('three-drape').Drape | null = null;
  let clothSim: import('three-drape').DrapeCloth | null = null;
  /** Each pinned vertex of the cape and where it sits in the chest bone's frame. */
  const capePins: Array<{ index: number; local: THREE.Vector3 }> = [];
  let error = '';
  if (gpuReason && !wantCpu) {
    console.warn(`Cloth lab: WebGPU is not available (${gpuReason}); the cloth is shown still. three-drape's CPU solver is too slow for this (try &backend=cpu&res=8).`);
  } else {
    try {
      const { Drape } = await import('three-drape');
      drape = await Drape.create({
        weights: '/assets/cloth/nedo-48.bin',
        backend: wantCpu ? 'cpu' : 'webgpu',
        params: {
          dt: 1 / substepsPerSecond,
          iterations: Number(query.get('iter')) || 15,
          selfContact: query.get('self') === '1',
          windDrag: kind === 'flag' ? 1 : 0.4,
          // At a coarser substep the network needs a thicker contact layer (the library's README).
          contactRadius: substepsPerSecond >= 300 ? 0.004 : 0.008,
          velocitySmoothing: 0.05,
          damping: 0.3,
        },
      });
      drape.maxPending = Number(query.get('pending')) || 2;
      drape.addPlane(V(0, 1, 0), 0);
      cloth.updateMatrixWorld(true);
      if (kind === 'flag') {
        const top = 2.48 - 1e-3;
        clothSim = await drape.addCloth(cloth, { pin: (p) => p.y > top });
      } else if (kind === 'drop') {
        drape.addSphere(sphere!.position, 0.38);
        clothSim = await drape.addCloth(cloth);
      } else {
        const h = hero!;
        const top = cloth.position.y - 1e-3;
        const pins: number[] = [];
        const at = cloth.geometry.attributes.position;
        const world = new THREE.Vector3();
        for (let i = 0; i < at.count; i++) {
          world.fromBufferAttribute(at, i).applyMatrix4(cloth.matrixWorld);
          if (world.y > top) {
            pins.push(i);
            capePins.push({ index: i, local: h.chest.worldToLocal(world.clone()) });
          }
        }
        clothSim = await drape.addCloth(cloth, { pin: pins, material: { density: 0.25, bendStiffness: 3e-3 } });
        // His body collides, but not his arms and hands: thin and fast, they would fling the cape about (the README).
        const skin = h.body.geometry.attributes.skinIndex;
        const weight = h.body.geometry.attributes.skinWeight;
        const boneOf = (v: number) => {
          let best = 0;
          for (let k = 1; k < 4; k++) if (weight.getComponent(v, k) > weight.getComponent(v, best)) best = k;
          return h.body.skeleton.bones[skin.getComponent(v, best)]?.name ?? '';
        };
        const keep = (v: number) => /(Hips|Spine|Spine1|Spine2|Neck|Shoulder|UpLeg|Leg)$/.test(boneOf(v));
        drape.addMesh(h.body, { margin: 0.008, triangles: (a, b, c) => keep(a) && keep(b) && keep(c) });
      }
      backend = drape.backend === 'webgpu' ? `WebGPU (${drape.precision})` : 'CPU';
    } catch (e) {
      error = String((e as Error)?.message ?? e);
      console.warn('Cloth lab: three-drape could not start; the cloth is shown still.', e);
      drape = null;
    }
  }

  // ----- Controls -----
  const wind = V(kind === 'flag' ? 3 : 0, 0, kind === 'flag' ? 1 : 0);
  const slider = (label: string, min: number, max: number, value: number, set: (v: number) => void) => {
    const row = document.createElement('label');
    row.style.cssText = 'display:flex;gap:6px;align-items:center';
    const input = Object.assign(document.createElement('input'), { type: 'range', min: String(min), max: String(max), step: '0.1', value: String(value) });
    const shown = document.createElement('span');
    shown.textContent = value.toFixed(1);
    input.oninput = () => {
      set(Number(input.value));
      shown.textContent = Number(input.value).toFixed(1);
    };
    row.append(label, input, shown);
    bar.appendChild(row);
  };
  slider('wind x', -10, 10, wind.x, (v) => (wind.x = v));
  slider('wind z', -10, 10, wind.z, (v) => (wind.z = v));
  let pace = kind === 'cape' ? 0 : -1; // the cape: 0 walk, 1 run, between blended; -1 no hero
  if (kind === 'cape') slider('walk→run', 0, 1, 0, (v) => (pace = v));
  let paused = false;
  const button = (label: string, act: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = act;
    bar.appendChild(b);
  };
  button('pause / go', () => (paused = !paused));
  button('reset', () => clothSim?.reset());

  // ----- Measuring -----
  const frameTimes: number[] = [];
  const submitTimes: number[] = [];
  const stepTimes: number[] = [];
  let lastStepSeen = -1;
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const keep = (xs: number[], x: number) => {
    xs.push(x);
    if (xs.length > 120) xs.shift();
  };
  const stats = () => ({
    case: kind,
    backend,
    res,
    triangles,
    simulatedVertices: clothSim?.vertexCount ?? 0,
    substepsPerStep: drape?.lastSubsteps ?? 0,
    fps: frameTimes.length ? 1000 / mean(frameTimes) : 0,
    frameMs: mean(frameTimes),
    /** Main-thread time of drape.step() up to its return: colliders sampled (and skinned on the CPU), substeps submitted. */
    submitMs: mean(submitTimes),
    /** From drape.step() to the positions written back into the mesh: the GPU's work and the readback. */
    stepMs: mean(stepTimes),
    /** Seconds of cloth simulated for each second of the world (1 is real time; under it the cloth is in slow motion). */
    clothSpeed: real ? simulated / real : 0,
    error,
  });
  (window as unknown as Record<string, unknown>).__CLOTH__ = {
    /** For `npm run play`: ready, and the parts it draws a shot with. The cloth keeps running in real time, `manual`
     * or not, since what is measured here is the cost of a frame as played. */
    ready: true,
    manual: false,
    renderer,
    scene,
    camera,
    step: () => renderer.render(scene, camera),
    stats,
    wind: (x: number, y: number, z: number) => wind.set(x, y, z),
    pace: (v: number) => (pace = v),
    pause: (p = true) => (paused = p),
  };

  // ----- The loop -----
  let last = performance.now();
  let t = 0;
  /** Where he is round the ring, in metres travelled. */
  let travelled = 0;
  const RING = 3;
  const pinAt = new THREE.Vector3();
  let owed = 0;
  let lastPromise: Promise<void> | null = null;
  /** Seconds of cloth simulated, and of the world gone by, since the start (their ratio: the cloth's speed). */
  let simulated = 0;
  let real = 0;
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    const took = now - last;
    last = now;
    keep(frameTimes, took);
    const dt = paused ? 0 : Math.min(took / 1000, 1 / 20);
    t += dt;

    if (hero && dt > 0) {
      const share = Math.max(0, pace);
      const speed = hero.walk.speed + (hero.run.speed - hero.walk.speed) * share;
      travelled += speed * dt;
      const a = travelled / RING;
      // Round a ring, facing the way he goes (he walks along +z in his own frame).
      hero.root.position.set(Math.cos(a) * RING - RING, 0, Math.sin(a) * RING);
      hero.root.rotation.y = -a;
      poseHero(hero, hero.walk, t, hero.run, share);
      hero.root.updateMatrixWorld(true);
      for (const p of capePins) clothSim?.setPinPosition(p.index, pinAt.copy(p.local).applyMatrix4(hero.chest.matrixWorld));
    }
    if (hero) {
      const h = hero.root.position;
      camera.position.copy(h).add(V(Math.cos(-hero.root.rotation.y + 2.4) * 3.2, 1.5, Math.sin(-hero.root.rotation.y + 2.4) * 3.2));
      camera.lookAt(h.x, 1.1, h.z);
    } else {
      camera.position.copy(camFrom);
      camera.lookAt(camAt);
    }

    if (drape && dt > 0) {
      drape.params.wind = [wind.x, wind.y, wind.z];
      // drape.step() ignores a call while `maxPending` steps are under way (it hands back the last one's promise), and
      // that frame's time is lost: the cloth goes slower than the world. The time is kept and given to the next step
      // that is taken, up to its cap of maxSubsteps substeps.
      owed += dt;
      const from = performance.now();
      const promise = drape.step(owed);
      keep(submitTimes, performance.now() - from);
      if (promise !== lastPromise) {
        simulated += Math.min(owed, drape.maxSubsteps * drape.params.dt);
        owed = 0;
        lastPromise = promise;
        promise.catch((e) => (error = String(e)));
      }
      real += dt;
      if (drape.lastStepMs !== lastStepSeen) {
        lastStepSeen = drape.lastStepMs;
        keep(stepTimes, drape.lastStepMs);
      }
    }
    renderer.render(scene, camera);

    const s = stats();
    overlay.textContent = [
      `cloth lab: ${kind}   (?cloth=flag|cape|drop &res= &dt= &iter= &pending=)`,
      `backend      ${backend}${gpuReason && !wantCpu ? `  [${gpuReason}]` : ''}`,
      `cloth        ${res}×${res}, ${triangles} triangles, ${s.simulatedVertices} simulated vertices`,
      `fps          ${s.fps.toFixed(0)}  (${s.frameMs.toFixed(1)} ms a frame)`,
      `step submit  ${s.submitMs.toFixed(2)} ms on the main thread`,
      `step whole   ${s.stepMs.toFixed(1)} ms to positions back (${s.substepsPerStep} substeps)`,
      `cloth speed  ${(s.clothSpeed * 100).toFixed(0)}% of real time`,
      error ? `error        ${error}` : '',
    ].filter(Boolean).join('\n');
  };
  requestAnimationFrame(tick);
}

const qa = new THREE.Quaternion();
const qb = new THREE.Quaternion();
const qc = new THREE.Quaternion();
/** His bones as a baked move has them at a time, blended toward another at the same share of its loop; the hips kept over the root. */
function poseHero(
  h: { bones: Map<string, THREE.Bone>; hips: THREE.Bone },
  a: Baked,
  t: number,
  b?: Baked,
  share = 0,
) {
  const sample = (m: Baked, time: number) => {
    const n = m.frames.length;
    const f = (((time * m.fps) % n) + n) % n;
    const i = Math.floor(f);
    return { a: m.frames[i], b: m.frames[(i + 1) % n], u: f - i };
  };
  const s = sample(a, t);
  const o = b && share > 0 ? sample(b, (t / a.duration) * b.duration) : null;
  a.bones.forEach((name, k) => {
    const bone = h.bones.get(name);
    if (!bone) return;
    qa.fromArray(s.a, 3 + k * 4).slerp(qb.fromArray(s.b, 3 + k * 4), s.u);
    if (o) qa.slerp(qc.fromArray(o.a, 3 + k * 4).slerp(qb.fromArray(o.b, 3 + k * 4), o.u), share);
    bone.quaternion.copy(qa);
  });
  const hips = V(s.a[0], s.a[1], s.a[2]).lerp(V(s.b[0], s.b[1], s.b[2]), s.u);
  if (o) hips.lerp(V(o.a[0], o.a[1], o.a[2]).lerp(V(o.b[0], o.b[1], o.b[2]), o.u), share);
  // The baked walk and run are in place (the ring moves him), as the move stage plays them.
  h.hips.position.copy(hips);
}
