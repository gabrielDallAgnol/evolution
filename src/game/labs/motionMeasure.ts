/**
 * How economical and how whole a movement is: the numbers behind "he moves his hands far too much" and "the
 * parts do not move together".
 *
 * People reaching for something move the hand nearly straight, in one push that speeds up and slows down
 * smoothly (one peak of speed for each thing the hand goes to), and every joint that takes part starts and
 * stops with the others: the body comes to meet the hand rather than the arm doing it all, or one part after
 * another. (Flash & Hogan 1985 for the hand's path and speed; Morasso 1981 for the straight paths.)
 *
 * Fed a frame at a time (`add`), it gives (`report`):
 *
 * - **path** of the working hand, in centimetres, and **pushes**: how many separate rises and falls of its speed.
 *   An eat is reach, take, to the mouth, down: three or four. Each extra one is a correction or a hesitation.
 * - **curvature**: the hand's path over the straight line, for each push. Straight is 1.0; people reaching are
 *   about 1.05 to 1.2. Over 1.3 is a hand going round something.
 * - **turned**: how many degrees each joint turned in all, and the sum. Less, for the same result, is more natural.
 * - **spread**: for each push, how far apart in time the joints that take part in it begin to move. People are
 *   within about a tenth of a second; parts that start one after another look like a puppet.
 * - **free hand**: how far the hand that is doing nothing moved, in centimetres.
 * - **speed**: the working hand's speed over time, as a line of characters, to read the pushes at a glance.
 *
 * Used by scripts/runs/motion.js, and by `?verify` for the uses it plays. See docs/interactions.md.
 */
import * as THREE from 'three';

/** The joints whose turning is counted, by their names without the rig's prefix. */
export const MOTION_JOINTS = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightUpLeg', 'RightLeg', 'LeftUpLeg', 'LeftLeg'] as const;

interface Frame {
  t: number;
  hand: THREE.Vector3;
  free: THREE.Vector3;
  turns: THREE.Quaternion[];
}

export interface MotionReport {
  seconds: number;
  pathCm: number;
  pushes: number;
  curvature: number[];
  turnedDeg: Record<string, number>;
  turnedTotalDeg: number;
  spreadS: number[];
  freeHandCm: number;
  peakSpeed: number;
  speed: string;
}

const short = (n: string) => n.replace(/^mixamorig:?/, '');

export class MotionMeasure {
  private frames: Frame[] = [];
  private readonly bones: THREE.Object3D[];
  private readonly handBone: THREE.Object3D;
  private readonly freeBone: THREE.Object3D;
  private readonly root: THREE.Object3D;

  /** `root` is the hero's model; `hand` the hand at work. Positions are taken in the root's own space, so walking up to the thing does not count. */
  constructor(root: THREE.Object3D, hand: 'left' | 'right') {
    this.root = root;
    const byName = new Map<string, THREE.Object3D>();
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone && !byName.has(short(o.name))) byName.set(short(o.name), o);
    });
    this.bones = MOTION_JOINTS.map((n) => byName.get(n)).filter((b): b is THREE.Object3D => !!b);
    const side = hand === 'right' ? 'Right' : 'Left';
    const other = hand === 'right' ? 'Left' : 'Right';
    this.handBone = byName.get(`${side}Hand`)!;
    this.freeBone = byName.get(`${other}Hand`)!;
  }

  private readonly inv = new THREE.Matrix4();

  add(t: number): void {
    this.root.updateMatrixWorld(true);
    this.inv.copy(this.root.matrixWorld).invert();
    this.frames.push({
      t,
      hand: this.handBone.getWorldPosition(new THREE.Vector3()).applyMatrix4(this.inv),
      free: this.freeBone.getWorldPosition(new THREE.Vector3()).applyMatrix4(this.inv),
      turns: this.bones.map((b) => b.quaternion.clone()),
    });
  }

  report(): MotionReport | null {
    const f = this.frames;
    if (f.length < 5) return null;
    // The hand's speed, smoothed over three frames.
    const raw = f.map((x, i) => (i === 0 ? 0 : x.hand.distanceTo(f[i - 1].hand) / Math.max(1e-4, x.t - f[i - 1].t)));
    const speed = raw.map((_, i) => (raw[Math.max(0, i - 1)] + raw[i] + raw[Math.min(raw.length - 1, i + 1)]) / 3);
    const peak = Math.max(...speed);
    // Pushes: peaks over a sixth of the fastest, each set apart from the last by a dip to under 60% of the lower of the two.
    const peaks: number[] = [];
    let low = Infinity;
    for (let i = 1; i < speed.length - 1; i++) {
      low = Math.min(low, speed[i]);
      if (speed[i] < peak / 6 || speed[i] < speed[i - 1] || speed[i] < speed[i + 1]) continue;
      const last = peaks[peaks.length - 1];
      if (last === undefined || low < 0.6 * Math.min(speed[i], speed[last])) {
        peaks.push(i);
        low = Infinity;
      } else if (speed[i] > speed[last]) peaks[peaks.length - 1] = i;
    }
    // Each push runs from the slowest point before its peak to the slowest after it.
    const bounds: Array<[number, number]> = peaks.map((p, k) => {
      const from = k === 0 ? 0 : peaks[k - 1];
      const to = k === peaks.length - 1 ? speed.length - 1 : peaks[k + 1];
      let a = p, b = p;
      for (let i = p; i >= from; i--) if (speed[i] <= speed[a]) a = i;
      for (let i = p; i <= to; i++) if (speed[i] <= speed[b]) b = i;
      return [a, b];
    });
    const along = (a: number, b: number) => {
      let d = 0;
      for (let i = a + 1; i <= b; i++) d += f[i].hand.distanceTo(f[i - 1].hand);
      return d;
    };
    const curvature = bounds.map(([a, b]) => {
      const chord = f[a].hand.distanceTo(f[b].hand);
      return chord < 0.02 ? 1 : +(along(a, b) / chord).toFixed(2);
    });
    // How far each joint turned in all, and how fast, frame to frame.
    const turnedDeg: Record<string, number> = {};
    const rate = this.bones.map(() => new Float32Array(f.length));
    this.bones.forEach((b, j) => {
      let sum = 0;
      for (let i = 1; i < f.length; i++) {
        const a = f[i].turns[j].angleTo(f[i - 1].turns[j]);
        sum += a;
        rate[j][i] = a / Math.max(1e-4, f[i].t - f[i - 1].t);
      }
      turnedDeg[short(b.name)] = Math.round(THREE.MathUtils.radToDeg(sum));
    });
    // For each push, when each joint that takes part (turns over 5° in it) starts: past a fifth of its own fastest in the push.
    const spreadS = bounds.map(([a, b]) => {
      const starts: number[] = [];
      this.bones.forEach((_, j) => {
        let most = 0, total = 0;
        for (let i = a + 1; i <= b; i++) {
          most = Math.max(most, rate[j][i]);
          total += f[i].turns[j].angleTo(f[i - 1].turns[j]);
        }
        if (THREE.MathUtils.radToDeg(total) < 5) return;
        // From a little before the push, as a joint may lead the hand.
        for (let i = Math.max(1, a - 15); i <= b; i++) if (rate[j][i] > most / 5) { starts.push(f[i].t); break; }
      });
      return starts.length < 2 ? 0 : +(Math.max(...starts) - Math.min(...starts)).toFixed(2);
    });
    let free = 0;
    for (let i = 1; i < f.length; i++) free += f[i].free.distanceTo(f[i - 1].free);
    // The speed as a line of characters, about 60 wide.
    const marks = ' ▁▂▃▄▅▆▇█';
    const step = Math.max(1, Math.round(speed.length / 60));
    let line = '';
    for (let i = 0; i < speed.length; i += step) line += marks[Math.min(8, Math.round((speed[i] / peak) * 8))];
    return {
      seconds: +(f[f.length - 1].t - f[0].t).toFixed(2),
      pathCm: Math.round(along(0, f.length - 1) * 100),
      pushes: peaks.length,
      curvature,
      turnedDeg,
      turnedTotalDeg: Object.values(turnedDeg).reduce((x, y) => x + y, 0),
      spreadS,
      freeHandCm: Math.round(free * 100),
      peakSpeed: +peak.toFixed(2),
      speed: line,
    };
  }
}
