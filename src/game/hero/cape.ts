/**
 * A cloth cape on the hero, solved by three-drape (NeDO in WebGPU), as a trial: only with `?cape` in the address.
 * See docs/cloth.md, where the cloth lab (`?cloth=cape`) measured what it costs.
 *
 * The cape's top edge is pinned to his chest bone and moved with it every frame; his body (without arms and hands,
 * which would fling it about) is what it falls against, and the ground. Without WebGPU it hangs still from the bone
 * and says why. three-drape and its weights are fetched only when `?cape` is there.
 *
 * `&capeinfo` shows a line of numbers at the foot of the screen (the cloth's speed beside real time above all: a
 * frame rate of 60 hides a cloth in slow motion). `__GAME__.features.cape.stats()` gives the same.
 */
import * as THREE from 'three';
import type { FeatureDef, World } from '../features';
import { LIGHT } from '../quality';

type DrapeModule = typeof import('three-drape');
type Drape = import('three-drape').Drape;
type DrapeCloth = import('three-drape').DrapeCloth;

const ASKED = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const asked = (name: string, otherwise: number) => Number(ASKED.get(name)) || otherwise;
/** Segments across and down (`&capeacross=`, `&capedown=`). */
const ACROSS = asked('capeacross', LIGHT ? 14 : 18);
const DOWN = asked('capedown', LIGHT ? 20 : 24);
/**
 * Substeps a second (`&capedt=`). The network was trained at 300; in the whole game on an M1 a cloth of 1,300
 * triangles at 150 got half of real time, the scene's drawing sharing the chip (docs/cloth.md).
 */
const SUBSTEPS = asked('capedt', 120);
/**
 * The cloth: a heavy wool cloak. Surface density in kg/m² (`&capedensity=`; light cotton is about 0.15, the first cape
 * 0.25) and bending stiffness (`&capebend=`: higher gives fewer, rounder folds). Stretch and area stiffness rise with
 * the weight, so a heavier cape hangs as long and does not sag like rubber.
 */
const DENSITY = asked('capedensity', 0.6);
const BEND = asked('capebend', 0.012);
/**
 * Calming it (`&capedamp=`, `&capesmooth=`). three-drape's damping slows the cloth against the world, not against him:
 * it takes the swing out, but while he runs it also holds the cape back like air (docs/cloth.md). Smoothing replaces
 * part of each vertex's speed with its neighbours' and leaves the whole cape's motion alone: it takes out ripples.
 */
const DAMPING = ASKED.has('capedamp') ? Number(ASKED.get('capedamp')) : 2;
const SMOOTHING = ASKED.has('capesmooth') ? Number(ASKED.get('capesmooth')) : 0.3;
/** Optimizer iterations a substep (`&capeiter=`; the library's default is 15). */
const ITERATIONS = asked('capeiter', 10);
const WIDTH_TOP = 0.42;
const WIDTH_BOTTOM = 0.7;
const LENGTH = 1.0;

export const capeFeature: FeatureDef = {
  name: 'cape',
  when: (world) => world.modes.has('cape') && !world.alone,
  create: (world) => {
    const material = new THREE.MeshStandardMaterial({ color: 0x7a1f24, roughness: 0.85, side: THREE.DoubleSide });
    const geometry = new THREE.PlaneGeometry(1, 1, ACROSS, DOWN);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.name = 'cape';
    world.scene.add(mesh);
    const rest = Float32Array.from(geometry.attributes.position.array as ArrayLike<number>);

    let backend = 'loading';
    let error = '';
    let drapeModule: DrapeModule | null = null;
    let drape: Drape | null = null;
    let cloth: DrapeCloth | null = null;
    let body: THREE.SkinnedMesh | null = null;
    let chest: THREE.Bone | null = null;
    /** Each pinned vertex and where it sits in the chest bone's frame. */
    let pins: Array<{ index: number; local: THREE.Vector3 }> = [];
    let building = false;
    let owed = 0;
    let lastPromise: Promise<void> | null = null;
    let simulated = 0;
    let real = 0;
    const lastPin = new THREE.Vector3();
    const submit: number[] = [];

    const info = world.modes.has('capeinfo') ? document.createElement('div') : null;
    if (info) {
      info.style.cssText = 'position:fixed;left:50%;bottom:4px;transform:translateX(-50%);font:11px ui-monospace,Menlo,monospace;color:#fff;background:rgba(0,0,0,.5);padding:2px 6px;border-radius:4px;z-index:50;pointer-events:none';
      document.body.appendChild(info);
    }

    // WebGPU first, then the library: without it nothing more is fetched.
    const started = (async () => {
      const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
      const adapter = gpu ? await gpu.requestAdapter().catch(() => null) : null;
      if (!adapter) {
        backend = 'none: no WebGPU';
        console.warn(`Cape: WebGPU is not available (${gpu ? 'no adapter' : 'navigator.gpu is missing; it needs https or localhost'}); the cape hangs still.`);
        world.say('The cape needs WebGPU: it hangs still here', 6);
        return;
      }
      try {
        drapeModule = await import('three-drape');
        drape = await drapeModule.Drape.create({
          weights: '/assets/cloth/nedo-48.bin',
          backend: 'webgpu',
          params: {
            dt: 1 / SUBSTEPS,
            iterations: ITERATIONS,
            selfContact: false,
            windDrag: asked('capedrag', 0.25),
            contactRadius: SUBSTEPS >= 150 ? 0.008 : 0.012,
            velocitySmoothing: SMOOTHING,
            damping: DAMPING,
          },
        });
        drape.addPlane(new THREE.Vector3(0, 1, 0), 0);
        backend = `WebGPU (${drape.precision})`;
      } catch (e) {
        error = String((e as Error)?.message ?? e);
        backend = 'none: three-drape failed';
        console.warn('Cape: three-drape could not start; the cape hangs still.', e);
        drape = null;
      }
    })();

    /** The hero's own body mesh and chest bone, once his model is in. */
    const findBody = () => {
      const root = world.heroModel();
      if (!root) return false;
      let found: THREE.SkinnedMesh | null = null;
      root.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isSkinnedMesh || m.name.endsWith('_outline') || !m.visible) return;
        if (!found || m.geometry.attributes.position.count > found.geometry.attributes.position.count) found = m;
      });
      if (!found) return false;
      const b = found as THREE.SkinnedMesh;
      const spine2 = b.skeleton.bones.find((bone) => /Spine2$/.test(bone.name));
      if (!spine2) return false;
      body = b;
      chest = spine2;
      return true;
    };

    /**
     * The cape where it hangs from him now: a trapezium curved round his back, its top behind and above the shoulders.
     * Made in his model's own frame (he faces +z there) and put into the world.
     */
    const shape = () => {
      const root = world.heroModel()!;
      root.updateMatrixWorld(true);
      const toRoot = root.matrixWorld.clone().invert();
      const at = chest!.getWorldPosition(new THREE.Vector3()).applyMatrix4(toRoot);
      const top = at.y + 0.15;
      const back = at.z - 0.15;
      const position = geometry.attributes.position;
      for (let i = 0; i < position.count; i++) {
        const u = rest[3 * i] + 0.5; // 0 left to 1 right
        const v = 0.5 - rest[3 * i + 1]; // 0 top to 1 bottom
        const width = WIDTH_TOP + (WIDTH_BOTTOM - WIDTH_TOP) * v;
        const x = (u - 0.5) * width;
        // Its sides come forward round his back at the top, flatter lower down.
        const wrap = 0.07 * (1 - v) * (x / (WIDTH_TOP / 2)) ** 2;
        position.setXYZ(i, x, top - v * LENGTH, back - 0.03 * v + wrap);
      }
      position.needsUpdate = true;
      mesh.position.set(0, 0, 0);
      mesh.quaternion.identity();
      mesh.scale.set(1, 1, 1);
      mesh.updateMatrixWorld(true);
      geometry.applyMatrix4(root.matrixWorld);
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    };

    /** The cape made afresh where he is (first, and after he is put somewhere else, a faint or a door). */
    const build = async () => {
      building = true;
      try {
        await started;
        if (cloth && drape) drape.removeCloth(cloth);
        cloth = null;
        shape();
        // Its top row (the first ACROSS + 1 vertices of the grid) is pinned.
        const position = geometry.attributes.position;
        const pinned = Array.from({ length: ACROSS + 1 }, (_, i) => i);
        chest!.updateWorldMatrix(true, false);
        pins = pinned.map((i) => ({ index: i, local: chest!.worldToLocal(new THREE.Vector3().fromBufferAttribute(position, i)) }));
        chest!.getWorldPosition(lastPin);
        mesh.visible = true;
        if (!drape) {
          // No solver: the cape goes with his chest as it hangs.
          chest!.attach(mesh);
          return;
        }
        cloth = await drape.addCloth(mesh, { pin: pinned, material: { density: DENSITY, bendStiffness: BEND, stretchStiffness: 10 * (DENSITY / 0.2), areaStiffness: 20 * (DENSITY / 0.2) } });
        if (!drape.meshColliders.length) {
          const skin = body!.geometry.attributes.skinIndex;
          const weight = body!.geometry.attributes.skinWeight;
          const boneOf = (v: number) => {
            let best = 0;
            for (let k = 1; k < 4; k++) if (weight.getComponent(v, k) > weight.getComponent(v, best)) best = k;
            return body!.skeleton.bones[skin.getComponent(v, best)]?.name ?? '';
          };
          const kept = new Uint8Array(body!.geometry.attributes.position.count);
          for (let v = 0; v < kept.length; v++) kept[v] = /(Hips|Spine|Spine1|Spine2|Neck|Shoulder|UpLeg|Leg)$/.test(boneOf(v)) ? 1 : 0;
          drape.addMesh(body!, { margin: 0.008, triangles: (a, b, c) => !!(kept[a] && kept[b] && kept[c]) });
        }
        drape.placeColliders();
        owed = 0;
      } catch (e) {
        error = String((e as Error)?.message ?? e);
        console.warn('Cape: could not be made', e);
      } finally {
        building = false;
      }
    };

    /**
     * How much the cape moves on him: the middle of its bottom edge, in his chest bone's frame, every frame. `swing` is
     * how far it strays from where it usually is (cm, root mean square) and `reach` the most; `speed` how fast it goes
     * on him (cm/s, mean). Reset with `api.swingReset()`.
     */
    const bottom = DOWN * (ACROSS + 1) + Math.floor(ACROSS / 2);
    let samples: THREE.Vector3[] = [];
    let travel = 0;
    let travelTime = 0;
    const onHim = new THREE.Vector3();
    const chestAt = new THREE.Vector3();
    const chestTurn = new THREE.Quaternion();
    const chestScale = new THREE.Vector3();
    const swing = () => {
      if (samples.length < 2) return { swingCm: 0, reachCm: 0, speedCmS: 0, frames: samples.length };
      const mean = samples.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(samples.length);
      const far = samples.map((p) => p.distanceTo(mean));
      return {
        swingCm: 100 * Math.sqrt(far.reduce((a, d) => a + d * d, 0) / far.length),
        reachCm: 100 * Math.max(...far),
        speedCmS: travelTime ? (100 * travel) / travelTime : 0,
        frames: samples.length,
      };
    };
    const pinAt = new THREE.Vector3();
    const stats = () => ({
      damping: DAMPING,
      smoothing: SMOOTHING,
      density: DENSITY,
      ...swing(),
      backend,
      triangles: 2 * ACROSS * DOWN,
      substepsPerSecond: SUBSTEPS,
      iterations: ITERATIONS,
      submitMs: submit.length ? submit.reduce((a, b) => a + b, 0) / submit.length : 0,
      stepMs: drape?.lastStepMs ?? 0,
      clothSpeed: real ? simulated / real : 0,
      error,
    });

    return {
      update: ({ dt, hitstop }) => {
        if (body && !body.parent) {
          // His body was changed (another outfit): the cape is made again on the new one.
          for (const c of [...(drape?.meshColliders ?? [])]) drape!.removeCollider(c);
          body = null;
        }
        if (!body || !chest) {
          if (!building && findBody()) void build();
          return;
        }
        if (building || !cloth || !drape) return;
        const step = hitstop ? 0 : Math.min(dt, 0.1);
        chest.updateWorldMatrix(true, false);
        const now = chest.getWorldPosition(pinAt);
        // Put somewhere else in a moment (a faint, a door, `?water`): made again there, not dragged.
        if (now.distanceTo(lastPin) > 1.5) {
          void build();
          return;
        }
        lastPin.copy(now);
        if (step <= 0) return;
        for (const p of pins) cloth.setPinPosition(p.index, pinAt.copy(p.local).applyMatrix4(chest.matrixWorld));
        // drape.step() ignores a call while two steps are under way and that frame's time is lost; it is kept and
        // given to the next step that is taken (docs/cloth.md).
        owed += step;
        const from = performance.now();
        const promise = drape.step(owed);
        submit.push(performance.now() - from);
        if (submit.length > 60) submit.shift();
        if (promise !== lastPromise) {
          simulated += Math.min(owed, drape.maxSubsteps * drape.params.dt);
          owed = 0;
          lastPromise = promise;
          promise.catch((e) => (error = String(e)));
        }
        real += step;
        // Where its bottom is on him (the positions of the last step written back).
        // (By the bone's place and turn only: its matrix may carry the model's scale, and this is in metres.)
        chest.matrixWorld.decompose(chestAt, chestTurn, chestScale);
        onHim.fromBufferAttribute(geometry.attributes.position, bottom).applyMatrix4(mesh.matrixWorld).sub(chestAt).applyQuaternion(chestTurn.invert());
        const previous = samples[samples.length - 1];
        if (previous) {
          travel += previous.distanceTo(onHim);
          travelTime += step;
        }
        samples.push(onHim.clone());
        if (samples.length > 3000) samples.shift();
        if (info) {
          const s = stats();
          info.textContent = `cape ${backend} · ${s.triangles} tris · cloth ${(s.clothSpeed * 100).toFixed(0)}% of real time · step ${s.stepMs.toFixed(0)} ms · main ${s.submitMs.toFixed(1)} ms${error ? ` · ${error}` : ''}`;
        }
      },
      api: {
        stats,
        mesh,
        rebuild: () => void build(),
        swingReset: () => {
          samples = [];
          travel = travelTime = 0;
        },
      },
    };
  },
};
