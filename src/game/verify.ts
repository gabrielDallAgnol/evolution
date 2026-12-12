import * as THREE from 'three';
import type { Equipment } from './equipment';
import type { HeroAnimator } from './heroAnimator';
import type { Level } from './level';

/**
 * Animation verification: plays the hero through every stance, action and tool change and
 * measures, on the real meshes, whether anything is inside the body. Open the game with
 * `?verify` to run it; the report appears on screen and in `window.__VERIFY__`.
 *
 * What is measured, each sampled frame:
 *  - **Gear in the body:** points on every visible tool, the shield, and anything else rigid
 *    that rides on the hero, tested against the skinned body mesh as it is posed that frame.
 *  - **Limbs in the body:** points on each forearm and hand, and each shin and foot, tested
 *    against the rest of the body. The limb's own skin is left out, upper arm or thigh
 *    included, so a bent elbow or knee folding on itself does not count.
 *
 * "Inside" is decided by the winding number of the body's surface around the point, which
 * holds up on a mesh with holes and loose shells (as image-to-3D output has). How deep is the
 * distance from the point to the nearest body vertex.
 */

/** The part of the game the verification drives. */
export interface VerifyTarget {
  manual: boolean;
  step: (dt: number, render?: boolean) => void;
  setScreen: (screen: 'title' | 'playing' | 'paused') => void;
  teleport: (x: number, y: number, z?: number) => void;
  setCamera: (yaw: number, pitch: number) => void;
  readonly body: { x: number; y: number; z: number };
  readonly level: Level;
  readonly equipment: Equipment | null;
  readonly animator: HeroAnimator | null;
  readonly heroModel: THREE.Object3D | null;
  readonly task: unknown;
  readonly toolSwitch: unknown;
  readonly carried: unknown;
}

export interface VerifyRow {
  scenario: string;
  /** What was deepest inside the body, or null when nothing was. */
  part: string | null;
  /** How deep, in centimetres. */
  depthCm: number;
  /** Seconds into the scenario when that happened. */
  at: number;
  /** Every part that went in, with its own deepest. */
  parts: Record<string, number>;
  samples: number;
}

/** Deeper than this counts as a failure; shallower is surfaces touching. */
export const TOLERANCE_CM = 2;

const LIMB = { none: 0, leftArm: 1, rightArm: 2, leftLeg: 3, rightLeg: 4 } as const;
const LIMB_NAMES = ['', 'left forearm and hand', 'right forearm and hand', 'left shin and foot', 'right shin and foot'];

/** The skinned body, posed, as plain triangles; answers "is this point inside?". */
class BodyProbe {
  private mesh: THREE.SkinnedMesh;
  private index: ArrayLike<number>;
  private vertexCount: number;
  /** World position of every vertex this frame. */
  private positions: Float32Array;
  /** Which limb each vertex and each triangle belongs to (LIMB.*). */
  private vertexLimb: Uint8Array;
  private triangleLimb: Uint8Array;
  /** A spread of vertices on each limb's outer part, to test against the rest of the body. */
  readonly limbSamples: number[][] = [[], [], [], [], []];
  private v = new THREE.Vector3();

  constructor(root: THREE.Object3D) {
    let found: THREE.SkinnedMesh | null = null;
    root.traverse((obj) => {
      const m = obj as THREE.SkinnedMesh;
      if (!found && m.isSkinnedMesh && !m.name.endsWith('_outline')) found = m;
    });
    if (!found) throw new Error('verification: the hero has no skinned mesh');
    this.mesh = found;
    const geometry = this.mesh.geometry;
    this.vertexCount = geometry.attributes.position.count;
    this.index = geometry.index ? geometry.index.array : Array.from({ length: this.vertexCount }, (_, i) => i);
    this.positions = new Float32Array(this.vertexCount * 3);

    // Each vertex goes with the bone that pulls it hardest.
    const skinIndex = geometry.attributes.skinIndex;
    const skinWeight = geometry.attributes.skinWeight;
    const bones = this.mesh.skeleton.bones;
    this.vertexLimb = new Uint8Array(this.vertexCount);
    const outer: number[][] = [[], [], [], [], []];
    for (let i = 0; i < this.vertexCount; i++) {
      let best = 0;
      let bestWeight = -1;
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k);
        if (w > bestWeight) {
          bestWeight = w;
          best = skinIndex.getComponent(i, k);
        }
      }
      const name = bones[best]?.name ?? '';
      const side = /Left/.test(name) ? 'left' : /Right/.test(name) ? 'right' : '';
      let limb: number = LIMB.none;
      if (side && /(ForeArm|Hand)/.test(name)) limb = side === 'left' ? LIMB.leftArm : LIMB.rightArm;
      else if (side && /(Arm)$/.test(name)) limb = side === 'left' ? LIMB.leftArm : LIMB.rightArm;
      else if (side && /(Leg|Foot|ToeBase)$/.test(name)) limb = side === 'left' ? LIMB.leftLeg : LIMB.rightLeg;
      this.vertexLimb[i] = limb;
      // Only the far part of a limb is tested, against everything but its own limb: an upper
      // arm lies against the body by nature, and a bent knee presses calf to thigh.
      if (limb && !/(Left|Right)Arm$/.test(name) && !/UpLeg$/.test(name)) outer[limb].push(i);
    }
    for (let limb = 1; limb <= 4; limb++) {
      const list = outer[limb];
      const stride = Math.max(1, Math.floor(list.length / 24));
      for (let i = 0; i < list.length; i += stride) this.limbSamples[limb].push(list[i]);
    }
    const triangles = this.index.length / 3;
    this.triangleLimb = new Uint8Array(triangles);
    for (let t = 0; t < triangles; t++) {
      const a = this.vertexLimb[this.index[t * 3]];
      const b = this.vertexLimb[this.index[t * 3 + 1]];
      const c = this.vertexLimb[this.index[t * 3 + 2]];
      this.triangleLimb[t] = a === b || a === c ? a : b === c ? b : a;
    }
  }

  /** World-space AABB of the body (and core without arms) this frame, for fast exact outside rejection. */
  private boundsAll = [0, 0, 0, 0, 0, 0];
  private boundsNoLeftArm = [0, 0, 0, 0, 0, 0];
  private boundsNoRightArm = [0, 0, 0, 0, 0, 0];

  /** Read the body as it is posed right now. */
  update(): void {
    this.mesh.updateWorldMatrix(true, false);
    const world = this.mesh.matrixWorld;
    let a0 = Infinity, a1 = Infinity, a2 = Infinity, a3 = -Infinity, a4 = -Infinity, a5 = -Infinity;
    let l0 = Infinity, l1 = Infinity, l2 = Infinity, l3 = -Infinity, l4 = -Infinity, l5 = -Infinity;
    let r0 = Infinity, r1 = Infinity, r2 = Infinity, r3 = -Infinity, r4 = -Infinity, r5 = -Infinity;
    for (let i = 0; i < this.vertexCount; i++) {
      this.mesh.getVertexPosition(i, this.v).applyMatrix4(world);
      const x = this.v.x, y = this.v.y, z = this.v.z;
      this.positions[i * 3] = x;
      this.positions[i * 3 + 1] = y;
      this.positions[i * 3 + 2] = z;
      if (x < a0) a0 = x; if (y < a1) a1 = y; if (z < a2) a2 = z;
      if (x > a3) a3 = x; if (y > a4) a4 = y; if (z > a5) a5 = z;
      const limb = this.vertexLimb[i];
      if (limb !== LIMB.leftArm) {
        if (x < l0) l0 = x; if (y < l1) l1 = y; if (z < l2) l2 = z;
        if (x > l3) l3 = x; if (y > l4) l4 = y; if (z > l5) l5 = z;
      }
      if (limb !== LIMB.rightArm) {
        if (x < r0) r0 = x; if (y < r1) r1 = y; if (z < r2) r2 = z;
        if (x > r3) r3 = x; if (y > r4) r4 = y; if (z > r5) r5 = z;
      }
    }
    this.boundsAll = [a0, a1, a2, a3, a4, a5];
    this.boundsNoLeftArm = [l0, l1, l2, l3, l4, l5];
    this.boundsNoRightArm = [r0, r1, r2, r3, r4, r5];
  }

  vertex(i: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.positions[i * 3], this.positions[i * 3 + 1], this.positions[i * 3 + 2]);
  }

  /**
   * How many times the body's surface wraps round a point: about 0 outside, about 1 inside.
   * Triangles of `skipLimb` are left out.
   */
  winding(px: number, py: number, pz: number, skipLimb: number): number {
    const p = this.positions;
    const index = this.index;
    let total = 0;
    for (let t = 0, n = this.triangleLimb.length; t < n; t++) {
      if (skipLimb && this.triangleLimb[t] === skipLimb) continue;
      const ia = index[t * 3] * 3;
      const ib = index[t * 3 + 1] * 3;
      const ic = index[t * 3 + 2] * 3;
      const ax = p[ia] - px, ay = p[ia + 1] - py, az = p[ia + 2] - pz;
      const bx = p[ib] - px, by = p[ib + 1] - py, bz = p[ib + 2] - pz;
      const cx = p[ic] - px, cy = p[ic + 1] - py, cz = p[ic + 2] - pz;
      const la = Math.sqrt(ax * ax + ay * ay + az * az);
      const lb = Math.sqrt(bx * bx + by * by + bz * bz);
      const lc = Math.sqrt(cx * cx + cy * cy + cz * cz);
      const triple = ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
      const denom = la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb;
      total += Math.atan2(triple, denom);
    }
    return total / (2 * Math.PI);
  }

  /** Distance from a point to the nearest body vertex, leaving out `skipLimb`. */
  nearest(px: number, py: number, pz: number, skipLimb: number): number {
    const p = this.positions;
    let best = Infinity;
    for (let i = 0; i < this.vertexCount; i++) {
      if (skipLimb && this.vertexLimb[i] === skipLimb) continue;
      const dx = p[i * 3] - px, dy = p[i * 3 + 1] - py, dz = p[i * 3 + 2] - pz;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  /** How deep inside the body a point is, in metres; 0 when it is outside. */
  depth(point: THREE.Vector3, skipLimb: number): number {
    const b =
      skipLimb === LIMB.leftArm
        ? this.boundsNoLeftArm
        : skipLimb === LIMB.rightArm
          ? this.boundsNoRightArm
          : this.boundsAll;
    if (point.x < b[0] || point.x > b[3] || point.y < b[1] || point.y > b[4] || point.z < b[2] || point.z > b[5]) {
      return 0;
    }
    if (Math.abs(this.winding(point.x, point.y, point.z, skipLimb)) < 0.5) return 0;
    return this.nearest(point.x, point.y, point.z, skipLimb);
  }
}

/** Points on the rigid things riding on the hero: tools in hand and stowed, the shield. */
class GearProbe {
  private samples = new WeakMap<THREE.BufferGeometry, Float32Array>();
  private v = new THREE.Vector3();

  constructor(private root: THREE.Object3D) {}

  /** Call `visit` with each sample point, the thing it belongs to, and the limb that holds it. */
  each(visit: (point: THREE.Vector3, label: string, heldBy: number) => void): void {
    const walk = (obj: THREE.Object3D, label: string) => {
      if (!obj.visible) return;
      if (/^(held|stowed|shield|armour):/.test(obj.name)) label = obj.name;
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh && !mesh.name.endsWith('_outline') && label) {
        // The hand that holds a thing wraps round it, so that hand's own skin does not count.
        const heldBy = label.startsWith('held:') ? LIMB.rightArm : label === 'shield:arm' ? LIMB.leftArm : LIMB.none;
        const points = this.pointsOf(mesh.geometry);
        for (let i = 0; i < points.length; i += 3) {
          visit(this.v.set(points[i], points[i + 1], points[i + 2]).applyMatrix4(mesh.matrixWorld), label, heldBy);
        }
      }
      for (const child of obj.children) walk(child, label);
    };
    walk(this.root, '');
  }

  /** Up to 20 vertices spread over a geometry, in its own space. */
  private pointsOf(geometry: THREE.BufferGeometry): Float32Array {
    let points = this.samples.get(geometry);
    if (!points) {
      const position = geometry.attributes.position;
      const stride = Math.max(1, Math.floor(position.count / 20));
      const list: number[] = [];
      for (let i = 0; i < position.count; i += stride) list.push(position.getX(i), position.getY(i), position.getZ(i));
      points = new Float32Array(list);
      this.samples.set(geometry, points);
    }
    return points;
  }
}

const pretty = (label: string) => {
  const [kind, name] = label.split(':');
  if (kind === 'held') return `${name} in hand`;
  if (kind === 'stowed') return `${name} hanging`;
  if (kind === 'shield') return name === 'arm' ? 'shield on the arm' : 'shield on the back';
  return label;
};

export async function runVerification(game: VerifyTarget, onProgress: (text: string) => void): Promise<VerifyRow[]> {
  const root = game.heroModel!;
  const equipment = game.equipment!;
  const body = new BodyProbe(root);
  const gear = new GearProbe(root);
  const rows: VerifyRow[] = [];
  const point = new THREE.Vector3();

  game.manual = true;
  game.setScreen('playing');

  const key = (code: string, down: boolean) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
  const tap = (code: string) => {
    key(code, true);
    game.step(1 / 60, false);
    key(code, false);
  };
  const skip = (frames: number) => {
    for (let i = 0; i < frames; i++) game.step(1 / 60, false);
  };

  /** Measure the pose as it stands, into a row. */
  const sample = (row: VerifyRow, seconds: number) => {
    root.updateMatrixWorld(true);
    body.update();
    row.samples++;
    const note = (label: string, depth: number) => {
      if (depth <= 0) return;
      const cm = depth * 100;
      row.parts[label] = Math.max(row.parts[label] ?? 0, cm);
      if (cm > row.depthCm) {
        row.depthCm = cm;
        row.part = label;
        row.at = seconds;
      }
    };
    gear.each((p, label, heldBy) => note(pretty(label), body.depth(p, heldBy)));
    for (let limb = 1; limb <= 4; limb++) {
      for (const i of body.limbSamples[limb]) note(LIMB_NAMES[limb], body.depth(body.vertex(i, point), limb));
    }
  };

  /** Run a scenario: step the game, sampling every fourth frame, until `done` or `maxFrames`. */
  const scenario = async (name: string, maxFrames: number, done?: () => boolean, each?: (frame: number) => void) => {
    const row: VerifyRow = { scenario: name, part: null, depthCm: 0, at: 0, parts: {}, samples: 0 };
    onProgress(name);
    await new Promise((resolve) => setTimeout(resolve)); // let the page draw the progress line
    for (let frame = 0; frame < maxFrames; frame++) {
      each?.(frame);
      game.step(1 / 60, frame === 0);
      if (frame % 4 === 0) sample(row, frame / 60);
      if (done?.() && frame > 2) break;
    }
    rows.push(row);
  };

  const idleSwitch = () => !game.toolSwitch;
  const hold = async (id: string | null) => {
    for (let guard = 0; guard < 8 && equipment.held !== id; guard++) {
      tap('KeyQ');
      for (let i = 0; i < 400 && game.toolSwitch; i++) game.step(1 / 60, false);
      skip(20);
    }
  };

  // Open ground on the path, clear of trees.
  const open = { x: game.level.spawn.x + 28, z: -1.5 };
  const toOpen = () => {
    game.teleport(open.x, 0, open.z);
    game.setCamera(-Math.PI / 2, 0.2);
    skip(30);
  };

  // ----- Fighting stance -----
  toOpen();
  await hold('sword');
  await scenario('Fighting stance: standing', 90);
  key('ShiftLeft', true);
  key('KeyW', true);
  await scenario('Fighting stance: walking', 120);
  key('ShiftLeft', false);
  await scenario('Fighting stance: running', 120);
  await scenario('Fighting stance: running in a circle', 180, undefined, (f) => game.setCamera(-Math.PI / 2 + f * 0.04, 0.2));
  key('KeyW', false);
  toOpen();
  key('KeyK', true);
  key('ShiftLeft', true);
  key('KeyW', true);
  await scenario('Blocking while walking', 90);
  key('KeyK', false);
  key('ShiftLeft', false);
  key('KeyW', false);
  skip(30);
  await scenario('Three-hit combo', 110, undefined, (f) => {
    if (f === 0 || f === 22 || f === 44) tap('KeyJ');
  });
  skip(30);
  await scenario('Roll', 50, undefined, (f) => {
    if (f === 0) tap('Space');
  });
  skip(30);
  await scenario('Taking a hit', 45, undefined, (f) => {
    if (f === 0) tap('KeyH');
  });
  skip(20);
  await scenario('Knocked down and getting up', 190, undefined, (f) => {
    if (f === 0) tap('KeyN');
  });
  skip(30);

  // ----- Every tool: changing to it standing and running, holding it, swinging it -----
  toOpen();
  for (const moving of [false, true]) {
    if (moving) key('KeyW', true);
    skip(30);
    for (let i = 0; i < equipment.carried.length + 1; i++) {
      const from = equipment.held ?? 'empty hands';
      const to = equipment.nextTool() ?? 'empty hands';
      await scenario(`Change ${from} to ${to}${moving ? ', running' : ''}`, 400, idleSwitch, (f) => {
        if (f === 0) tap('KeyQ');
      });
      skip(15);
      if (moving) {
        await scenario(`Running with ${to}`, 90);
      } else {
        await scenario(`Standing with ${to}`, 60);
        if (equipment.held) {
          await scenario(`Swinging the ${to}`, 55, undefined, (f) => {
            if (f === 0) tap('KeyJ');
          });
          skip(20);
        }
      }
    }
    if (moving) key('KeyW', false);
    toOpen();
  }

  // ----- Using things -----
  const use = async (name: string, find: () => { x: number; z: number } | undefined, before?: () => Promise<void>) => {
    const thing = find();
    if (!thing) return;
    await before?.();
    game.teleport(thing.x - 0.25, 0, thing.z - 1.5);
    skip(20);
    await scenario(name, 500, () => !game.task, (f) => {
      if (f === 0) tap('KeyE');
    });
    skip(30);
  };
  const usable = (label: string) => () => game.level.usables.find((u) => u.label === label && !u.taken);
  const tree = () => {
    const home = game.level.spawn;
    return [...game.level.usables].filter((u) => u.kind === 'tree').sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z))[0];
  };
  await use('Touching a tree, empty hands', tree, () => hold(null));
  await use('Chopping a tree with the axe', tree, () => hold('axe'));
  await use('Mining at a tree with the pick', tree, () => hold('pick'));
  await use('Hammering at a tree', tree, () => hold('hammer'));
  await use('Picking up from the ground', usable('mushroom'), () => hold(null));
  await use('Picking up from waist height, tool in the other hand', usable('apple'), () => hold('axe'));
  await use('Picking up from overhead', usable('jar'), () => hold(null));
  await use('Inspecting', usable('notice'));
  await use('Lifting a log', usable('log'));
  if (game.carried) {
    key('KeyW', true);
    await scenario('Carrying a log', 120);
    key('KeyW', false);
    skip(20);
    await scenario('Putting the log down', 300, () => !game.task, (f) => {
      if (f === 0) tap('KeyE');
    });
  }

  game.manual = false;
  return rows;
}

/** Show the report over the game. */
export function showReport(rows: VerifyRow[], host: HTMLElement): void {
  const failed = rows.filter((r) => r.depthCm > TOLERANCE_CM);
  const panel = document.createElement('div');
  panel.id = 'verify-report';
  const line = (r: VerifyRow) => {
    const others = Object.entries(r.parts)
      .filter(([part, cm]) => part !== r.part && cm > TOLERANCE_CM)
      .map(([part, cm]) => `${part} ${cm.toFixed(1)}`)
      .join(', ');
    return `<tr class="${r.depthCm > TOLERANCE_CM ? 'bad' : 'ok'}"><td>${r.scenario}</td><td>${r.part ?? 'nothing'}</td><td>${r.depthCm.toFixed(1)}</td><td>${r.part ? r.at.toFixed(2) : ''}</td><td>${others}</td></tr>`;
  };
  panel.innerHTML = `
    <h2>Animation check: ${failed.length === 0 ? 'nothing inside the body' : `${failed.length} of ${rows.length} scenarios have something inside the body`}</h2>
    <p>Deepest point inside the body's mesh in each scenario. Over ${TOLERANCE_CM} cm counts as a failure.</p>
    <table><thead><tr><th>Scenario</th><th>Deepest</th><th>cm</th><th>at (s)</th><th>Also over ${TOLERANCE_CM} cm</th></tr></thead>
    <tbody>${rows.map(line).join('')}</tbody></table>`;
  host.appendChild(panel);
}
