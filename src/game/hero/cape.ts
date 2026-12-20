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
import { MeshBVH } from 'three-mesh-bvh';
import { LIGHT } from '../quality';
import { createToonMaterial } from '../../engine3d/toonMaterial';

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
const DENSITY = asked('capedensity', 0.9);
const BEND = asked('capebend', 0.02);
/**
 * How hard it resists stretching (`&capestretch=`), as a multiple of the library's default for its weight: 1 is
 * the library's own cloth (stretch 10, area 20 for 0.2 kg/m²) made as heavy as this one. Measured as `stretchPct`.
 */
const STRETCH = asked('capestretch', 10);
/** How much it grips his body (`&capefriction=`; the library's default is 0.6): low lets it slide over his arms. */
/**
 * What he does that no cloth can follow, by his state or the baked move he plays (`&caperigid=dodge,hit`;
 * `&caperigid=` for none): a roll is a whole somersault, and the cape wound round his neck like a scarf and stayed
 * caught there; lying on his back the cape was caught between him and the ground and blew up. (Not the held end of
 * getting up: carried stiff from his bent back, it stood out behind him like a board.) While he does one of these the
 * cape goes round with his chest as if sewn on, and is let go from where it is when he is done.
 */
const RIGID = new Set((ASKED.get('caperigid') ?? 'dodge,knocked out onto his back,knocked out onto his back (held),get up from his back').split(',').filter(Boolean));
const SELF = ASKED.has('capeself') ? ASKED.get('capeself') === '1' : true;
const FRICTION = ASKED.has('capefriction') ? Number(ASKED.get('capefriction')) : 0.6;
/**
 * Calming it (`&capedamp=`, `&capesmooth=`). three-drape's damping slows the cloth against the world, not against him:
 * it takes the swing out, but while he runs it also holds the cape back like air (docs/cloth.md). Smoothing replaces
 * part of each vertex's speed with its neighbours' and leaves the whole cape's motion alone: it takes out ripples.
 */
const DAMPING = ASKED.has('capedamp') ? Number(ASKED.get('capedamp')) : 4;
const SMOOTHING = ASKED.has('capesmooth') ? Number(ASKED.get('capesmooth')) : 0.5;
/** Optimizer iterations a substep (`&capeiter=`; the library's default is 15). */
const ITERATIONS = asked('capeiter', 15);
const WIDTH_BOTTOM = 0.7;
const LENGTH = 1.0;

export const capeFeature: FeatureDef = {
  name: 'cape',
  when: (world) => world.modes.has('cape') && !world.alone,
  create: (world) => {
    // The plane's +z side faces his back: its front is the lining, and the outside is drawn from its back.
    const geometry = new THREE.PlaneGeometry(1, 1, ACROSS, DOWN);
    const lining = createToonMaterial({ map: woolTexture('#b39a6e', null), rimStrength: 0.08 });
    const outside = createToonMaterial({ map: woolTexture('#7a2026', '#c9a23a'), side: THREE.BackSide, rimStrength: 0.12 });
    const mesh = new THREE.Mesh(geometry, lining);
    const outer = new THREE.Mesh(geometry, outside);
    outer.castShadow = true;
    outer.frustumCulled = false;
    mesh.add(outer);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.name = 'cape';
    world.scene.add(mesh);
    /** The cord and brooch at his throat, on his chest bone. */
    let clasp: THREE.Group | null = null;
    const rest = Float32Array.from(geometry.attributes.position.array as ArrayLike<number>);

    let backend = 'loading';
    let error = '';
    let drapeModule: DrapeModule | null = null;
    let drape: Drape | null = null;
    /**
     * An unseen wall just in front of his chest, turned with him, that the cape stays behind: without it a roll threw
     * the cape over his head, through it (his head is not in the collider), and it stayed caught in front of him.
     * `&capewall=0` leaves it out; `&capewall=0.12` is how far in front of his middle it stands, in metres.
     */
    let wall: import('three-drape').Collider | null = null;
    let ground: import('three-drape').Collider | null = null;
    /** Frames in a row with an edge stretched past 150 per cent: three and it has blown up, and is laid on him again. */
    let tornFrames = 0;
    let blowUps = 0;
    const WALL = ASKED.has('capewall') ? Number(ASKED.get('capewall')) : 0.12;
    /** Seconds it has been folded over while he stands: past a second it is laid on him again. */
    let foldedFor = 0;
    let checkIn = 0;
    let cloth: DrapeCloth | null = null;
    let body: THREE.SkinnedMesh | null = null;
    let chest: THREE.Bone | null = null;
    let neck: THREE.Bone | null = null;
    /** His collarbones: the character's left (+x in his frame) and right. */
    let shoulders: { left: THREE.Bone; right: THREE.Bone } | null = null;
    /**
     * Each pinned vertex of the collar: where it sits in the chest bone's frame and in its shoulder's, and how much the
     * shoulder has of it (none at the back of the neck, all of it on top of the shoulder).
     */
    let pins: Array<{ index: number; chest: THREE.Vector3; shoulder: THREE.Vector3; bone: THREE.Bone; share: number }> = [];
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
            // The cloth against itself (`&capeself=0` to leave it out): without it a fold can pass through itself and stay folded.
            selfContact: SELF,
            windDrag: asked('capedrag', 0.15),
            contactRadius: SUBSTEPS >= 150 ? 0.008 : 0.012,
            velocitySmoothing: SMOOTHING,
            damping: DAMPING,
          },
        });
        // The ground, moved each frame to the height of his feet (in the pool, its bed: a floor left at 0 had the cape
        // under it when he waded in, and the cape blew up).
        ground = drape.addPlane(new THREE.Vector3(0, 1, 0), 0);
        if (WALL > 0) wall = drape.addPlane(new THREE.Vector3(0, 0, -1), 0);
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
      const named = (re: RegExp) => b.skeleton.bones.find((bone) => re.test(bone.name));
      const [spine2, neckBone, left, right] = [named(/Spine2$/), named(/Neck$/), named(/LeftShoulder$/), named(/RightShoulder$/)];
      if (!spine2 || !neckBone || !left || !right) return false;
      body = b;
      chest = spine2;
      neck = neckBone;
      shoulders = { left, right };
      return true;
    };

    /** The name of the bone that moves each vertex of his body most. */
    const boneNames = (m: THREE.SkinnedMesh) => {
      const skin = m.geometry.attributes.skinIndex;
      const weight = m.geometry.attributes.skinWeight;
      return Array.from({ length: m.geometry.attributes.position.count }, (_, v) => {
        let best = 0;
        for (let k = 1; k < 4; k++) if (weight.getComponent(v, k) > weight.getComponent(v, best)) best = k;
        return m.skeleton.bones[skin.getComponent(v, best)]?.name ?? '';
      });
    };

    /**
     * His skin as it is posed now, to cast rays at: where the collar lies on his shoulders, how far behind him each row
     * of the cape hangs, where the cord crosses his collarbones. Hits on the parts `skip` names are passed through.
     */
    const posedSkin = (m: THREE.SkinnedMesh) => {
      const count = m.geometry.attributes.position.count;
      const positions = new Float32Array(3 * count);
      const v = new THREE.Vector3();
      m.updateMatrixWorld(true);
      for (let i = 0; i < count; i++) m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).toArray(positions, 3 * i);
      const posed = new THREE.BufferGeometry();
      posed.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      if (m.geometry.index) posed.setIndex(m.geometry.index);
      const tree = new MeshBVH(posed);
      const names = boneNames(m);
      const ray = new THREE.Ray();
      return (origin: THREE.Vector3, direction: THREE.Vector3, skip: RegExp) => {
        ray.set(origin, direction.clone().normalize());
        const hits = tree.raycast(ray, THREE.DoubleSide).sort((p, q) => p.distance - q.distance);
        for (const h of hits) {
          if (!h.face || skip.test(names[h.face.a])) continue;
          const normal = h.face.normal.clone();
          if (normal.dot(ray.direction) > 0) normal.negate();
          return { point: h.point.clone(), normal };
        }
        return null;
      };
    };

    const smooth = (e0: number, e1: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    /** Where the collar's ends are, in his frame, for the clasp. */
    let collarEnds: [THREE.Vector3, THREE.Vector3] | null = null;

    /**
     * The cape laid on him as he stands now, in his model's own frame (he faces +z, his left is +x), then put into the
     * world. Its collar goes round the base of his neck from the top of one shoulder to the other, on his skin; each
     * row below hangs just behind his back as it is, widening to the hem.
     */
    const shape = () => {
      const root = world.heroModel()!;
      root.updateMatrixWorld(true);
      const toWorld = root.matrixWorld.clone();
      const toRoot = toWorld.clone().invert();
      const turn = new THREE.Quaternion().setFromRotationMatrix(toWorld);
      const inWorld = (p: THREE.Vector3) => p.clone().applyMatrix4(toWorld);
      const inRoot = (p: THREE.Vector3) => p.clone().applyMatrix4(toRoot);
      const dirWorld = (d: THREE.Vector3) => d.clone().applyQuaternion(turn);
      const skin = posedSkin(body!);
      const throughArms = /(Head|HeadTop_End|ForeArm|Hand|Thumb|Index|Middle|Ring|Pinky)/;
      const base = inRoot(neck!.getWorldPosition(new THREE.Vector3()));
      // The collar: an oval round the base of his neck, from the top of his right shoulder, behind, to the top of his
      // left (0.15 m out to the sides, 0.085 m behind), laid on his skin by rays from above and outside.
      const reach = 1.45;
      const collar: THREE.Vector3[] = [];
      for (let i = 0; i <= ACROSS; i++) {
        const a = (i / ACROSS - 0.5) * 2 * reach;
        const out = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
        const target = base.clone().add(new THREE.Vector3(0.15 * Math.sin(a), -0.03, -0.085 * Math.cos(a)));
        const from = target.clone().addScaledVector(out, 0.3).add(new THREE.Vector3(0, 0.4, 0));
        const hit = skin(inWorld(from), dirWorld(target.clone().sub(from)), throughArms);
        collar.push(hit ? inRoot(hit.point.addScaledVector(hit.normal, 0.012)) : target.clone().add(new THREE.Vector3(0, 0.05, 0)));
      }
      collarEnds = [collar[ACROSS].clone(), collar[0].clone()];
      // The rows: each column from its collar point to its place on the hem, kept just behind his back.
      const position = geometry.attributes.position;
      const back = new THREE.Vector3(0, 0, 1);
      const columns: THREE.Vector3[][] = [];
      for (let i = 0; i <= ACROSS; i++) {
        const hem = (i / ACROSS - 0.5) * WIDTH_BOTTOM;
        const column = [collar[i]];
        for (let j = 1; j <= DOWN; j++) {
          const v = j / DOWN;
          const x = THREE.MathUtils.lerp(collar[i].x, hem, smooth(0, 0.55, v));
          const y = collar[i].y - LENGTH * v;
          const hit = skin(inWorld(new THREE.Vector3(x, y, base.z - 1)), dirWorld(back), throughArms);
          const behind = hit ? inRoot(hit.point).z - 0.025 : column[j - 1].z;
          // Never further forward than the row above (the cape falls; it does not tuck in under his seat).
          column.push(new THREE.Vector3(x, y, Math.min(behind, column[j - 1].z + 0.01 * (j > 2 ? 0 : 1))));
        }
        columns.push(column);
      }
      // A little smoothing across, so the hem and the rows are not jagged where his body is.
      for (let pass = 0; pass < 2; pass++) {
        for (let j = 1; j <= DOWN; j++) {
          const zs = columns.map((c) => c[j].z);
          for (let i = 1; i < ACROSS; i++) columns[i][j].z = Math.min(zs[i], (zs[i - 1] + zs[i] + zs[i + 1]) / 3);
        }
      }
      // PlaneGeometry's vertices go row by row from the top, left to right as seen from its +z side (his back): its
      // left is his right.
      for (let j = 0; j <= DOWN; j++) for (let i = 0; i <= ACROSS; i++) {
        const p = columns[i][j];
        position.setXYZ(j * (ACROSS + 1) + i, p.x, p.y, p.z);
      }
      position.needsUpdate = true;
      mesh.position.set(0, 0, 0);
      mesh.quaternion.identity();
      mesh.scale.set(1, 1, 1);
      mesh.updateMatrixWorld(true);
      geometry.applyMatrix4(toWorld);
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();

      // The clasp: a leather cord from each end of the collar, over the collarbones, to a brooch at his throat.
      if (clasp) clasp.removeFromParent();
      clasp = new THREE.Group();
      const front = (x: number, y: number) => {
        const hit = skin(inWorld(new THREE.Vector3(x, y, base.z + 1)), dirWorld(new THREE.Vector3(0, 0, -1)), throughArms);
        return hit ? inRoot(hit.point.addScaledVector(hit.normal, 0.01)) : new THREE.Vector3(x, y, base.z + 0.08);
      };
      const brooch = front(0, base.y - 0.06);
      const path = new THREE.CatmullRomCurve3([collarEnds[0], front(0.08, base.y - 0.03), brooch, front(-0.08, base.y - 0.03), collarEnds[1]]);
      const cord = new THREE.Mesh(new THREE.TubeGeometry(path, 40, 0.005, 6, false), createToonMaterial({ color: 0x4a3020, rimStrength: 0.05 }));
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.008, 20).rotateX(Math.PI / 2), createToonMaterial({ color: 0xd4a843, glint: 0.6, rimStrength: 0.3 }));
      pin.position.copy(brooch).add(new THREE.Vector3(0, 0, 0.004));
      const stone = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 8), createToonMaterial({ color: 0x2f6d6a, glint: 0.8 }));
      stone.position.copy(pin.position).add(new THREE.Vector3(0, 0, 0.005));
      clasp.add(cord, pin, stone);
      for (const part of clasp.children) part.castShadow = true;
      clasp.applyMatrix4(toWorld);
      world.scene.add(clasp);
      chest!.attach(clasp);
    };

    const clothMaterial = () => ({
      density: DENSITY,
      bendStiffness: BEND,
      stretchStiffness: STRETCH * 10 * (DENSITY / 0.2),
      areaStiffness: STRETCH * 20 * (DENSITY / 0.2),
      friction: FRICTION,
    });
    /** The collar's vertices, and the cape's shape as it was laid on him (the cloth's rest shape). */
    let pinned: number[] = [];
    let restShape: Float32Array | null = null;
    /** While sewn on (a roll): each vertex in his chest's frame as it was when the roll began. */
    let rigid: Float32Array | null = null;
    /** The cape as it was laid on him, in his chest's frame: the shape it is carried in through a roll. */
    let laid: Float32Array | null = null;
    /** Seconds since the roll began, to ease it into the laid shape. */
    let sewnFor = 0;
    /** How fast his chest is going (m/s), for letting the cape go at his speed. */
    const chestVelocity = new THREE.Vector3();
    const chestWas = new THREE.Vector3();
    let releaseMs = 0;
    const sewOn = () => {
      if (cloth && drape) drape.removeCloth(cloth);
      cloth = null;
      const position = geometry.attributes.position;
      const p = new THREE.Vector3();
      chest!.updateWorldMatrix(true, false);
      const toChest = chest!.matrixWorld.clone().invert();
      rigid = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i++) p.fromBufferAttribute(position, i).applyMatrix4(toChest).toArray(rigid, 3 * i);
      sewnFor = 0;
    };
    const followChest = (dt: number) => {
      const position = geometry.attributes.position;
      const p = new THREE.Vector3();
      const q = new THREE.Vector3();
      sewnFor += dt;
      // From the shape it had to the shape it was laid in, over 0.15 s: let go in that shape it neither springs back
      // nor turns inside out, as it did let go in the shape it had when the roll began.
      const ease = smooth(0, 0.15, sewnFor);
      chest!.updateWorldMatrix(true, false);
      for (let i = 0; i < position.count; i++) {
        p.fromArray(rigid!, 3 * i).lerp(q.fromArray(laid!, 3 * i), ease).applyMatrix4(chest!.matrixWorld);
        position.setXYZ(i, p.x, p.y, p.z);
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    };
    /** Back to the solver from where it is now, its rest shape still the one it was laid in. */
    const letGo = async () => {
      building = true;
      const from = performance.now();
      try {
        const position = geometry.attributes.position;
        const now = Float32Array.from(position.array as ArrayLike<number>);
        // addCloth reads the mesh's shape as its rest shape before it first waits: the laid shape is put in for that
        // moment and the shape it is in now put back at once, so nothing is drawn between.
        (position.array as Float32Array).set(restShape!);
        // Already going at his speed along the ground, so that it is not left behind as he comes out of the roll. (Not
        // up or down: coming out of a roll his chest rises fast, and given that the cape was thrown over his shoulders.)
        const velocities = new Float32Array(now.length);
        const along = new THREE.Vector3(world.hero.vx, 0, world.hero.vz);
        for (let i = 0; i < position.count; i++) along.toArray(velocities, 3 * i);
        const made = drape!.addCloth(mesh, { pin: pinned, material: clothMaterial(), start: { positions: now, velocities } });
        (position.array as Float32Array).set(now);
        position.needsUpdate = true;
        cloth = await made;
        rigid = null;
        drape!.placeColliders();
        owed = 0;
      } catch (e) {
        error = String((e as Error)?.message ?? e);
        console.warn('Cape: could not be let go', e);
      } finally {
        releaseMs = performance.now() - from;
        building = false;
      }
    };

    /** The cape made afresh where he is (first, and after he is put somewhere else, a faint or a door). */
    const build = async () => {
      building = true;
      try {
        await started;
        if (cloth && drape) drape.removeCloth(cloth);
        cloth = null;
        shape();
        // The collar (the grid's top row) is pinned: at the back of his neck to his chest, on his shoulders to the
        // collarbone on that side, and between the two a share of each.
        const position = geometry.attributes.position;
        pinned = Array.from({ length: ACROSS + 1 }, (_, i) => i);
        restShape = Float32Array.from(position.array as ArrayLike<number>);
        rigid = null;
        {
          chest!.updateWorldMatrix(true, false);
          const toChest = chest!.matrixWorld.clone().invert();
          const p = new THREE.Vector3();
          laid = new Float32Array(restShape.length);
          for (let i = 0; i < position.count; i++) p.fromArray(restShape, 3 * i).applyMatrix4(toChest).toArray(laid, 3 * i);
        }
        const root = world.heroModel()!;
        const toRoot = root.matrixWorld.clone().invert();
        chest!.updateWorldMatrix(true, false);
        shoulders!.left.updateWorldMatrix(true, false);
        shoulders!.right.updateWorldMatrix(true, false);
        pins = pinned.map((i) => {
          const at = new THREE.Vector3().fromBufferAttribute(position, i);
          const x = at.clone().applyMatrix4(toRoot).x;
          const bone = x > 0 ? shoulders!.left : shoulders!.right;
          return { index: i, chest: chest!.worldToLocal(at.clone()), shoulder: bone.worldToLocal(at.clone()), bone, share: smooth(0.04, 0.12, Math.abs(x)) };
        });
        chest!.getWorldPosition(lastPin);
        mesh.visible = true;
        // Every edge of the grid and its length as made: how far the cloth is stretched is measured against these.
        edges = [];
        {
          const index = geometry.index!;
          const seen = new Set<number>();
          const a = new THREE.Vector3();
          const b = new THREE.Vector3();
          for (let k = 0; k < index.count; k += 3) {
            for (const [p, q] of [[0, 1], [1, 2], [2, 0]]) {
              const [i, j] = [index.getX(k + p), index.getX(k + q)].sort((x, y) => x - y);
              if (seen.has(i * 100000 + j)) continue;
              seen.add(i * 100000 + j);
              edges.push([i, j, a.fromBufferAttribute(position, i).distanceTo(b.fromBufferAttribute(position, j))]);
            }
          }
        }
        stretchMost = stretchSum = stretchFrames = 0;
        if (!drape) {
          // No solver: the cape goes with his chest as it hangs.
          chest!.attach(mesh);
          return;
        }
        cloth = await drape.addCloth(mesh, { pin: pinned, material: clothMaterial() });
        if (!drape.meshColliders.length) {
          // His body without forearms and hands (thin and fast, they would fling it about); the upper arms are in, so
          // the sides of the cape rest on them.
          const names = boneNames(body!);
          const parts = ASKED.get('capearms') === '0' ? /(Hips|Spine|Spine1|Spine2|Neck|Shoulder|UpLeg|Leg)$/ : /(Hips|Spine|Spine1|Spine2|Neck|Shoulder|Arm|UpLeg|Leg)$/;
          const kept = Uint8Array.from(names, (n) => (parts.test(n) ? 1 : 0));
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
    /** The grid's edges as made ([a, b, length]), and how stretched they have been (per cent): most, and mean of frames. */
    let edges: Array<[number, number, number]> = [];
    let stretchMost = 0;
    let stretchSum = 0;
    let stretchFrames = 0;
    /** Where the most stretched edge was (row and column of the grid, 0 at the collar). */
    let stretchWhere = '';
    const ea = new THREE.Vector3();
    const eb = new THREE.Vector3();
    /** This frame: the share by which the most stretched edge is longer than made, and the mean over all edges. */
    const measureStretch = () => {
      const position = geometry.attributes.position;
      let most = 0;
      let sum = 0;
      for (const [i, j, rest] of edges) {
        const strain = ea.fromBufferAttribute(position, i).distanceTo(eb.fromBufferAttribute(position, j)) / rest - 1;
        if (strain > stretchMost && strain > most) stretchWhere = `rows ${Math.floor(i / (ACROSS + 1))}-${Math.floor(j / (ACROSS + 1))}, columns ${i % (ACROSS + 1)}-${j % (ACROSS + 1)}`;
        most = Math.max(most, strain);
        sum += Math.max(0, strain);
      }
      stretchMost = Math.max(stretchMost, most);
      stretchSum += edges.length ? sum / edges.length : 0;
      stretchFrames++;
      return most;
    };
    /**
     * How much of it is folded over: the share of its triangles (per cent) whose inside faces away from him. Hanging or
     * streaming out behind, its inside faces forward or down; folded up on itself, part of it faces back.
     */
    const ta = new THREE.Vector3();
    const tb = new THREE.Vector3();
    const tc = new THREE.Vector3();
    const facing = new THREE.Vector3();
    const folded = () => {
      if (!chest) return 0;
      const root = world.heroModel();
      if (!root) return 0;
      root.getWorldDirection(facing);
      const position = geometry.attributes.position;
      const index = geometry.index!;
      let flipped = 0;
      for (let k = 0; k < index.count; k += 3) {
        ta.fromBufferAttribute(position, index.getX(k));
        tb.fromBufferAttribute(position, index.getX(k + 1)).sub(ta);
        tc.fromBufferAttribute(position, index.getX(k + 2)).sub(ta);
        if (tb.cross(tc).normalize().dot(facing) < -0.3) flipped++;
      }
      return (300 * flipped) / index.count;
    };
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
    const wallFacing = new THREE.Vector3();
    const wallAt = new THREE.Vector3();
    /** Times it was laid on him again after it was caught folded. */
    let resets = 0;
    const onBone = new THREE.Vector3();
    const stats = () => ({
      damping: DAMPING,
      smoothing: SMOOTHING,
      density: DENSITY,
      ...swing(),
      stretch: STRETCH,
      foldedPct: folded(),
      /** How long it took to hand it back to the solver after a roll (ms): a hitch on screen if long. */
      releaseMs,
      resets,
      blowUps,
      /** Per cent: the most any edge was longer than made, and the mean stretch of an edge over the frames. */
      stretchMostPct: 100 * stretchMost,
      stretchWhere,
      stretchMeanPct: stretchFrames ? (100 * stretchSum) / stretchFrames : 0,
      backend,
      triangles: 2 * ACROSS * DOWN,
      substepsPerSecond: SUBSTEPS,
      iterations: ITERATIONS,
      submitMs: submit.length ? submit.reduce((a, b) => a + b, 0) / submit.length : 0,
      stepMs: drape?.lastStepMs ?? 0,
      clothSpeed: real ? simulated / real : 0,
      error,
    });

    // Every 10 s, its numbers to the server it came from (scratch/browser-errors.log, kind 'cape'), so that how it does
    // on a phone can be read on the Mac (docs/error-reports.md). Only while the cloth is running.
    const reporting = setInterval(() => {
      if (!cloth || document.visibilityState !== 'visible') return;
      const { backend: b, clothSpeed, stepMs, submitMs, foldedPct, resets: r, blowUps: torn, stretchMeanPct, triangles } = stats();
      void fetch('/__report', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ at: new Date().toISOString(), kind: 'cape', page: location.pathname + location.search, backend: b, triangles, self: SELF, clothSpeed: +clothSpeed.toFixed(3), stepMs: +stepMs.toFixed(1), submitMs: +submitMs.toFixed(2), foldedPct: +foldedPct.toFixed(1), resets: r, blowUps: torn, stretchMeanPct: +stretchMeanPct.toFixed(2), heroY: +world.hero.y.toFixed(2) }),
      }).catch(() => undefined);
    }, 10_000);
    void reporting;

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
        if (building || !drape) return;
        {
          const now = chest.getWorldPosition(new THREE.Vector3());
          if (dt > 0) chestVelocity.subVectors(now, chestWas).divideScalar(dt);
          chestWas.copy(now);
        }
        if (RIGID.has(world.heroState()) || RIGID.has(world.heroMove() ?? '')) {
          if (!rigid && cloth) sewOn();
          if (rigid) followChest(hitstop ? 0 : Math.min(dt, 0.1));
          chest.getWorldPosition(lastPin);
          return;
        }
        if (rigid) {
          void letGo();
          return;
        }
        if (!cloth) return;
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
        if (ground && 'offset' in ground) ground.offset = world.hero.y;
        // The wall: its normal points back from him, standing WALL in front of his chest (his chest, not his feet:
        // in a roll his chest goes forward past where his feet are, and a wall by his feet shoved the collar).
        const root = world.heroModel();
        if (wall && root && 'normal' in wall) {
          root.getWorldDirection(wallFacing);
          wallFacing.y = 0;
          wallFacing.normalize();
          chest.getWorldPosition(wallAt).addScaledVector(wallFacing, WALL);
          wall.normal.copy(wallFacing).negate();
          wall.offset = wall.normal.dot(wallAt);
        }
        // Caught folded over while he stands about (a fifth of it facing back for a second): laid on him again.
        if ((checkIn -= step) <= 0) {
          checkIn = 0.2;
          const still = Math.hypot(world.hero.vx, world.hero.vz) < 0.5;
          foldedFor = still && folded() > 20 ? foldedFor + 0.2 : 0;
          if (foldedFor > 1) {
            foldedFor = 0;
            resets++;
            void build();
            return;
          }
        }
        for (const p of pins) {
          p.bone.updateWorldMatrix(true, false);
          pinAt.copy(p.chest).applyMatrix4(chest.matrixWorld).lerp(onBone.copy(p.shoulder).applyMatrix4(p.bone.matrixWorld), p.share);
          cloth.setPinPosition(p.index, pinAt);
        }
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
          // (A step under way when the cloth is taken off for a roll or laid again is cut short: AbortError, expected.)
          promise.catch((e) => {
            if ((e as Error)?.name !== 'AbortError') error = String(e);
          });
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
        // Blown up (an edge at two and a half times its length, or no number at all): laid on him again at once.
        const most = measureStretch();
        tornFrames = !(most < 1.5) ? tornFrames + 1 : 0;
        if (tornFrames >= 3) {
          tornFrames = 0;
          blowUps++;
          console.warn('Cape: it blew up; laid on him again');
          void build();
          return;
        }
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
          stretchMost = stretchSum = stretchFrames = 0;
          samples = [];
          travel = travelTime = 0;
        },
      },
    };
  },
};

/**
 * Wool, drawn: a ground colour with a fine weave, an embroidered band along the hem and sides (`band`, or none), and
 * a dark ink line at the very edge, as the game's things have round them.
 */
function woolTexture(ground: string, band: string | null): THREE.CanvasTexture {
  const [w, h] = [256, 512];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  g.fillStyle = ground;
  g.fillRect(0, 0, w, h);
  let luck = 11;
  const chance = () => (luck = (Math.imul(luck, 1664525) + 1013904223) >>> 0) / 4294967296;
  // The weave: short threads across and down, a shade lighter or darker.
  for (let i = 0; i < 7000; i++) {
    const light = chance() < 0.5;
    g.strokeStyle = light ? `rgba(255,240,220,${0.04 + chance() * 0.05})` : `rgba(20,8,10,${0.05 + chance() * 0.07})`;
    g.lineWidth = 1;
    const [x, y] = [chance() * w, chance() * h];
    g.beginPath();
    if (chance() < 0.5) {
      g.moveTo(x, y);
      g.lineTo(x + 3 + chance() * 4, y);
    } else {
      g.moveTo(x, y);
      g.lineTo(x, y + 3 + chance() * 4);
    }
    g.stroke();
  }
  // A few long, soft streaks down it, as heavy wool has.
  for (let i = 0; i < 18; i++) {
    g.fillStyle = `rgba(0,0,0,${0.03 + chance() * 0.04})`;
    g.fillRect(chance() * w, 0, 2 + chance() * 6, h);
  }
  if (band) {
    // The band: a line of gold, a row of small diamonds, a line of gold; along the hem and up both sides.
    const edge = 10;
    const draw = (x0: number, y0: number, x1: number, y1: number, across: boolean) => {
      g.fillStyle = band;
      if (across) {
        g.fillRect(x0, y0, x1 - x0, 2);
        g.fillRect(x0, y1 - 2, x1 - x0, 2);
        for (let x = x0 + 6; x < x1 - 4; x += 10) {
          g.beginPath();
          g.moveTo(x, (y0 + y1) / 2 - 3);
          g.lineTo(x + 3, (y0 + y1) / 2);
          g.lineTo(x, (y0 + y1) / 2 + 3);
          g.lineTo(x - 3, (y0 + y1) / 2);
          g.fill();
        }
      } else {
        g.fillRect(x0, y0, 2, y1 - y0);
        g.fillRect(x1 - 2, y0, 2, y1 - y0);
        for (let y = y0 + 6; y < y1 - 4; y += 10) {
          g.beginPath();
          g.moveTo((x0 + x1) / 2 - 3, y);
          g.lineTo((x0 + x1) / 2, y + 3);
          g.lineTo((x0 + x1) / 2 + 3, y);
          g.lineTo((x0 + x1) / 2, y - 3);
          g.fill();
        }
      }
    };
    draw(edge, h - edge - 14, w - edge, h - edge, true);
    draw(edge, edge + 20, edge + 14, h - edge - 14, false);
    draw(w - edge - 14, edge + 20, w - edge, h - edge - 14, false);
  }
  // The ink line round it.
  g.strokeStyle = '#141013';
  g.lineWidth = 4;
  g.strokeRect(2, 2, w - 4, h - 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
