/**
 * How far a skinned body's surface is crushed or stretched in the pose it is in now.
 *
 * Each triangle of the posed skin is set beside the same triangle in the bind pose. A triangle counts as
 * crushed when its area falls under CRUSHED of what it was, and as stretched when its area grows past
 * STRETCHED or one of its edges changes length by more than half again. This is what reads as clay: a hip or
 * a belly folding into itself while every joint is still inside its range, so nothing else measures it.
 *
 * The skin is posed on the CPU the way the GPU poses it (three.js's linear blend), so the count is what is drawn.
 */
import * as THREE from 'three';

export const CRUSHED = 0.5;
export const STRETCHED = 1.6;
const EDGE = Math.log(1.5);

export interface StrainSample {
  crushed: number;
  stretched: number;
  /** Crushed or stretched triangles, by the bone that moves the most of each one. */
  byBone: Record<string, number>;
}

export class SkinStrain {
  readonly triangles: number;
  private readonly corner: Uint32Array;
  private readonly bind: Float32Array;
  private readonly posed: Float32Array;
  private readonly bindArea: Float32Array;
  private readonly bindEdge: Float32Array;
  private readonly owner: string[];
  private readonly v = new THREE.Vector3();

  constructor(readonly mesh: THREE.SkinnedMesh) {
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const n = pos.count;
    this.triangles = geo.index ? geo.index.count / 3 : n / 3;
    this.corner = new Uint32Array(this.triangles * 3);
    for (let i = 0; i < this.corner.length; i++) this.corner[i] = geo.index ? geo.index.getX(i) : i;
    this.bind = new Float32Array(n * 3);
    this.posed = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.bind[i * 3] = pos.getX(i);
      this.bind[i * 3 + 1] = pos.getY(i);
      this.bind[i * 3 + 2] = pos.getZ(i);
    }
    this.bindArea = new Float32Array(this.triangles);
    this.bindEdge = new Float32Array(this.triangles * 3);
    for (let t = 0; t < this.triangles; t++) {
      this.bindArea[t] = area(this.bind, this.corner, t);
      for (let k = 0; k < 3; k++) this.bindEdge[t * 3 + k] = edge(this.bind, this.corner, t, k);
    }
    // The bone with most say over the triangle's first corner.
    const si = geo.attributes.skinIndex;
    const sw = geo.attributes.skinWeight;
    const names = mesh.skeleton.bones.map((b) => b.name.replace(/^mixamorig:?/, ''));
    this.owner = [];
    for (let t = 0; t < this.triangles; t++) {
      const v = this.corner[t * 3];
      let best = 0;
      let most = -1;
      for (let k = 0; k < 4; k++) {
        const w = sw.getComponent(v, k);
        if (w > most) [most, best] = [w, si.getComponent(v, k)];
      }
      this.owner.push(names[best] ?? '?');
    }
  }

  /** The body's largest skinned mesh under `root`, the one worth measuring. */
  static bodyOf(root: THREE.Object3D): THREE.SkinnedMesh | null {
    let best: THREE.SkinnedMesh | null = null;
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh && !m.name.endsWith('_outline') && (!best || m.geometry.attributes.position.count > best.geometry.attributes.position.count)) best = m;
    });
    return best;
  }

  sample(): StrainSample {
    const { mesh, posed, v } = this;
    mesh.updateMatrixWorld(true);
    mesh.skeleton.update();
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      mesh.applyBoneTransform(i, v);
      posed[i * 3] = v.x;
      posed[i * 3 + 1] = v.y;
      posed[i * 3 + 2] = v.z;
    }
    const out: StrainSample = { crushed: 0, stretched: 0, byBone: {} };
    for (let t = 0; t < this.triangles; t++) {
      const a0 = this.bindArea[t];
      if (a0 < 1e-10) continue;
      const r = area(posed, this.corner, t) / a0;
      let worst = 0;
      for (let k = 0; k < 3; k++) {
        const l0 = this.bindEdge[t * 3 + k];
        if (l0 > 1e-7) worst = Math.max(worst, Math.abs(Math.log(edge(posed, this.corner, t, k) / l0)));
      }
      if (r < CRUSHED) out.crushed++;
      else if (r > STRETCHED || worst > EDGE) out.stretched++;
      else continue;
      const b = this.owner[t];
      out.byBone[b] = (out.byBone[b] ?? 0) + 1;
    }
    return out;
  }
}

function area(p: Float32Array, c: Uint32Array, t: number): number {
  const a = c[t * 3] * 3, b = c[t * 3 + 1] * 3, d = c[t * 3 + 2] * 3;
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
  const vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
  return Math.sqrt(x * x + y * y + z * z) / 2;
}

function edge(p: Float32Array, c: Uint32Array, t: number, k: number): number {
  const a = c[t * 3 + k] * 3, b = c[t * 3 + ((k + 1) % 3)] * 3;
  return Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]);
}
