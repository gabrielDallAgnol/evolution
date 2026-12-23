// His small acts made from curves (scripts/motion/acts.js), fitted to what his body does, and baked (docs/acts.md):
//   npm run play -- "?pose&body=hero_base&acts=stretch" run=scripts/runs/author-acts.js size=160x100     (to look at the numbers)
//   ... "&save=1"    writes public/assets/hero/moves/hero_base/<act>.json and its line in index.json
// Each frame: the channels put on the way he stands; the hips stood so that his weight is where the act has it and the
// legs reach; then **fitted**: neck, back, each arm and each leg taken back toward standing by the least that brings
// every joint of it under the act's cap, the share eased in time so that nothing snaps. What was taken back is printed.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__, rig = P.rig;
const q = new URLSearchParams(location.search);
const { ACTS } = await import('/scripts/motion/acts.js?' + Math.random());
const { clonePose, SEARCH_AXES } = await import('/src/game/labs/poseRig.ts');
const V3 = rig.root.position.constructor, Q4 = rig.root.quaternion.constructor;
const D = Math.PI / 180, FPS = 30, SIDES = ['Left', 'Right'], OUT = [1, -1];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const dir = '/assets/hero/moves/hero_base';
const idle = await (await fetch(`${dir}/idle_upright.json`)).json();
rig.ranges = 'person';
rig.cap = 1;

// ----- How he stands: the act begins and ends there -----
rig.putFrame(idle.bones, idle.frames[0]);
const base = rig.readPose();
rig.solve(base);
const bones = idle.bones;
const readBones = () => {
  const h = rig.bone('Hips').position;
  return [h.x, h.y, h.z, ...bones.flatMap((b) => { const o = rig.bone(b.replace(/^mixamorig:?/, '')); return o ? o.quaternion.toArray() : [0, 0, 0, 1]; })];
};
const chestQ = () => rig.bone('Spine2').getWorldQuaternion(new Q4());
const L = [0, 1].map((k) => [rig.arms[k].l1, rig.arms[k].l2]);
const legLong = [0, 1].map((k) => rig.legs[k].l1 + rig.legs[k].l2);
/** An arm as he stands, said as a channel says it: the upper arm's way from hanging (out, ahead) and the elbow's bend. */
const armOf = (k) => {
  const back = chestQ().invert();
  const [s, e, w] = ['Arm', 'ForeArm', 'Hand'].map((b) => rig.at(SIDES[k] + b));
  const u = w.clone().sub(s).normalize().applyQuaternion(back);
  const a = Math.acos(clamp(-u.y, -1, 1)) / D, f = Math.hypot(u.x, u.z) || 1;
  const bend = 180 - e.clone().sub(s).negate().angleTo(w.clone().sub(e)) / D;
  return [(a * u.x * OUT[k]) / f, (a * u.z) / f, Math.abs(180 - bend) < 90 ? 180 - bend : bend];
};
const baseArm = [armOf(0), armOf(1)];
for (const a of baseArm) a[2] = Math.min(a[2], 180 - a[2]) || a[2];
const baseHip = base.hips.y;
const hipJoint = (k) => rig.at(`${SIDES[k]}UpLeg`);
const baseLeg = [0, 1].map((k) => hipJoint(k).distanceTo(rig.at(`${SIDES[k]}Foot`)) / legLong[k]);
const baseCom = rig.measure(base).com.clone();

// ----- Curves -----
/** Keys to a curve with no corners: slopes as a person's (none at a turn), never past a key; then smoothed over a few frames. */
const curve = (keys, get = (v) => v) => {
  const T = keys.map((k) => k[0]), Y = keys.map((k) => get(k[1])), n = T.length;
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (T[i + 1] - T[i]));
  for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) { const a = T[i] - T[i - 1], b = T[i + 1] - T[i], w1 = 2 * b + a, w2 = b + 2 * a; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
  return (t) => {
    if (t <= T[0]) return Y[0];
    if (t >= T[n - 1]) return Y[n - 1];
    let i = 0; while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * Y[i] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * Y[i + 1] + (u3 - u2) * h * m[i + 1];
  };
};
const smooth = (row, sigma) => {
  const r = Math.ceil(sigma * 3), w = [];
  for (let i = -r; i <= r; i++) w.push(Math.exp(-(i * i) / (2 * sigma * sigma)));
  return row.map((_, i) => { let s = 0, sum = 0; for (let j = -r; j <= r; j++) { const v = row[clamp(i + j, 0, row.length - 1)]; s += v * w[j + r]; sum += w[j + r]; } return s / sum; });
};
const SINGLE = ['lean', 'side', 'twist', 'curl', 'sideCurl', 'nod', 'tilt', 'turn', 'weight', 'dip', 'heelL', 'heelR', 'shrugL', 'shrugR', 'foreL', 'foreR', 'swivelL', 'swivelR', 'rollL', 'rollR', 'flexL', 'flexR', 'fistL', 'fistR', 'eyes'];
const sampled = (act, count, blur) => {
  const c = {};
  const row = (f) => smooth(Array.from({ length: count }, (_, i) => f(i / FPS)), blur);
  for (const n of SINGLE) c[n] = act[n] ? row(curve(act[n])) : new Array(count).fill(0);
  for (const [k, n] of [[0, 'armL'], [1, 'armR']]) c[n] = [0, 1, 2].map((j) => (act[n] ? row(curve(act[n], (v) => (v ?? baseArm[k])[j])) : new Array(count).fill(baseArm[k][j])));
  c.touch = [act.touchL, act.touchR].map((list) => (list ?? []).map((one) => ({
    ...one,
    // How much of the hand is where the touch has it, and how far along the part it is (a hand may slide).
    share: row(curve([[one.from - (one.in ?? 0.45), 0], [one.from, 1], [one.to, 1], [one.to + (one.out ?? 0.4), 0]])),
    // The hand is turned for the place before it gets there, and keeps that turn until it is away.
    turned: row(curve([[one.from - (one.in ?? 0.45) - 0.12, 0], [one.from - 0.18, 1], [one.to + 0.14, 1], [one.to + (one.out ?? 0.4) + 0.14, 0]])),
    alongs: Array.isArray(one.along) ? row(curve(one.along)) : null,
  })));
  c.ahead = weightAhead(c, count);
  return c;
};

/**
 * How far ahead his weight must be, for each frame. With the heels up only the front of each sole is on the ground
 * (PoseRig.measure brings its back edge forward over the first 10 degrees), so the weight has to be over the toes, and to be
 * there before the heels leave: the most wanted within a third of a second of each frame, then smoothed.
 */
const TOES = 0.17, SPARE = 0.02, BEFORE = 10;
const weightAhead = (c, count) => {
  const need = Array.from({ length: count }, (_, i) => Math.min(...[0, 1].map((k) => {
    const [, , back] = rig.sole[k], heel = c[k ? 'heelR' : 'heelL'][i] * D;
    const edge = back + (rig.toeFrom[k].z - 0.02 - back) * clamp(heel / TOES, 0, 1);
    return base.foot[k].z + edge * Math.cos(base.footTurn[k]) + SPARE;
  })));
  const wide = need.map((_, i) => Math.max(baseCom.z, ...need.slice(Math.max(0, i - BEFORE), i + BEFORE + 1)));
  return smooth(wide, BEFORE / 3);
};

// ----- A frame -----
/** `share` of each group's way from standing that is kept: { neck, back, armL, armR, legs }. */
const poseAt = (c, i, share) => {
  const p = clonePose(base);
  const B = share.back * D, N = share.neck * D;
  p.lean += c.lean[i] * B; p.side += c.side[i] * B; p.twist += c.twist[i] * B; p.curl += c.curl[i] * B; p.sideCurl = (p.sideCurl ?? 0) + c.sideCurl[i] * B;
  p.nod += c.nod[i] * N; p.tilt += c.tilt[i] * N; p.turn += c.turn[i] * N;
  p.collar = (p.collar ?? [new V3(), new V3()]).map((v, k) => {
    const s = share[k ? 'armR' : 'armL'];
    const lift = c[k ? 'shrugR' : 'shrugL'][i] * D * s, fore = c[k ? 'foreR' : 'foreL'][i] * D * s;
    // In the chest's frame: lifted about the line ahead, brought forward about the upright.
    return v.clone().add(new V3(0, -fore * OUT[k], lift * OUT[k]));
  });
  p.heel = [c.heelL[i] * D * share.legs, c.heelR[i] * D * share.legs];
  p.rests = null; p.rests = [['Hips', 'LeftUpLeg'], ['Hips', 'RightUpLeg']];
  // The arms are put on last; for now as he stands, in the chest's frame.
  p.aim = [false, false]; p.hang = [false, false]; p.pinned = false;
  // The hips: his weight where the act has it, and no leg longer than it is standing.
  const mids = [0, 1].map((k) => p.foot[k].x), wantX = baseCom.x + (c.weight[i] * share.legs * (mids[0] - mids[1])) / 2;
  const onToes = Math.max(p.heel[0], p.heel[1]) > 0.02 ? Math.min(1, Math.min(p.heel[0], p.heel[1]) / (12 * D)) : 0;
  for (let n = 0; n < 5; n++) {
    arms(p, c, i, share);
    rig.solve(p);
    const com = rig.measure(p).com;
    p.hips.x += (wantX - com.x) * 0.9;
    p.hips.z += (c.ahead[i] - com.z) * 0.9;
    rig.solve(p);
    let low = Infinity;
    for (let k = 0; k < 2; k++) {
      const h = hipJoint(k), yaw = new Q4().setFromAxisAngle(new V3(0, 1, 0), p.footTurn[k]);
      const lift = yaw.clone().multiply(new Q4().setFromAxisAngle(new V3(1, 0, 0), p.heel[k]));
      const ankle = p.foot[k].clone().add(rig.toeFrom[k].clone().applyQuaternion(yaw)).sub(rig.toeFrom[k].clone().applyQuaternion(lift));
      const far = legLong[k] * Math.max(baseLeg[k], onToes ? 0.994 : 0), flat = Math.hypot(h.x - ankle.x, h.z - ankle.z);
      low = Math.min(low, ankle.y + Math.sqrt(Math.max(0, far * far - flat * flat)) - h.y);
    }
    p.hips.y += low - (c.dip[i] / 100) * share.legs;
  }
  arms(p, c, i, share);
  rig.solve(p);
  hands(p, c, i, share);
  rig.solve(p);
  // A hand laid on him goes with the part it is laid on; one that holds the other elbow is put there last.
  for (const onArm of [false, true]) if (touches(p, c, i, onArm)) rig.solve(p);
  return p;
};
/**
 * The hands laid on him (touchL, touchR). `way` is which way out of the part the skin is that the palm lies on,
 * `fingers` where the fingers point and `facing` where the palm looks (into the part unless given), all as he stands
 * upright, x to his left, y up, z ahead; they turn with the part. `off` is how far the palm is off the skin (cm).
 */
const standQ = {};
const PALM_OFF = 0.016;
/** How far off the skin a hand is aimed as it comes and goes (m): it lands, and is not slid in through him. */
const CLEAR = 0.07;
const partTurn = (name) => rig.bone(name).getWorldQuaternion(new Q4()).multiply(standQ[name].clone().invert());
const touches = (p, c, i, onArm) => {
  let any = false;
  for (let k = 0; k < 2; k++)
    for (const one of c.touch?.[k] ?? []) {
      const w = one.share[i];
      if ((w <= 0.001 && one.turned[i] <= 0.001) || !!one.joint !== onArm) continue;
      const name = one.joint ?? one.on;
      const turn = one.joint ? partTurn('Spine2') : partTurn(name);
      const way = new V3(...one.way).normalize().applyQuaternion(turn);
      const skin = one.joint ? rig.at(name).lerp(rig.at(name.replace('ForeArm', 'Hand')), one.along ?? 0) : rig.onSurface(name, one.alongs ? one.alongs[i] : one.along, way);
      const at = skin.addScaledVector(way, (one.off ?? 0) / 100 + (one.joint ? 0 : PALM_OFF) + (one.clear ?? CLEAR) * (1 - w));
      const n = one.facing ? new V3(...one.facing).normalize().applyQuaternion(turn) : way.clone().negate();
      const f = new V3(...one.fingers).applyQuaternion(turn); f.addScaledVector(n, -f.dot(n)).normalize();
      const now = rig.palm(k), a = frameOf(now.fingers, now.facing), b = frameOf(f, n);
      // Turned from there by what his wrist asked for (settle): about the palm's own line, then rocked two ways.
      const [yaw, tip, rock] = one.fit ?? [0, 0, 0];
      b.multiply(new Q4().setFromAxisAngle(new V3(0, 1, 0), yaw * D)).multiply(new Q4().setFromAxisAngle(new V3(1, 0, 0), tip * D)).multiply(new Q4().setFromAxisAngle(new V3(0, 0, 1), rock * D));
      const q = a.slerp(b, Math.max(w, one.turned[i]));
      p.aim[k] = true;
      p.palmAt[k].copy(now.at).lerp(at, w);
      p.palmF[k].set(1, 0, 0).applyQuaternion(q); p.palmN[k].set(0, 1, 0).applyQuaternion(q);
      any = true;
      if (one.elbow) p.elbow[k].lerp(new V3(...one.elbow).normalize(), w).normalize();
    }
  return any;
};
/**
 * A place on him says where a hand is, not how his arm gets there. For each touch: the elbow's way and the hand's turn
 * that keep the arm furthest inside its limits and out of his body, over the whole touch, changing the hand as asked by
 * the least; then the arm's own keys are made to arrive there and to leave from there, so that the hand is not dragged.
 */
const WHOLE = { neck: 1, back: 1, armL: 1, armR: 1, legs: 1 };
const settle = (act, c, count, cap, blur) => {
  const all = [0, 1].flatMap((k) => c.touch[k].map((one) => ({ k, one }))).sort((a, b) => !!a.one.joint - !!b.one.joint);
  for (const { k, one } of all) {
    const side = SIDES[k].toLowerCase(), mine = new RegExp(`${side} (shoulder|elbow|wrist)`), frames = [0, 0.25, 0.5, 0.75, 1].map((u) => Math.round((one.from + (one.to - one.from) * u) * FPS));
    const mid = frames[2], wasShare = one.share;
    one.share = wasShare.map((v, i) => (i >= frames[0] && i <= frames[4] ? 1 : v));
    poseAt(c, mid, WHOLE);
    const line = rig.at(`${SIDES[k]}Hand`).sub(rig.at(`${SIDES[k]}Arm`)).applyQuaternion(chestQ().invert()).normalize();
    const first = new V3(OUT[k], 0, 0); first.addScaledVector(line, -first.dot(line)).normalize();
    const want = one.elbow && new V3(...one.elbow).normalize();
    const put = (x) => { one.fit = x.slice(1); one.elbow = first.clone().applyAxisAngle(line, x[0] * D).toArray(); };
    const cost = (x) => {
      put(x);
      let worst = 0;
      for (const i of frames) {
        const p = poseAt(c, i, WHOLE), on = restsAt(c, i);
        p.rests = p.rests.map((r, j) => [...r, ...on[j]]);
        const r = rig.measure(p);
        let v = 0;
        for (const j of r.joints) if (mine.test(j.name)) v += 4 * Math.max(0, j.used - cap + 0.06) + 0.15 * j.used * j.used;
        for (const b of r.broken) if (b.rule === 'inside' && b.text.includes(side)) v += 1.5 * b.excess;
        v += rig.palm(k).at.distanceTo(p.palmAt[k]) * 40;
        worst = Math.max(worst, v);
      }
      return worst + (want ? 0.5 * want.angleTo(new V3(...one.elbow)) : 0) + Math.abs(x[1]) * 0.004 + (Math.abs(x[2]) + Math.abs(x[3])) * 0.006;
    };
    // From the four best of many starts, so that a poor hollow near the first is not where it ends.
    const starts = [];
    for (let a = 0; a < 360; a += 30) for (const yaw of [-45, 0, 45]) { const x = [a, yaw, 0, 0]; starts.push([cost(x), x]); }
    let best = null;
    for (let one of starts.sort((a, b) => a[0] - b[0]).slice(0, 4)) {
      for (const step of [30, 15, 7])
        for (let round = 0; round < 3; round++) {
          let moved = false;
          for (let j = 0; j < 4; j++) for (const sign of [-1, 1]) {
            const x = one[1].slice(); x[j] += sign * step;
            if (j && Math.abs(x[j]) > (j === 1 ? 75 : 40)) continue;
            const v = cost(x);
            if (v < one[0] - 1e-4) { one = [v, x]; moved = true; }
          }
          if (!moved) break;
        }
      if (!best || one[0] < best[0]) best = one;
    }
    put(best[1]);
    const why = frames.flatMap((i) => { const p = poseAt(c, i, WHOLE), on = restsAt(c, i); p.rests = p.rests.map((r, j) => [...r, ...on[j]]); const r = rig.measure(p); return [...r.joints.filter((j) => mine.test(j.name) && j.used > cap).map((j) => `${j.name} ${Math.round(j.used * 100)}%`), ...r.broken.filter((b) => b.text.includes(side)).map((b) => b.text)].map((t) => `${(i / FPS).toFixed(1)} ${t}`); });
    // The arm there, said as a channel says it, in place of the act's own keys while the hand is laid on him.
    const name = k ? 'armR' : 'armL', keys = act[name].filter(([t]) => t < one.from - 0.02 || t > one.to + 0.02), before = keys.filter(([t]) => t < one.from).at(-1), after = keys.find(([t]) => t > one.to);
    // (Only where it lands and where it leaves: in between the touch alone says where the hand is.)
    const land = (poseAt(c, frames[0], WHOLE), armThere(k, before?.[1] ?? baseArm[k])), leave = (poseAt(c, frames[4], WHOLE), armThere(k, after?.[1] ?? baseArm[k]));
    const there = [[one.from, land], [one.from + 0.2, land], [one.to - 0.2, leave], [one.to, leave]];
    act[name] = [...keys, ...there].sort((a, b) => a[0] - b[0]);
    one.share = wasShare;
    const row = (j) => smooth(Array.from({ length: count }, (_, i) => curve(act[name], (v) => (v ?? baseArm[k])[j])(i / FPS)), blur);
    c[name] = [0, 1, 2].map(row);
    said.push(`  ${side} hand on ${one.on ?? one.joint}: cost ${best[0].toFixed(2)}, elbow ${best[1][0]}, hand turned ${best[1].slice(1).join(' ')}; the arm there [${land.map((v) => Math.round(v))}] and [${leave.map((v) => Math.round(v))}]${why.length ? `\n    still: ${why.slice(0, 5).join(' | ')}` : ''}`);
  }
};
const armThere = (k, near) => {
  const back = chestQ().invert(), [s, e, w] = ['Arm', 'ForeArm', 'Hand'].map((b) => rig.at(SIDES[k] + b));
  const u = w.clone().sub(s).normalize().applyQuaternion(back), a = Math.acos(clamp(-u.y, -1, 1)) / D, f = Math.hypot(u.x, u.z) || 1;
  const bend = 180 - s.clone().sub(e).angleTo(w.clone().sub(e)) / D, x = (u.x * OUT[k]) / f, z = u.z / f;
  // (The same way can be said two ways round; the one nearer the key before it.)
  return [[a * x, a * z, bend], [-(360 - a) * x, -(360 - a) * z, bend]].sort((p, r) => Math.hypot(p[0] - near[0], p[1] - near[1]) - Math.hypot(r[0] - near[0], r[1] - near[1]))[0];
};
const M4 = rig.root.matrixWorld.constructor;
const frameOf = (f, n) => { const x = f.clone().normalize(), y = n.clone().addScaledVector(x, -n.dot(x)).normalize(); return new Q4().setFromRotationMatrix(new M4().makeBasis(x, y, new V3().crossVectors(x, y))); };
/** What a hand may lie against (2 cm of give) while it is laid on him: the part and those it runs into. */
const BESIDE = { Neck: ['Neck', 'Head', 'Spine2'], Head: ['Head', 'Neck'], Hips: ['Hips', 'Spine', 'LeftUpLeg', 'RightUpLeg'], Spine: ['Spine', 'Spine1', 'Hips'], Spine1: ['Spine', 'Spine1', 'Spine2'], Spine2: ['Spine1', 'Spine2', 'Neck'] };
const restsAt = (c, i) => [0, 1].map((k) => c.touch[k].filter((one) => one.share[i] > 0.05).flatMap((one) => (one.on ? BESIDE[one.on] ?? [one.on] : ['Spine1', 'Spine2'])));
/** The way an arm lies from its shoulder, in the chest's frame, for a channel's [out, ahead]. */
const wayOf = (k, out, ahead) => {
  const turn = Math.hypot(out, ahead) * D, f = turn > 1e-6 ? Math.sin(turn) / Math.hypot(out, ahead) : 0;
  return new V3(out * f * OUT[k], -Math.cos(turn), ahead * f);
};
/** The elbow where it falls by itself: behind with the arm down, below and out with it ahead, out and ahead overhead. */
const ownElbow = (k, out, ahead, way, swivel) => {
  const up = clamp((Math.hypot(out, ahead) - 60) / 90, 0, 1), low = clamp(Math.hypot(out, ahead) / 60, 0, 1);
  const own = base.elbow[k].clone().lerp(new V3(0.6 * OUT[k], -0.7, -0.4), low).lerp(new V3(1 * OUT[k], 0.1, 0.25), up).normalize();
  return own.applyQuaternion(new Q4().setFromAxisAngle(way, swivel * D * OUT[k]));
};
/**
 * The elbows through the whole act. Taken frame by frame, an elbow whose way comes near the arm's own line (out, with the
 * arm straight out to the side) has no way to point, and the arm spun 17 to 55 degrees in a frame as it went by. So its
 * angle round the arm is followed through time, from a mark that goes along with the arm without turning about it, and
 * smoothed, each moment counting by how plainly the elbow has a way then.
 */
const ELBOW_EASE = 5;
const elbows = (c, count) => {
  c.elbow = [0, 1].map((k) => {
    const a = c[k ? 'armR' : 'armL'], sw = c[k ? 'swivelR' : 'swivelL'], ways = [], marks = [];
    for (let i = 0; i < count; i++) {
      const way = wayOf(k, a[0][i], a[1][i]);
      const mark = i ? marks[i - 1].clone().applyQuaternion(new Q4().setFromUnitVectors(ways[i - 1], way)) : new V3(0, 0, -1);
      marks.push(mark.addScaledVector(way, -mark.dot(way)).normalize()); ways.push(way);
    }
    const whole = 2 * Math.PI, nearest = (angle, to) => angle + Math.round((to - angle) / whole) * whole;
    /** An elbow's angle through the act, and how plain it is at each moment, smoothed by that. */
    const follow = (elbowAt) => {
      const angles = [], plain = [];
      for (let i = 0; i < count; i++) {
        const e = elbowAt(i).clone(); e.addScaledVector(ways[i], -e.dot(ways[i]));
        const angle = Math.atan2(new V3().crossVectors(marks[i], e).dot(ways[i]), e.dot(marks[i]));
        angles.push(i ? nearest(angle, angles[i - 1]) : angle); plain.push(Math.max(1e-4, e.lengthSq() ** 2));
      }
      const top = smooth(angles.map((v, i) => v * plain[i]), ELBOW_EASE), under = smooth(plain, ELBOW_EASE);
      return top.map((v, i) => v / under[i]);
    };
    let round = follow((i) => ownElbow(k, a[0][i], a[1][i], ways[i], sw[i]));
    // To where a hand laid on him has it, by the shorter way round, begun before the hand is there.
    for (const one of c.touch[k]) {
      const there = follow(() => new V3(...one.elbow).normalize()), mid = Math.round(((one.from + one.to) / 2) * FPS);
      const share = smooth(one.turned, ELBOW_EASE);
      const off = nearest(there[mid], round[mid]) - there[mid];
      round = round.map((v, i) => v + (there[i] + off - v) * share[i]);
    }
    return marks.map((m, i) => m.clone().applyAxisAngle(ways[i], round[i]));
  });
};
/** The arms, from the chest: the line from shoulder to wrist, as long as the elbow's bend leaves it. */
const arms = (p, c, i, share) => {
  rig.solve(p);
  const cq = chestQ(), chest = rig.bone('Spine2');
  for (let k = 0; k < 2; k++) {
    const s = share[k ? 'armR' : 'armL'], a = c[k ? 'armR' : 'armL'];
    const [out, ahead, bend] = [0, 1, 2].map((j) => baseArm[k][j] + (a[j][i] - baseArm[k][j]) * s);
    const way = wayOf(k, out, ahead);
    const [l1, l2] = L[k], reach = Math.sqrt(l1 * l1 + l2 * l2 + 2 * l1 * l2 * Math.cos(Math.max(3, bend) * D));
    const at = rig.at(`${SIDES[k]}Arm`).add(way.clone().multiplyScalar(reach).applyQuaternion(cq));
    p.hand[k].copy(chest.worldToLocal(at));
    p.elbow[k].copy(c.elbow ? c.elbow[k][i] : ownElbow(k, out, ahead, way, c[k ? 'swivelR' : 'swivelL'][i] * s));
  }
};
/** The hands: from how each lies at the end of its forearm, turned over and bent; and the fingers. */
const natural = [0, 1].map((k) => ({ roll: 0 }));
const hands = (p, c, i, share) => {
  for (let k = 0; k < 2; k++) {
    const s = share[k ? 'armR' : 'armL'];
    const palm = rig.palm(k), wrist = rig.at(`${SIDES[k]}Hand`);
    const line = wrist.clone().sub(rig.at(`${SIDES[k]}ForeArm`)).normalize();
    const over = new Q4().setFromAxisAngle(line, (natural[k].roll + c[k ? 'rollR' : 'rollL'][i] * D * s) * OUT[k]);
    const f = palm.fingers.clone().applyQuaternion(over), n = palm.facing.clone().applyQuaternion(over);
    const hinge = new V3().crossVectors(f, n).normalize();
    const bend = new Q4().setFromAxisAngle(hinge, c[k ? 'flexR' : 'flexL'][i] * D * s);
    f.applyQuaternion(bend); n.applyQuaternion(bend);
    const at = palm.at.clone().sub(wrist).applyQuaternion(over).applyQuaternion(bend).add(wrist);
    p.aim[k] = true;
    p.palmAt[k].copy(at); p.palmF[k].copy(f); p.palmN[k].copy(n);
    const fist = c[k ? 'fistR' : 'fistL'][i] * s;
    p.fingers[k] = base.fingers[k].map((x, j) => (fist >= 0 ? x + (CLOSED[j] - x) * fist : x * (1 + fist)));
    p.thumbRound[k] = base.thumbRound[k] + (fist > 0 ? (0.7 - base.thumbRound[k]) * fist : 0);
  }
};
const CLOSED = [0.35, 0.5, 0.5, 1.15, 1.4, 0.8, 1.2, 1.45, 0.85, 1.25, 1.45, 0.85, 1.25, 1.4, 0.8];
// How the hand is turned on its forearm as he stands (the solver's own is a hand with no roll).
rig.solve(base);
for (const n of ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head']) standQ[n] = rig.bone(n).getWorldQuaternion(new Q4());
{
  const was = base.palmN.map((v) => v.clone());
  const flat = sampled({}, 1, 1), all = { neck: 1, back: 1, armL: 1, armR: 1, legs: 1 };
  for (let k = 0; k < 2; k++) {
    let best = [Infinity, 0];
    for (let a = -180; a < 180; a += 4) { natural[k].roll = a * D; poseAt(flat, 0, all); const e = rig.palm(k).facing.angleTo(was[k]); if (e < best[0]) best = [e, a]; }
    natural[k].roll = best[1] * D;
  }
}
if (q.has('probe')) {
  const flat = sampled({}, 1, 1); poseAt(flat, 0, { neck: 1, back: 1, armL: 1, armR: 1, legs: 1 });
  const now = ['Hips', 'Head', 'LeftHand', 'RightHand', 'LeftForeArm', 'LeftFoot', 'RightFoot', 'LeftHandMiddle3'].map((b) => [b, rig.at(b)]);
  rig.putFrame(idle.bones, idle.frames[0]);
  return JSON.stringify({ baseArm, roll: natural.map((n) => n.roll / D), baseLeg, off: now.map(([b, v]) => [b, +(v.distanceTo(rig.at(b)) * 100).toFixed(2)]) });
}

const said = [];
const GROUPS = { neck: /neck/, back: /back/, armL: /left (shoulder|elbow|wrist)/, armR: /right (shoulder|elbow|wrist)/, legs: /(hip|knee|ankle)/ };
const index = await (await fetch(`${dir}/index.json`, { cache: 'no-store' })).json();
for (const name of (q.get('acts') ?? Object.keys(ACTS).join(',')).split(',')) {
  const act = { ...ACTS[name] }, cap = act.cap ?? 0.8, count = Math.round(act.seconds * FPS) + 1;
  const c = sampled(act, count, act.blur ?? 2);
  settle(act, c, count, cap, act.blur ?? 2);
  elbows(c, count);
  const laid = { armL: (i) => c.touch[0].some((one) => one.turned[i] > 0.4), armR: (i) => c.touch[1].some((one) => one.turned[i] > 0.4) };
  const keep = Object.fromEntries(Object.keys(GROUPS).map((g) => [g, new Array(count).fill(1)]));
  const at = (i) => Object.fromEntries(Object.keys(GROUPS).map((g) => [g, keep[g][i]]));
  const over = (i) => { const r = rig.measure(poseAt(c, i, at(i))); return Object.fromEntries(Object.entries(GROUPS).map(([g, re]) => [g, Math.max(...r.joints.filter((j) => re.test(j.name)).map((j) => j.used))])); };
  const asked = Object.fromEntries(Object.keys(GROUPS).map((g) => [g, 0]));
  for (let round = 0; round < 8; round++) {
    let bad = false;
    const need = Object.fromEntries(Object.keys(GROUPS).map((g) => [g, keep[g].slice()]));
    for (let i = 0; i < count; i++) {
      const o = over(i);
      for (const g in GROUPS) { if (!round) asked[g] = Math.max(asked[g], o[g]); if (o[g] > cap + 0.005 && !laid[g]?.(i)) { bad = true; need[g][i] = keep[g][i] * Math.max(0.6, 1 - (o[g] - cap + 0.02) * 0.8); } }
    }
    if (!bad) break;
    for (const g in GROUPS) {
      // The least over half a second round each frame, then smoothed: the way back is begun before it is wanted.
      const wide = need[g].map((_, i) => Math.min(...need[g].slice(Math.max(0, i - 8), i + 9)));
      keep[g] = smooth(wide, 4);
    }
  }
  const frames = [];
  for (let i = 0; i < count; i++) { poseAt(c, i, at(i)); frames.push(readBones()); }
  // The first and last third of a second are drawn onto the way he stands, bone by bone: what a pose cannot say comes back.
  const still = idle.frames[0], n = 10;
  for (let i = 0; i < count; i++) {
    const u = Math.min(1, Math.min(i, count - 1 - i) / n), w = u * u * (3 - 2 * u);
    if (w === 1) continue;
    for (let j = 0; j < 3; j++) frames[i][j] = still[j] + (frames[i][j] - still[j]) * w;
    for (let b = 0; b < bones.length; b++) new Q4().fromArray(still, 3 + b * 4).slerp(new Q4().fromArray(frames[i], 3 + b * 4), w).toArray(frames[i], 3 + b * 4);
  }
  // One turn, one sign: no bone goes the long way round between two frames.
  for (let i = 1; i < count; i++) for (let b = 0; b < bones.length; b++) { const o = 3 + b * 4; let dot = 0; for (let j = 0; j < 4; j++) dot += frames[i][o + j] * frames[i - 1][o + j]; if (dot < 0) for (let j = 0; j < 4; j++) frames[i][o + j] *= -1; }
  const out = frames.map((r) => r.map((v) => +v.toFixed(5)));
  const b = P.bakeFrom(name, { bones, frames: out, duration: (count - 1) / FPS, speed: 0, cap, loop: false, skip: act.skip ?? [], rests: (t) => restsAt(c, Math.min(count - 1, Math.round(t * FPS))) });
  b.bones = bones; b.frames = out;
  delete b.props;
  if (act.eyes) b.eyes = c.eyes.map((v) => +clamp(v, 0, 1).toFixed(2));
  // How near each hand laid on him came to its place (cm), at the middle of the touch.
  for (const [k, list] of c.touch.entries()) for (const one of list) { const i = Math.round(((one.from + one.to) / 2) * FPS), p = poseAt(c, i, at(i)); said.push(`  ${SIDES[k]} hand on ${one.on ?? one.joint}: ${(rig.palm(k).at.distanceTo(p.palmAt[k]) * 100).toFixed(1)} cm off at ${(i / FPS).toFixed(2)} s`); }
  const k = b.check;
  said.push(`${name}: ${b.duration.toFixed(2)} s; asked ${Object.entries(asked).map(([g, v]) => `${g} ${Math.round(v * 100)}%`).join(', ')}; kept at least ${Object.entries(keep).map(([g, v]) => `${g} ${Math.round(Math.min(...v) * 100)}%`).join(', ')}\n  cap ${cap * 100}%, most ${Math.round(k.mostStress * 100)}% (${k.mostAt}); broken ${k.brokeIn}/${k.frames} ${JSON.stringify(k.byRule)} ${k.first ?? ''}; skin ${k.skinCm} cm`);
  if (k.kinds?.length) said.push('  ' + k.kinds.slice(0, 6).join(' | '));
  if (q.get('save') === '1') {
    const file = `${name.replace(/ /g, '_')}.json`;
    index[name] = { file, duration: +b.duration.toFixed(3), loop: false, speed: 0, cap, framesBroken: k.brokeIn, frames: k.frames, mostStress: k.mostStress, mostAt: k.mostAt, skinCm: k.skinCm, thingCm: 0, thingIn: '', rules: k.byRule, source: 'written: scripts/motion/acts.js' };
    saves[`public${dir}/${file}`] = JSON.stringify(b);
    saves[`public${dir}/index.json`] = JSON.stringify(index, null, 1);
  }
}
return said.join('\n');
