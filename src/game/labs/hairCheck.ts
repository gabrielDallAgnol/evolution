import * as THREE from 'three';
import type { HeroHairMesh } from '../hero/heroHairMesh';

/**
 * Does the modelled hair go into the hero's head or body? The hair as drawn (HeroHairMesh.pointNow, the shader on the CPU)
 * against his skinned skin. A hair point is under the skin when the nearest skin point, along that point's normal, has
 * it more than 5 mm behind. Only the skin near the head is looked at (within 55 cm at bind), less the forearms and hands,
 * which may touch the hair. For scripts/runs/hair-collide.js; from the console as __HAIRCHECK__().
 */
export class HairCheck {
  private readonly near: number[] = [];
  private readonly part: string[] = [];
  private readonly sp: THREE.Vector3[] = [];
  private readonly sn: THREE.Vector3[] = [];
  private marks: THREE.Points | null = null;

  constructor(
    readonly hair: HeroHairMesh,
    readonly body: THREE.SkinnedMesh
  ) {
    const geo = body.geometry;
    const pos = geo.getAttribute('position'), si = geo.getAttribute('skinIndex'), sw = geo.getAttribute('skinWeight');
    const bones = body.skeleton.bones;
    const hi = bones.findIndex((b) => /Head$/.test(b.name));
    const hb = new THREE.Vector3().setFromMatrixPosition(body.skeleton.boneInverses[hi].clone().invert());
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      let best = 0, bw = 0;
      for (let c = 0; c < 4; c++) if (sw.getComponent(i, c) > bw) { bw = sw.getComponent(i, c); best = si.getComponent(i, c); }
      const name = bones[best].name.replace(/^mixamorig:?/, '');
      if (/ForeArm|Hand/.test(name)) continue;
      if (v.fromBufferAttribute(pos, i).distanceTo(hb) > 0.55) continue;
      this.near.push(i);
      this.part.push(/Head/.test(name) ? 'head' : /Neck/.test(name) ? 'neck' : /Shoulder/.test(name) ? 'shoulders' : /Arm/.test(name) ? 'upper arms' : 'chest and back');
      this.sp.push(new THREE.Vector3());
      this.sn.push(new THREE.Vector3());
    }
  }

  /** The hair points under the skin now: how many, the deepest in mm, how many by part, and where (world). */
  measure(every = 3): { in: number; deepMm: number; where: Record<string, number>; points: Array<{ at: THREE.Vector3; mm: number; part: string }> } {
    const { body, hair } = this;
    const geo = body.geometry, pos = geo.getAttribute('position'), nor = geo.getAttribute('normal');
    body.updateMatrixWorld(true);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let j = 0; j < this.near.length; j++) {
      const i = this.near[j];
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(nor, i).multiplyScalar(0.01).add(a);
      body.applyBoneTransform(i, a);
      body.applyBoneTransform(i, b);
      this.sp[j].copy(a).applyMatrix4(body.matrixWorld);
      this.sn[j].copy(b).applyMatrix4(body.matrixWorld).sub(this.sp[j]).normalize();
    }
    const cell = 0.03, grid = new Map<string, number[]>();
    const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
    this.sp.forEach((p, j) => {
      const k = key(Math.floor(p.x / cell), Math.floor(p.y / cell), Math.floor(p.z / cell));
      const list = grid.get(k);
      if (list) list.push(j);
      else grid.set(k, [j]);
    });
    hair.mesh.updateWorldMatrix(true, false);
    const res = { in: 0, deepMm: 0, where: {} as Record<string, number>, points: [] as Array<{ at: THREE.Vector3; mm: number; part: string }> };
    const n = hair.mesh.geometry.getAttribute('position').count;
    const h = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i < n; i += every) {
      hair.pointNow(i, h);
      hair.mesh.localToWorld(h);
      const cx = Math.floor(h.x / cell), cy = Math.floor(h.y / cell), cz = Math.floor(h.z / cell);
      let bj = -1, bd = 1e9;
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++)
            for (const j of grid.get(key(cx + dx, cy + dy, cz + dz)) ?? []) {
              const dd = this.sp[j].distanceToSquared(h);
              if (dd < bd) { bd = dd; bj = j; }
            }
      if (bj < 0) continue;
      const sd = d.subVectors(h, this.sp[bj]).dot(this.sn[bj]);
      if (sd < -0.005) {
        res.in++;
        res.deepMm = Math.max(res.deepMm, -sd * 1000);
        res.where[this.part[bj]] = (res.where[this.part[bj]] ?? 0) + 1;
        res.points.push({ at: h.clone(), mm: -sd * 1000, part: this.part[bj] });
      }
    }
    res.deepMm = +res.deepMm.toFixed(1);
    return res;
  }

  /** Show the points under the skin as red dots (drawn over everything), or take them away with null. */
  mark(points: Array<{ at: THREE.Vector3 }> | null): void {
    if (this.marks) {
      this.marks.removeFromParent();
      this.marks.geometry.dispose();
      this.marks = null;
    }
    if (!points?.length) return;
    const g = new THREE.BufferGeometry().setFromPoints(points.map((p) => p.at));
    this.marks = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff2020, size: 6, sizeAttenuation: false, depthTest: false }));
    this.marks.renderOrder = 999;
    let scene: THREE.Object3D = this.body;
    while (scene.parent) scene = scene.parent;
    scene.add(this.marks);
  }
}

/** The check for the hair the hero wears now, or null. */
export function hairCheckFor(hair: HeroHairMesh | null, root: THREE.Object3D): HairCheck | null {
  if (!hair) return null;
  const bone = hair.shapes.find(Boolean)?.bone;
  let body: THREE.SkinnedMesh | null = null;
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!body && m.isSkinnedMesh && (!bone || m.skeleton.bones.includes(bone))) body = m;
  });
  return body ? new HairCheck(hair, body) : null;
}
