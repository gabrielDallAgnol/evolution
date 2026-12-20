// Polish baked moves on his real skeleton: smooth single-frame foot/toe snaps (where planted() toggled in the pose
// lab) and pin planted feet with two-bone leg IK so they do not creep along the ground while supporting weight.
//   npm run play -- "?pose&body=hero_base&moves=sit on his heels,stand up from his heels&save=1" run=scripts/runs/polish-moves.js
// Optional flags: `&nosnap=1` skips snap smoothing, `&nopin=1` skips foot pinning.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const rig = P.rig;
const q = new URLSearchParams(location.search);
const V3 = rig.root.position.constructor;
const Q4 = rig.root.quaternion.constructor;
const { Limb, setBoneWorldQuaternion } = await import('/src/game/hero/ik.ts');

const dir = 'public/assets/hero/moves/hero_base';
const doSnap = q.get('nosnap') !== '1';
const doPin = q.get('nopin') !== '1';
const DEG = 180 / Math.PI;

const boneIndex = (move, short) => move.bones.findIndex((b) => b.replace(/^mixamorig:?/, '') === short);
const getQ = (frame, idx, out = new Q4()) => out.fromArray(frame, 3 + idx * 4);
const setQ = (frame, idx, quat) => {
  const o = 3 + idx * 4;
  frame[o] = +quat.x.toFixed(5);
  frame[o + 1] = +quat.y.toFixed(5);
  frame[o + 2] = +quat.z.toFixed(5);
  frame[o + 3] = +quat.w.toFixed(5);
};
const angleDeg = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * DEG;
const smoothstep = (u) => u * u * (3 - 2 * u);

// Find a bone on the rig's skeleton by short name.
const rigBone = (short) => {
  let found = null;
  rig.root.traverse((o) => {
    if (!found && o.isBone && o.name.replace(/^mixamorig:?/, '') === short) found = o;
  });
  return found;
};

const legs = ['Left', 'Right'].map((side) => ({
  side,
  up: rigBone(`${side}UpLeg`),
  leg: rigBone(`${side}Leg`),
  foot: rigBone(`${side}Foot`),
  toe: rigBone(`${side}ToeBase`),
  ik: new Limb(rigBone(`${side}UpLeg`), rigBone(`${side}Leg`), rigBone(`${side}Foot`)),
}));

const out = [];
for (const name of q.get('moves').split(',')) {
  const file = name.replace(/ /g, '_');
  const move = await (await fetch(`/assets/hero/moves/hero_base/${file}.json`, { cache: 'no-store' })).json();
  const nFrames = move.frames.length;
  let snapsFixed = 0;
  let pinIntervals = 0;

  // 1. Smooth abrupt single-frame snaps (where planted() toggled in poseRig.ts) over a small window.
  if (doSnap) {
    // [shortBone, thresholdDeg, halfWindow, onlyIsolatedSpike]
    const targets = [
      ['LeftToeBase', 15, 4, false],
      ['RightToeBase', 15, 4, false],
      ['LeftFoot', 18, 3, false],
      ['RightFoot', 18, 3, false],
      ['LeftUpLeg', 10, 2, true],
      ['RightUpLeg', 10, 2, true],
      ['LeftLeg', 14, 2, true],
      ['RightLeg', 14, 2, true],
    ];
    for (const [short, thresh, half, isolated] of targets) {
      const idx = boneIndex(move, short);
      if (idx < 0) continue;
      const qa = new Q4();
      const qb = new Q4();
      const deltas = new Array(nFrames).fill(0);
      for (let i = 1; i < nFrames; i++) {
        getQ(move.frames[i - 1], idx, qa);
        getQ(move.frames[i], idx, qb);
        deltas[i] = angleDeg(qa, qb);
      }
      const spikes = [];
      for (let i = 1; i < nFrames; i++) {
        if (deltas[i] <= thresh) continue;
        if (isolated) {
          const prev = i > 1 ? deltas[i - 1] : 0;
          const next = i + 1 < nFrames ? deltas[i + 1] : 0;
          if (deltas[i] < 2.5 * Math.max(prev, next, 1)) continue;
        }
        spikes.push(i);
      }
      // Merge nearby spikes into contiguous windows so overlapping eases do not fight.
      const windows = [];
      for (const s of spikes) {
        const lo = Math.max(0, s - half);
        const hi = Math.min(nFrames - 1, s + half);
        if (windows.length && lo <= windows[windows.length - 1][1]) {
          windows[windows.length - 1][1] = hi;
        } else {
          windows.push([lo, hi]);
        }
      }
      for (const [lo, hi] of windows) {
        getQ(move.frames[lo], idx, qa);
        getQ(move.frames[hi], idx, qb);
        const qt = new Q4();
        for (let k = lo + 1; k < hi; k++) {
          const u = smoothstep((k - lo) / (hi - lo));
          qt.copy(qa).slerp(qb, u);
          setQ(move.frames[k], idx, qt);
        }
        snapsFixed++;
      }
    }
  }

  // 2. Pin planted feet with two-bone leg IK so weight-bearing feet do not slide on the ground.
  if (doPin) {
    const dtRatio = 60 / move.fps;
    const speedLimit = 0.006 * dtRatio; // matches move-quality.js 0.6 cm per 60 Hz frame
    const toePos = legs.map(() => []);
    const anklePos = legs.map(() => []);
    const footWorldQ = legs.map(() => []);
    const toeWorldQ = legs.map(() => []);

    for (let i = 0; i < nFrames; i++) {
      rig.putFrame(move.bones, move.frames[i]);
      rig.root.updateMatrixWorld(true);
      for (let k = 0; k < 2; k++) {
        toePos[k].push(legs[k].toe.getWorldPosition(new V3()));
        anklePos[k].push(legs[k].foot.getWorldPosition(new V3()));
        footWorldQ[k].push(legs[k].foot.getWorldQuaternion(new Q4()));
        toeWorldQ[k].push(legs[k].toe.getWorldQuaternion(new Q4()));
      }
    }

    // Detect planted intervals for each foot.
    const intervals = [[], []];
    for (let k = 0; k < 2; k++) {
      const planted = new Array(nFrames).fill(false);
      for (let i = 0; i < nFrames; i++) {
        const p = toePos[k][i];
        const moved = i > 0 ? p.distanceTo(toePos[k][i - 1]) : 0;
        if (p.y < 0.06 && moved < speedLimit) planted[i] = true;
      }
      let i = 0;
      while (i < nFrames) {
        if (!planted[i]) { i++; continue; }
        let j = i;
        while (j + 1 < nFrames && planted[j + 1]) j++;
        if (j - i + 1 >= 4) {
          // Measure drift in this interval; only pin if it actually slides (> 1.5 cm).
          let maxDrift = 0;
          const p0 = toePos[k][i];
          for (let m = i; m <= j; m++) {
            const d = Math.hypot(toePos[k][m].x - p0.x, toePos[k][m].z - p0.z);
            if (d > maxDrift) maxDrift = d;
          }
          if (maxDrift > 0.015) {
            // Preserve exact boundary poses: anchor to frame 0 if planted at start, else last frame if planted at end, else midpoint.
            const anchorIdx = i === 0 ? 0 : j === nFrames - 1 ? nFrames - 1 : Math.round((i + j) / 2);
            intervals[k].push({ lo: i, hi: j, anchor: toePos[k][anchorIdx].clone() });
            pinIntervals++;
          }
        }
        i = j + 1;
      }
    }

    // Apply leg IK per frame for any active planted interval, easing smoothly at non-boundary ends.
    const easeN = 4;
    const boneIdx = legs.map((l) => ({
      up: boneIndex(move, `${l.side}UpLeg`),
      leg: boneIndex(move, `${l.side}Leg`),
      foot: boneIndex(move, `${l.side}Foot`),
      toe: boneIndex(move, `${l.side}ToeBase`),
    }));

    for (let i = 0; i < nFrames; i++) {
      const active = [];
      for (let k = 0; k < 2; k++) {
        const iv = intervals[k].find((v) => i >= v.lo && i <= v.hi);
        if (!iv) continue;
        let w = 1;
        if (iv.lo > 0 && i - iv.lo < easeN) w = Math.min(w, smoothstep((i - iv.lo) / easeN));
        if (iv.hi < nFrames - 1 && iv.hi - i < easeN) w = Math.min(w, smoothstep((iv.hi - i) / easeN));
        if (w > 1e-4) active.push({ k, iv, w });
      }
      if (!active.length) continue;

      rig.putFrame(move.bones, move.frames[i]);
      rig.root.updateMatrixWorld(true);
      for (const { k, iv, w } of active) {
        const dx = (iv.anchor.x - toePos[k][i].x) * w;
        const dz = (iv.anchor.z - toePos[k][i].z) * w;
        const target = anklePos[k][i].clone();
        target.x += dx;
        target.z += dz;
        legs[k].ik.reach(target, 1);
        setBoneWorldQuaternion(legs[k].foot, footWorldQ[k][i]);
        setBoneWorldQuaternion(legs[k].toe, toeWorldQ[k][i]);

        const bi = boneIdx[k];
        if (bi.up >= 0) setQ(move.frames[i], bi.up, legs[k].up.quaternion);
        if (bi.leg >= 0) setQ(move.frames[i], bi.leg, legs[k].leg.quaternion);
        if (bi.foot >= 0) setQ(move.frames[i], bi.foot, legs[k].foot.quaternion);
        if (bi.toe >= 0) setQ(move.frames[i], bi.toe, legs[k].toe.quaternion);
      }
    }
  }

  out.push(`${name}: snaps smoothed=${snapsFixed}, foot intervals pinned=${pinIntervals}`);
  if (q.get('save') === '1') saves[`${dir}/${file}.json`] = JSON.stringify(move);
}
return out.join('\n');
