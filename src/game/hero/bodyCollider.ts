import * as THREE from 'three';

/**
 * The hero's body as solid shapes that move with the bones, measured from the hero's own mesh.
 * It answers one question quickly enough to ask many times a frame: is this point inside the
 * body, how deep, and which way is out?
 *
 * Each bone that carries a good share of the mesh gets one shape: a tube along the bone whose
 * cross-section is an oval, with the oval's centre and size read from the mesh at several
 * stations along the bone. So a thigh tapers, the head is as big as the hair makes it, and a
 * skirt flares where the mesh does. Nothing is typed in by hand; a different hero on the same
 * skeleton gets its own shapes.
 */

/** Parts of the body that a test can leave out (a hand is not "inside" its own arm). */
export const PART = { torso: 1, head: 2, leftArm: 4, rightArm: 8, leftLeg: 16, rightLeg: 32, leftHand: 64, rightHand: 128, leftFore: 256, rightFore: 512, leftCollar: 1024, rightCollar: 2048 } as const;
/** Everything from the shoulder down, per side; from the elbow down, per side; and both hands. */
export const ARM = {
  left: PART.leftArm | PART.leftFore | PART.leftHand,
  right: PART.rightArm | PART.rightFore | PART.rightHand,
  /** The arm and the shoulder it hangs from: what the upper arm and forearm are never "inside". */
  leftWhole: PART.leftArm | PART.leftFore | PART.leftHand | PART.leftCollar,
  rightWhole: PART.rightArm | PART.rightFore | PART.rightHand | PART.rightCollar,
  hands: PART.leftHand | PART.rightHand,
} as const;

/** Stations along each bone where the cross-section is measured. */
const STATIONS = 5;
/** Share of a station's vertices the oval must contain; the rest are loose strands and spikes. */
const COVER = 0.94;

interface Segment {
  bone: THREE.Bone;
  name: string;
  part: number;
  /** The shape's own frame in the bone's space: X and Z across, Y along. */
  local: THREE.Matrix4;
  world: THREE.Matrix4;
  inverse: THREE.Matrix4;
  /** Along the bone: where the first and last stations are. */
  t0: number;
  t1: number;
  /** Per station: centre across (x, z) and half-sizes (x, z). */
  cx: Float32Array;
  cz: Float32Array;
  rx: Float32Array;
  rz: Float32Array;
}

/** Which shape a bone's vertices belong to: fingers go with the hand, toes with the foot. */
function ownerOf(name: string): string | null {
  const side = /Left/.test(name) ? 'Left' : /Right/.test(name) ? 'Right' : '';
  if (/Hand/.test(name)) return `${side}Hand`;
  if (/(Foot|Toe)/.test(name)) return `${side}Foot`;
  // The shoulders stand out past the chest, so they get shapes of their own.
  if (/Shoulder/.test(name)) return `${side}Shoulder`;
  if (/HeadTop/.test(name)) return 'Head';
  if (/^(Hips|Spine|Spine1|Spine2|Neck|Head)$/.test(name)) return name;
  if (/(UpLeg|Leg|ForeArm|Arm)$/.test(name)) return name;
  return null;
}

function partOf(name: string): number {
  if (/^(Neck|Head)$/.test(name)) return PART.head;
  if (/^LeftHand/.test(name)) return PART.leftHand;
  if (/^RightHand/.test(name)) return PART.rightHand;
  if (/Shoulder/.test(name)) return /Left/.test(name) ? PART.leftCollar : PART.rightCollar;
  if (/^LeftForeArm/.test(name)) return PART.leftFore;
  if (/^RightForeArm/.test(name)) return PART.rightFore;
  if (/^Left.*Arm/.test(name)) return PART.leftArm;
  if (/^Right.*Arm/.test(name)) return PART.rightArm;
  if (/^Left/.test(name)) return PART.leftLeg;
  if (/^Right/.test(name)) return PART.rightLeg;
  return PART.torso;
}

const _p = new THREE.Vector3();
const _g = new THREE.Vector3();

export interface Contact {
  /** How deep inside the body, in metres (0 or less: outside). */
  depth: number;
  /** Which way is out, in the world. */
  normal: THREE.Vector3;
  /** The bone whose shape it is in. */
  bone: string;
}

export class BodyCollider {
  private segments: Segment[] = [];

  /**
   * Measure the body. Call with the hero standing at the origin in its bind pose, with world
   * matrices up to date. `bones` maps plain bone names (no `mixamorig` prefix) to bones.
   */
  constructor(root: THREE.Object3D, bones: Map<string, THREE.Bone>) {
    const meshes: THREE.SkinnedMesh[] = [];
    root.traverse((obj) => {
      const m = obj as THREE.SkinnedMesh;
      if (m.isSkinnedMesh && !m.name.endsWith('_outline')) meshes.push(m);
    });
    const plain = (bone: THREE.Bone) => bone.name.replace(/^mixamorig:?/, '');

    // Every vertex goes to the shape of the bone that pulls it hardest.
    const points = new Map<string, number[]>();
    const v = new THREE.Vector3();
    for (const mesh of meshes) {
      const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
      if (!skinIndex || !skinWeight) continue;
      for (let i = 0; i < position.count; i++) {
        let best = 0;
        let bestWeight = -1;
        for (let k = 0; k < 4; k++) {
          const w = skinWeight.getComponent(i, k);
          if (w > bestWeight) {
            bestWeight = w;
            best = skinIndex.getComponent(i, k);
          }
        }
        const bone = mesh.skeleton.bones[best];
        const owner = bone ? ownerOf(plain(bone)) : null;
        if (!owner) continue;
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
        let list = points.get(owner);
        if (!list) points.set(owner, (list = []));
        list.push(v.x, v.y, v.z);
      }
    }

    for (const [name, list] of points) {
      const bone = bones.get(name);
      if (!bone || list.length < 30) continue;
      this.segments.push(this.fit(name, bone, list));
    }
  }

  private fit(name: string, bone: THREE.Bone, list: number[]): Segment {
    const head = bone.getWorldPosition(new THREE.Vector3());
    // Along the bone: toward its child joint; for a bone with none worth the name, along the
    // spread of its own vertices (the head, a hand).
    const mean = new THREE.Vector3();
    for (let i = 0; i < list.length; i += 3) mean.add(_p.set(list[i], list[i + 1], list[i + 2]));
    mean.multiplyScalar(3 / list.length);
    const along = new THREE.Vector3();
    const child = bone.children.find((c) => (c as THREE.Bone).isBone && ownerOf(c.name.replace(/^mixamorig:?/, '')) !== null) as THREE.Bone | undefined;
    if (child && /(Arm|Leg|Spine|Hips|Neck|Shoulder)/.test(name)) along.subVectors(child.getWorldPosition(new THREE.Vector3()), head);
    if (along.length() < 0.03) along.subVectors(mean, head);
    if (along.length() < 0.01) along.set(0, 1, 0);
    along.normalize();
    // Across: the hero's left-right where the bone is not lying along it, otherwise front-back.
    const across = new THREE.Vector3(1, 0, 0);
    if (Math.abs(along.x) > 0.8) across.set(0, 0, 1);
    across.addScaledVector(along, -across.dot(along)).normalize();
    const third = new THREE.Vector3().crossVectors(across, along);

    // Every vertex in that frame.
    const n = list.length / 3;
    const t = new Float32Array(n);
    const x = new Float32Array(n);
    const z = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      _p.set(list[i * 3] - head.x, list[i * 3 + 1] - head.y, list[i * 3 + 2] - head.z);
      t[i] = _p.dot(along);
      x[i] = _p.dot(across);
      z[i] = _p.dot(third);
    }
    const sorted = Float32Array.from(t).sort();
    const tMin = sorted[Math.floor(n * 0.01)];
    const tMax = sorted[Math.min(n - 1, Math.floor(n * 0.99))];
    const span = Math.max(tMax - tMin, 1e-3);

    const seg: Segment = {
      bone,
      name,
      part: partOf(name),
      local: new THREE.Matrix4(),
      world: new THREE.Matrix4(),
      inverse: new THREE.Matrix4(),
      t0: tMin + span / (2 * STATIONS),
      t1: tMax - span / (2 * STATIONS),
      cx: new Float32Array(STATIONS),
      cz: new Float32Array(STATIONS),
      rx: new Float32Array(STATIONS),
      rz: new Float32Array(STATIONS),
    };
    const filled: boolean[] = [];
    for (let s = 0; s < STATIONS; s++) {
      const lo = tMin + (span * s) / STATIONS;
      const hi = tMin + (span * (s + 1)) / STATIONS;
      const xs: number[] = [];
      const zs: number[] = [];
      for (let i = 0; i < n; i++) {
        if (t[i] >= lo && t[i] <= hi) {
          xs.push(x[i]);
          zs.push(z[i]);
        }
      }
      filled.push(xs.length >= 6);
      if (xs.length < 6) continue;
      const at = (values: number[], q: number) => {
        const sortedValues = [...values].sort((a, b) => a - b);
        return sortedValues[Math.min(sortedValues.length - 1, Math.max(0, Math.round(q * (sortedValues.length - 1))))];
      };
      const tail = (1 - COVER) / 2;
      const [x0, x1, z0, z1] = [at(xs, tail), at(xs, 1 - tail), at(zs, tail), at(zs, 1 - tail)];
      seg.cx[s] = (x0 + x1) / 2;
      seg.cz[s] = (z0 + z1) / 2;
      // The box that holds the vertices; an oval through its corners would be too big and one
      // inside its sides too small, so take the oval that covers the same share of them.
      let rx = Math.max((x1 - x0) / 2, 0.012);
      let rz = Math.max((z1 - z0) / 2, 0.012);
      const radial = xs.map((xv, i) => Math.hypot((xv - seg.cx[s]) / rx, (zs[i] - seg.cz[s]) / rz));
      const grow = Math.max(1, at(radial, COVER));
      rx *= grow;
      rz *= grow;
      seg.rx[s] = rx;
      seg.rz[s] = rz;
    }
    // A station with too few vertices borrows from its nearest neighbour.
    for (let s = 0; s < STATIONS; s++) {
      if (filled[s]) continue;
      let near = -1;
      for (let d = 1; d < STATIONS && near < 0; d++) {
        if (filled[s - d]) near = s - d;
        else if (filled[s + d]) near = s + d;
      }
      if (near < 0) {
        seg.rx[s] = seg.rz[s] = 0.03;
        continue;
      }
      seg.cx[s] = seg.cx[near];
      seg.cz[s] = seg.cz[near];
      seg.rx[s] = seg.rx[near];
      seg.rz[s] = seg.rz[near];
    }

    const frame = new THREE.Matrix4().makeBasis(across, along, third).setPosition(head);
    bone.updateWorldMatrix(true, false);
    seg.local.copy(bone.matrixWorld).invert().multiply(frame);
    seg.world.copy(frame);
    seg.inverse.copy(frame).invert();
    return seg;
  }

  /** Move the shapes to where the bones are now. Call once the bones are posed for the frame. */
  update(): void {
    for (const seg of this.segments) {
      seg.world.multiplyMatrices(seg.bone.matrixWorld, seg.local);
      seg.inverse.copy(seg.world).invert();
    }
  }

  /**
   * Test a point: how deep inside the body it is, counting a point within `margin` metres of
   * the surface as touching. Shapes of the parts in `skip` (PART.* added together) are left
   * out. Returns the depth in metres (above 0 means inside) and fills `contact` when given.
   */
  probe(point: THREE.Vector3, margin = 0, skip = 0, contact?: Contact): number {
    let deepest = 0;
    for (const seg of this.segments) {
      if (seg.part & skip) continue;
      _p.copy(point).applyMatrix4(seg.inverse);
      // Which stations it lies between.
      const f = THREE.MathUtils.clamp(((_p.y - seg.t0) / Math.max(seg.t1 - seg.t0, 1e-4)) * (STATIONS - 1), 0, STATIONS - 1);
      const i = Math.min(STATIONS - 2, Math.floor(f));
      const k = f - i;
      const rx = seg.rx[i] + (seg.rx[i + 1] - seg.rx[i]) * k + margin;
      const rz = seg.rz[i] + (seg.rz[i + 1] - seg.rz[i]) * k + margin;
      const dx = _p.x - (seg.cx[i] + (seg.cx[i + 1] - seg.cx[i]) * k);
      const dz = _p.z - (seg.cz[i] + (seg.cz[i + 1] - seg.cz[i]) * k);
      // Past either end the shape closes off as a rounded cap.
      const cap = Math.min(rx, rz);
      const dy = _p.y < seg.t0 ? _p.y - seg.t0 : _p.y > seg.t1 ? _p.y - seg.t1 : 0;
      const d = Math.sqrt((dx / rx) ** 2 + (dz / rz) ** 2 + (dy / cap) ** 2);
      if (d >= 1) continue;
      // Out is along the oval's own slope; depth is how far that way the surface lies.
      _g.set(dx / (rx * rx), dy / (cap * cap), dz / (rz * rz));
      const slope = _g.length();
      // (1 - d) * d / slope is exact for a circle (radius less distance) and close for an oval.
      // Dead centre has no slope: call it as deep as the shape is thin.
      const real = d < 0.05 || slope < 1e-6 ? cap : ((1 - d) * d) / slope;
      if (real > deepest) {
        deepest = real;
        if (contact) {
          contact.depth = real;
          contact.bone = seg.name;
          if (slope > 1e-6) contact.normal.copy(_g).divideScalar(slope).transformDirection(seg.world);
          else contact.normal.set(1, 0, 0).transformDirection(seg.world);
        }
      }
    }
    if (contact && deepest === 0) contact.depth = 0;
    return deepest;
  }

  /** How thick a bone's shape is, `along` (0..1) of the way down it: the mean of its two half-sizes, in metres. */
  thickness(name: string, along: number, fallback = 0.04): number {
    const seg = this.segments.find((s) => s.name === name);
    if (!seg) return fallback;
    const f = THREE.MathUtils.clamp(along, 0, 1) * (STATIONS - 1);
    const i = Math.min(STATIONS - 2, Math.floor(f));
    const k = f - i;
    return ((seg.rx[i] + seg.rz[i]) * (1 - k) + (seg.rx[i + 1] + seg.rz[i + 1]) * k) / 2;
  }

  /** The shapes, for drawing them over the hero when checking the fit. */
  describe(): Array<{ name: string; t0: number; t1: number; rx: number[]; rz: number[] }> {
    return this.segments.map((s) => ({ name: s.name, t0: s.t0, t1: s.t1, rx: [...s.rx], rz: [...s.rz] }));
  }
}

const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();

/**
 * A handful of points spread over a rigid thing (a tool, a shield), in its own space, to test
 * against the body. At most `perMesh` from each mesh in it; outlines are left out.
 */
export function samplePoints(object: THREE.Object3D, perMesh = 10): Float32Array {
  object.updateWorldMatrix(true, true);
  _inv.copy(object.matrixWorld).invert();
  const list: number[] = [];
  const box = new THREE.Box3();
  object.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.name.endsWith('_outline') || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
    const position = mesh.geometry.attributes.position;
    if (!position) return;
    _m.multiplyMatrices(_inv, mesh.matrixWorld);
    const stride = Math.max(1, Math.floor(position.count / perMesh));
    for (let i = 0; i < position.count; i += stride) {
      _p.fromBufferAttribute(position, i).applyMatrix4(_m);
      list.push(_p.x, _p.y, _p.z);
    }
    for (let i = 0; i < position.count; i++) box.expandByPoint(_p.fromBufferAttribute(position, i).applyMatrix4(_m));
  });
  // A long plain shape (a blade, a handle) has its vertices only at its ends: add points down
  // its middle, along its longest side, so its length is covered too.
  if (!box.isEmpty()) {
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    const axis = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
    const steps = Math.max(2, Math.min(14, Math.round(size[axis] / 0.08)));
    for (let i = 0; i <= steps; i++) {
      _p.copy(centre);
      _p[axis] = box.min[axis] + (size[axis] * i) / steps;
      list.push(_p.x, _p.y, _p.z);
    }
  }
  return new Float32Array(list);
}

/** A flat round thing (a shield) as a disc: its middle, the direction through it, how wide and how thick. In its own space. */
export interface Disc {
  centre: THREE.Vector3;
  axis: THREE.Vector3;
  radius: number;
  half: number;
}

/** Read a flat thing's disc from its points: the thin way through it is its axis. */
export function discOf(points: Float32Array): Disc | null {
  const box = new THREE.Box3();
  for (let k = 0; k < points.length; k += 3) box.expandByPoint(_p.set(points[k], points[k + 1], points[k + 2]));
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  const thin = size.x <= size.y && size.x <= size.z ? 'x' : size.y <= size.z ? 'y' : 'z';
  const across = (['x', 'y', 'z'] as const).filter((a) => a !== thin);
  const axis = new THREE.Vector3();
  axis[thin] = 1;
  return { centre: box.getCenter(new THREE.Vector3()), axis, radius: Math.max(size[across[0]], size[across[1]]) / 2, half: size[thin] / 2 };
}

/** True when a thing and everything above it is switched on. */
export function shown(object: THREE.Object3D | null): boolean {
  for (let o = object; o; o = o.parent) if (!o.visible) return false;
  return object !== null;
}
