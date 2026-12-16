/**
 * The hero's walk and run set beside real people's (docs/gait-reference.md): recordings from the CMU motion capture
 * set, converted onto his own skeleton, and his baked strides, posed on the same skeleton and measured the same way
 * over one step cycle (from his left foot's furthest reach ahead to the next). Angles are the same whatever the
 * size; heights are in shares of his leg's length, so a taller walker is not taken for a bouncier one.
 *
 * What it gives: for each measure, the real walkers' mean curve and the spread between them, his curve, and how far
 * his is from theirs; and a picture of all of them (gaitSvg).
 */
import * as THREE from 'three';

/** A measure over one step cycle, POINTS values from his left foot's reach ahead to the next. */
export const POINTS = 50;
export type Curves = Record<string, number[]>;

/** What is measured, and in what unit (deg, or % of leg length). The order is the picture's. */
export const MEASURES: Array<{ key: string; unit: string; what: string }> = [
  { key: 'hip', unit: '°', what: 'thigh forward of upright (left)' },
  { key: 'knee', unit: '°', what: 'knee bend (left)' },
  { key: 'foot', unit: '°', what: 'foot toe-up from flat (left)' },
  { key: 'lift', unit: '%', what: 'left foot off the ground' },
  { key: 'bob', unit: '%', what: 'hips up and down' },
  { key: 'sway', unit: '%', what: 'hips side to side' },
  { key: 'drop', unit: '°', what: 'pelvis tilt, left hip up' },
  { key: 'pelvisTurn', unit: '°', what: 'pelvis turn, left hip forward' },
  { key: 'chestTurn', unit: '°', what: 'shoulders against pelvis' },
  { key: 'lean', unit: '°', what: 'trunk forward' },
  { key: 'arm', unit: '°', what: 'upper arm forward (left)' },
  { key: 'elbow', unit: '°', what: 'elbow bend (left)' },
];

const short = (n: string) => n.replace(/^mixamorig:?/, '');
const DEG = 180 / Math.PI;

/**
 * Pose `model` (a skinned model, any pose: it is put back) by `clip` from `from` to `to` seconds, `fps` times a second,
 * and measure it. Returns one set of curves for each whole step cycle in it.
 */
export function measureGait(clip: THREE.AnimationClip, model: THREE.Object3D, from = 0, to = clip.duration, fps = 60): Curves[] {
  const kept: Array<[THREE.Object3D, THREE.Vector3, THREE.Quaternion]> = [];
  model.traverse((o) => kept.push([o, o.position.clone(), o.quaternion.clone()]));
  const bones: Record<string, THREE.Object3D> = {};
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones[short(o.name)] = o;
  });
  const p = (n: string) => bones[n].getWorldPosition(new THREE.Vector3());
  // His leg, hip to ankle, in the pose he is in now (straight, standing): the measure of heights.
  model.updateMatrixWorld(true);
  const leg = p('LeftUpLeg').distanceTo(p('LeftLeg')) + p('LeftLeg').distanceTo(p('LeftFoot'));
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(clip).play();
  const frames: Array<Record<string, number>> = [];
  const up = new THREE.Vector3(0, 1, 0);
  // Which way he goes, over the whole of it: across the hips, turned a quarter to the front (the pelvis turns with
  // each step, and a front that turned with it would hide that turn).
  const heading = new THREE.Vector3();
  for (let t = from; t <= to + 1e-6; t += 1 / fps) {
    mixer.setTime(t);
    model.updateMatrixWorld(true);
    heading.add(p('LeftUpLeg').sub(p('RightUpLeg')).setY(0).normalize().cross(up));
  }
  const forward = heading.normalize();
  const side = forward.clone().cross(up).negate(); // his left
  for (let t = from; t <= to + 1e-6; t += 1 / fps) {
    mixer.setTime(t);
    model.updateMatrixWorld(true);
    const [hips, lh, rh, ls, rs, neck] = [p('Hips'), p('LeftUpLeg'), p('RightUpLeg'), p('LeftArm'), p('RightArm'), p('Neck')];
    const [lk, la, lt] = [p('LeftLeg'), p('LeftFoot'), p('LeftToeBase')];
    const [le, lw] = [p('LeftForeArm'), p('LeftHand')];
    const across = lh.clone().sub(rh).setY(0);
    frames.push({
      _ahead: la.clone().sub(hips).dot(forward),
      _hipsY: hips.y,
      _hipsX: hips.dot(side),
      _footY: Math.min(la.y, lt.y),
      hip: angleIn(lk.clone().sub(lh), forward),
      knee: lk.clone().sub(lh).angleTo(la.clone().sub(lk)) * DEG,
      foot: Math.atan2(lt.y - la.y, lt.clone().sub(la).setY(0).length()) * DEG,
      drop: Math.atan2(lh.y - rh.y, across.length()) * DEG,
      pelvisTurn: Math.atan2(lh.clone().sub(rh).dot(forward), lh.clone().sub(rh).dot(side)) * DEG,
      chestTurn: (Math.atan2(ls.clone().sub(rs).dot(forward), ls.clone().sub(rs).dot(side)) - Math.atan2(lh.clone().sub(rh).dot(forward), lh.clone().sub(rh).dot(side))) * DEG,
      lean: Math.atan2(neck.clone().sub(hips).dot(forward), neck.y - hips.y) * DEG,
      arm: angleIn(le.clone().sub(ls), forward),
      elbow: le.clone().sub(ls).angleTo(lw.clone().sub(le)) * DEG,
    });
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(model);
  for (const [o, q, r] of kept) {
    o.position.copy(q);
    o.quaternion.copy(r);
  }
  model.updateMatrixWorld(true);
  // The cycles: from one furthest reach of the left foot ahead to the next.
  const ahead = frames.map((f) => f._ahead);
  const peaks: number[] = [];
  const span = Math.max(...ahead) - Math.min(...ahead);
  for (let i = 2; i < ahead.length - 2; i++)
    if (ahead[i] >= ahead[i - 1] && ahead[i] > ahead[i + 1] && ahead[i] >= ahead[i - 2] && ahead[i] > ahead[i + 2] && ahead[i] > Math.min(...ahead) + span * 0.6 && (!peaks.length || i - peaks[peaks.length - 1] > 8)) peaks.push(i);
  const cycles: Curves[] = [];
  for (let c = 0; c + 1 < peaks.length; c++) {
    const part = frames.slice(peaks[c], peaks[c + 1] + 1);
    const lowFoot = Math.min(...part.map((f) => f._footY));
    const meanY = part.reduce((s, f) => s + f._hipsY, 0) / part.length;
    const meanX = part.reduce((s, f) => s + f._hipsX, 0) / part.length;
    const curves: Curves = {};
    for (const { key } of MEASURES) {
      const values = part.map((f) =>
        key === 'lift' ? ((f._footY - lowFoot) / leg) * 100 : key === 'bob' ? ((f._hipsY - meanY) / leg) * 100 : key === 'sway' ? ((f._hipsX - meanX) / leg) * 100 : f[key],
      );
      curves[key] = resample(values, POINTS);
    }
    // How long it took, and how much of it the left foot was on the ground (within 3.5% of its leg off it).
    curves._seconds = [(part.length - 1) / fps];
    curves._stance = [(part.filter((f) => (f._footY - lowFoot) / leg < 0.035).length / part.length) * 100];
    cycles.push(curves);
  }
  return cycles;
}

/** The angle of `v` from straight down, in the plane of `forward` and up, positive forward, in degrees. */
function angleIn(v: THREE.Vector3, forward: THREE.Vector3): number {
  return Math.atan2(v.dot(forward), -v.y) * DEG;
}

function resample(values: number[], n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const f = (i / (n - 1)) * (values.length - 1);
    const a = Math.floor(f);
    const b = Math.min(values.length - 1, a + 1);
    out.push(values[a] + (values[b] - values[a]) * (f - a));
  }
  return out;
}

/** The mean of several cycles' curves, and for each point one standard deviation below and above it (`lo`, `hi`). */
export function meanOf(cycles: Curves[]): { mean: Curves; lo: Curves; hi: Curves } {
  const mean: Curves = {};
  const lo: Curves = {};
  const hi: Curves = {};
  for (const key of Object.keys(cycles[0])) {
    const n = cycles[0][key].length;
    mean[key] = [];
    lo[key] = [];
    hi[key] = [];
    for (let i = 0; i < n; i++) {
      const v = cycles.map((c) => c[key][i]);
      const m = v.reduce((a, b) => a + b, 0) / v.length;
      const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
      mean[key].push(m);
      lo[key].push(m - sd);
      hi[key].push(m + sd);
    }
  }
  return { mean, lo, hi };
}

/**
 * How his curves stand against the real ones, measure by measure, worst first: how far from their mean, on average
 * over the cycle, in standard deviations of the real walkers (`z` over 2: further from them than nearly any of them
 * is from the rest), and the range of each.
 */
export function compare(real: { mean: Curves; lo: Curves; hi: Curves }, his: Curves) {
  const rows = MEASURES.map(({ key, unit, what }) => {
    const [r, h] = [real.mean[key], his[key]];
    const off = Math.sqrt(r.reduce((s, v, i) => s + (v - h[i]) ** 2, 0) / r.length);
    const spread = Math.max(r.reduce((s, _, i) => s + (real.hi[key][i] - real.lo[key][i]) / 2, 0) / r.length, unit === '%' ? 0.3 : 1.5);
    const range = (c: number[]) => Math.max(...c) - Math.min(...c);
    return { key, what, unit, off: +off.toFixed(1), z: +(off / spread).toFixed(1), realRange: +range(r).toFixed(1), hisRange: +range(h).toFixed(1), realMean: +(r.reduce((a, b) => a + b, 0) / r.length).toFixed(1), hisMean: +(h.reduce((a, b) => a + b, 0) / h.length).toFixed(1) };
  });
  return rows.sort((a, b) => b.z - a.z);
}

/** One picture: a small chart for each measure, the real walkers' band and mean, and his curve over them. */
export function gaitSvg(title: string, real: { mean: Curves; lo: Curves; hi: Curves }, his: Curves, rows: ReturnType<typeof compare>): string {
  const [cols, w, h, pad] = [4, 260, 150, 28];
  const rowsN = Math.ceil(MEASURES.length / cols);
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" width="${cols * w}" height="${rowsN * h + 40}" font-family="sans-serif" font-size="11"><rect width="100%" height="100%" fill="#fbfaf7"/>`];
  out.push(`<text x="10" y="22" font-size="15" font-weight="600">${title}: real people (black mean, grey band one standard deviation) and the hero (orange), over one step from his left foot reaching ahead</text>`);
  MEASURES.forEach(({ key, unit, what }, n) => {
    const [x0, y0] = [(n % cols) * w, 40 + Math.floor(n / cols) * h];
    const all = [...real.lo[key], ...real.hi[key], ...his[key]];
    let [lo, hi] = [Math.min(...all), Math.max(...all)];
    if (hi - lo < 4) [lo, hi] = [(lo + hi) / 2 - 2, (lo + hi) / 2 + 2];
    const X = (i: number) => x0 + pad + (i / (POINTS - 1)) * (w - pad - 10);
    const Y = (v: number) => y0 + h - 22 - ((v - lo) / (hi - lo)) * (h - 50);
    const line = (c: number[]) => c.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
    const band = real.hi[key].map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('') + real.lo[key].map((v, i) => `L${X(POINTS - 1 - i).toFixed(1)},${Y(real.lo[key][POINTS - 1 - i]).toFixed(1)}`).join('') + 'Z';
    const row = rows.find((r) => r.key === key)!;
    out.push(`<text x="${x0 + 8}" y="${y0 + 14}" font-weight="600">${what} (${unit})</text>`);
    out.push(`<text x="${x0 + 8}" y="${y0 + 27}" fill="${row.z > 2 ? '#b3261e' : '#555'}">off ${row.off}${unit}, ${row.z}× their spread</text>`);
    out.push(`<path d="${band}" fill="#d8d6d0"/><path d="${line(real.mean[key])}" fill="none" stroke="#222" stroke-width="1.5"/><path d="${line(his[key])}" fill="none" stroke="#e8710a" stroke-width="2"/>`);
    out.push(`<text x="${x0 + 4}" y="${Y(hi) + 4}" fill="#777">${hi.toFixed(0)}</text><text x="${x0 + 4}" y="${Y(lo) + 4}" fill="#777">${lo.toFixed(0)}</text>`);
  });
  out.push('</svg>');
  return out.join('');
}
