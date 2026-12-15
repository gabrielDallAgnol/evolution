/**
 * Is a limb inside the body? Asked of the real skin, as it is posed now.
 *
 * The pose lab's own rule (poseRig.ts, "inside") tests a few balls on each limb against oval tubes: quick enough to
 * run on every mouse move, and only as good as those shapes. This asks the skin itself, the way the animation check
 * does (BodyProbe in verify.ts): a spread of skin points on each forearm and hand, each shin and foot, and for each
 * one whether the rest of the body's surface wraps round it. It is too slow for a drag and is what the lab's random
 * test (`__POSE__.fuzz`) judges the rule by.
 */
import * as THREE from 'three';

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

export class SkinInside {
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

  /** The deepest point of each limb inside the rest of the body, for limbs that are in at all. */
  measure(): SkinHit[] {
    const { mesh, posed, v, corner } = this;
    mesh.updateMatrixWorld(true);
    mesh.skeleton.update();
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      mesh.applyBoneTransform(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      posed[i * 3] = v.x;
      posed[i * 3 + 1] = v.y;
      posed[i * 3 + 2] = v.z;
    }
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
        // How many times the rest of the body's surface wraps round the point: about 1 inside, about 0 outside.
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
        if (Math.abs(total / (2 * Math.PI)) < 0.5) continue;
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
    return hits;
  }
}
