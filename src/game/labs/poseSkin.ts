/**
 * Is a limb inside the body? Asked of the real skin, as it is posed now.
 *
 * The pose lab's own rule (poseRig.ts, "inside") tests a few balls on each limb against oval tubes: quick enough to
 * run on every mouse move, and only as good as those shapes. This asks the skin itself, the way the animation check
 * does (BodyProbe in verify.ts): a spread of skin points on each forearm and hand, each shin and foot, and for each
 * one whether the rest of the body's surface wraps round it. It is too slow for a drag and is what the lab's random
 * test (`__POSE__.fuzz`) judges the rule by.
 *
 * How many times the surface wraps round a point is a sum over every triangle of the body. Since 20 December 2026 a
 * tree of boxes over the posed skin (three-mesh-bvh, fitted again to each pose) answers it first, quickly: rays are
 * sent from the point every way, and each time one leaves the surface counts one and each time it enters takes one
 * away, which averages to the same number. Only a point that comes out near the line between inside and outside is
 * given the whole sum. `exact = true` asks the whole sum of every point, as before, to set the two side by side
 * (`scripts/runs/fuzz-time.js`). See docs/tooling-and-look-plan.md, prompt 6.
 */
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export const SKIN_LIMBS = ['left forearm and hand', 'right forearm and hand', 'left shin and foot', 'right shin and foot'] as const;

export interface SkinHit {
  limb: string;
  /** How deep the deepest tested point is, in centimetres, and the bone whose skin it is nearest. */
  cm: number;
  into: string;
  /** The bone of the limb that point belongs to. */
  part: string;
}

/** Which limb a bone belongs to (1 to 4, as SKIN_LIMBS), and whether it is the far part that is tested. */
function limbOf(name: string): [number, boolean] {
  const side = /^Left/.test(name) ? 0 : /^Right/.test(name) ? 1 : -1;
  if (side < 0) return [0, false];
  if (/(Arm|Hand)/.test(name) && !/Shoulder/.test(name)) return [1 + side, !/(Left|Right)Arm$/.test(name)];
  if (/(Leg|Foot|Toe)/.test(name)) return [3 + side, !/UpLeg$/.test(name)];
  return [0, false];
}

/** The ways the rays go: spread evenly over the sphere, and the same every time. A few first; more when those do not settle it. */
const spread = (n: number, turn: number): THREE.Vector3[] =>
  Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * Math.PI * (3 - Math.sqrt(5)) + turn;
    return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  });
const FEW = spread(12, 0.37);
const WAYS = spread(48, 1.91);
/** By the rays, a count under the first is outside and over the second inside; between them the whole sum decides. */
const SURELY_OUT = 0.2;
const SURELY_IN = 0.8;

export class SkinInside {
  /** Ask the whole sum of every point, with no rays first: the way it was, to compare. */
  exact = false;
  /** Of the last measure: points asked, and how many of them needed the whole sum. */
  asked = 0;
  summed = 0;
  /** Of the last measure, in ms: posing the skin, fitting the tree, and the questions. */
  spent = { pose: 0, tree: 0, ask: 0 };
  private tree: MeshBVH | null = null;
  private readonly ray = new THREE.Ray();
  private readonly corner: Uint32Array;
  private readonly posed: Float32Array;
  private readonly vertexLimb: Uint8Array;
  private readonly triangleLimb: Uint8Array;
  private readonly owner: string[] = [];
  private readonly samples: number[][] = [[], [], [], [], []];
  private readonly v = new THREE.Vector3();

  constructor(private readonly mesh: THREE.SkinnedMesh, perLimb = 48) {
    const geo = mesh.geometry;
    const n = geo.attributes.position.count;
    const triangles = geo.index ? geo.index.count / 3 : n / 3;
    this.corner = new Uint32Array(triangles * 3);
    for (let i = 0; i < this.corner.length; i++) this.corner[i] = geo.index ? geo.index.getX(i) : i;
    this.posed = new Float32Array(n * 3);
    this.vertexLimb = new Uint8Array(n);
    const si = geo.attributes.skinIndex;
    const sw = geo.attributes.skinWeight;
    const names = mesh.skeleton.bones.map((b) => b.name.replace(/^mixamorig:?/, ''));
    const far: number[][] = [[], [], [], [], []];
    for (let i = 0; i < n; i++) {
      let best = 0;
      let most = -1;
      for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > most) [most, best] = [sw.getComponent(i, k), si.getComponent(i, k)];
      const name = names[best] ?? '';
      this.owner.push(name);
      const [limb, tested] = limbOf(name);
      this.vertexLimb[i] = limb;
      if (limb && tested) far[limb].push(i);
    }
    for (let limb = 1; limb <= 4; limb++) {
      const stride = Math.max(1, Math.floor(far[limb].length / perLimb));
      for (let i = 0; i < far[limb].length; i += stride) this.samples[limb].push(far[limb][i]);
    }
    this.triangleLimb = new Uint8Array(triangles);
    for (let t = 0; t < triangles; t++) {
      const [a, b, c] = [0, 1, 2].map((k) => this.vertexLimb[this.corner[t * 3 + k]]);
      this.triangleLimb[t] = a === b || a === c ? a : b === c ? b : a;
    }
  }

  /** How many times the rest of the body's surface wraps round the point: about 1 inside, about 0 outside. The whole sum. */
  private wraps(px: number, py: number, pz: number, limb: number): number {
    const { posed, corner } = this;
    this.summed++;
    let total = 0;
    for (let t = 0, n = this.triangleLimb.length; t < n; t++) {
      if (this.triangleLimb[t] === limb) continue;
      const ia = corner[t * 3] * 3, ib = corner[t * 3 + 1] * 3, ic = corner[t * 3 + 2] * 3;
      const ax = posed[ia] - px, ay = posed[ia + 1] - py, az = posed[ia + 2] - pz;
      const bx = posed[ib] - px, by = posed[ib + 1] - py, bz = posed[ib + 2] - pz;
      const cx = posed[ic] - px, cy = posed[ic + 1] - py, cz = posed[ic + 2] - pz;
      const la = Math.sqrt(ax * ax + ay * ay + az * az), lb = Math.sqrt(bx * bx + by * by + bz * bz), lc = Math.sqrt(cx * cx + cy * cy + cz * cz);
      const triple = ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
      total += Math.atan2(triple, la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb);
    }
    return Math.abs(total / (2 * Math.PI));
  }

  /** The same number, nearly, from rays sent every way through the tree of boxes: leaving the surface counts one, entering takes one away. */
  private byRays(ways: THREE.Vector3[], px: number, py: number, pz: number, limb: number): number {
    const { ray, triangleLimb } = this;
    ray.origin.set(px, py, pz);
    let sum = 0;
    for (const way of ways) {
      ray.direction.copy(way);
      for (const hit of this.tree!.raycast(ray, THREE.DoubleSide)) {
        if (triangleLimb[hit.faceIndex!] === limb) continue;
        sum += hit.face!.normal.dot(way) > 0 ? 1 : -1;
      }
    }
    return Math.abs(sum) / ways.length;
  }

  /** The deepest point of each limb inside the rest of the body, for limbs that are in at all. */
  measure(): SkinHit[] {
    const { mesh, posed, v, corner } = this;
    mesh.updateMatrixWorld(true);
    mesh.skeleton.update();
    const t0 = performance.now();
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      mesh.applyBoneTransform(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      posed[i * 3] = v.x;
      posed[i * 3 + 1] = v.y;
      posed[i * 3 + 2] = v.z;
    }
    const t1 = performance.now();
    this.asked = this.summed = 0;
    if (!this.exact) {
      if (this.tree) this.tree.refit();
      else {
        // (The tree is made over the skin as posed now, and only fitted again after: its boxes stay right, a little looser.)
        const skin = new THREE.BufferGeometry();
        skin.setAttribute('position', new THREE.BufferAttribute(posed, 3));
        skin.setIndex(new THREE.BufferAttribute(corner.slice(), 1));
        this.tree = new MeshBVH(skin, { indirect: true });
      }
    }
    const t2 = performance.now();
    const hits: SkinHit[] = [];
    for (let limb = 1; limb <= 4; limb++) {
      // A box round everything that is not this limb: a point outside it is outside the body.
      const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = 0; i < pos.count; i++) {
        if (this.vertexLimb[i] === limb) continue;
        for (let k = 0; k < 3; k++) {
          box[k] = Math.min(box[k], posed[i * 3 + k]);
          box[k + 3] = Math.max(box[k + 3], posed[i * 3 + k]);
        }
      }
      let worst: SkinHit | null = null;
      for (const s of this.samples[limb]) {
        const [px, py, pz] = [posed[s * 3], posed[s * 3 + 1], posed[s * 3 + 2]];
        if (px < box[0] || py < box[1] || pz < box[2] || px > box[3] || py > box[4] || pz > box[5]) continue;
        this.asked++;
        if (!this.exact) {
          // (Most points are plainly outside, and a dozen rays say so: all but one of them must come out even.)
          if (this.byRays(FEW, px, py, pz, limb) <= 1 / FEW.length) continue;
          const about = this.byRays(WAYS, px, py, pz, limb);
          if (about < SURELY_OUT) continue;
          if (about <= SURELY_IN && this.wraps(px, py, pz, limb) < 0.5) continue;
        } else if (this.wraps(px, py, pz, limb) < 0.5) continue;
        // Inside: its depth is how far the nearest skin of the rest of the body is.
        let best = Infinity;
        let near = 0;
        for (let i = 0; i < pos.count; i++) {
          if (this.vertexLimb[i] === limb) continue;
          const d = (posed[i * 3] - px) ** 2 + (posed[i * 3 + 1] - py) ** 2 + (posed[i * 3 + 2] - pz) ** 2;
          if (d < best) [best, near] = [d, i];
        }
        const cm = Math.sqrt(best) * 100;
        if (!worst || cm > worst.cm) worst = { limb: SKIN_LIMBS[limb - 1], cm, into: this.owner[near], part: this.owner[s] };
      }
      if (worst) hits.push(worst);
    }
    this.spent = { pose: t1 - t0, tree: t2 - t1, ask: performance.now() - t2 };
    return hits;
  }
}
