/* Rig trial: a puppet of separate painted parts, posed in code, drawn small, lit by the nearest torch, and scaled up without smoothing. */
(function () {
  'use strict';
  const cv = document.getElementById('cv'), ctx = cv.getContext('2d'), P = window.SPIRE_PARTS, img = {};
  const TAU = Math.PI * 2, rad = d => d * Math.PI / 180;
  /* each bone: its parent, where on the parent's picture it hangs, and its own pivot (fractions of each picture), read off the painted
     pieces. Every piece was painted with a bare rounded stub where the next one joins: the next piece is drawn OVER that stub, with its
     own rounded top on the stub's centre. The weapon arm (_n) uses the arm painted on the side the figure faces. */
  const ART = { uarm_n: 'uarm_f', farm_n: 'farm_f', hand_n: 'hand_f', uarm_f: 'uarm_n', farm_f: 'farm_n', hand_f: 'hand_n' };
  const RIG = {
    front_: {
      hips:    { par: null,      at: [0, 0],       piv: [0.5, 0.5] },
      torso:   { par: 'hips',    at: [0.52, 0.25], piv: [0.52, 0.85] },
      head:    { par: 'torso',   at: [0.52, 0.14], piv: [0.5, 0.9] },
      uarm_n:  { par: 'torso',   at: [0.86, 0.28], piv: [0.3, 0.22] },
      farm_n:  { par: 'uarm_n',  at: [0.68, 0.8],  piv: [0.5, 0.14] },
      hand_n:  { par: 'farm_n',  at: [0.6, 0.88],  piv: [0.35, 0.1] },
      uarm_f:  { par: 'torso',   at: [0.16, 0.31], piv: [0.7, 0.22] },
      farm_f:  { par: 'uarm_f',  at: [0.28, 0.8],  piv: [0.6, 0.14] },
      hand_f:  { par: 'farm_f',  at: [0.6, 0.88],  piv: [0.45, 0.1] },
      thigh_n: { par: 'hips',    at: [0.25, 0.86], piv: [0.5, 0.17] },
      shin_n:  { par: 'thigh_n', at: [0.43, 0.84], piv: [0.5, 0.18] },
      foot_n:  { par: 'shin_n',  at: [0.5, 0.8],   piv: [0.33, 0.3] },
      thigh_f: { par: 'hips',    at: [0.77, 0.86], piv: [0.5, 0.17] },
      shin_f:  { par: 'thigh_f', at: [0.55, 0.84], piv: [0.5, 0.18] },
      foot_f:  { par: 'shin_f',  at: [0.5, 0.8],   piv: [0.33, 0.3] },
    },
    back_: {
      hips:    { par: null,      at: [0, 0],       piv: [0.5, 0.5] },
      torso:   { par: 'hips',    at: [0.5, 0.25],  piv: [0.5, 0.82] },
      head:    { par: 'torso',   at: [0.5, 0.13],  piv: [0.5, 0.9] },
      uarm_n:  { par: 'torso',   at: [0.84, 0.3],  piv: [0.28, 0.2] },
      farm_n:  { par: 'uarm_n',  at: [0.75, 0.82], piv: [0.45, 0.12] },
      hand_n:  { par: 'farm_n',  at: [0.5, 0.88],  piv: [0.5, 0.1] },
      uarm_f:  { par: 'torso',   at: [0.16, 0.3],  piv: [0.72, 0.2] },
      farm_f:  { par: 'uarm_f',  at: [0.3, 0.82],  piv: [0.4, 0.13] },
      hand_f:  { par: 'farm_f',  at: [0.45, 0.88], piv: [0.5, 0.1] },
      thigh_n: { par: 'hips',    at: [0.22, 0.88], piv: [0.5, 0.15] },
      shin_n:  { par: 'thigh_n', at: [0.4, 0.85],  piv: [0.5, 0.18] },
      foot_n:  { par: 'shin_n',  at: [0.5, 0.8],   piv: [0.33, 0.3] },
      thigh_f: { par: 'hips',    at: [0.75, 0.88], piv: [0.5, 0.15] },
      shin_f:  { par: 'thigh_f', at: [0.6, 0.85],  piv: [0.5, 0.18] },
      foot_f:  { par: 'shin_f',  at: [0.5, 0.8],   piv: [0.3, 0.3] },
    },
  };
  const BONES = RIG.front_;
  const pic = (set, k) => set + (ART[k] || k);
  /* back to front. The far arm goes down first, then legs over the hips, the tunic over the belt, the head, and the weapon arm last. */
  const ORDER = {
    front_: ['hips', 'thigh_f', 'shin_f', 'foot_f', 'thigh_n', 'shin_n', 'foot_n', 'torso', 'uarm_f', 'farm_f', 'head', 'uarm_n', 'farm_n'],
    back_: ['hips', 'thigh_f', 'shin_f', 'foot_f', 'thigh_n', 'shin_n', 'foot_n', 'uarm_f', 'uarm_n', 'torso', 'farm_f', 'head', 'farm_n'],
  };
  const H = { x: 0, y: 60, vx: 0, vy: 0, back: false, flip: false, walk: 0, stance: 'sword', px: true, bones: false, t: 0,
    atk: null, combo: 0, queued: false, dash: 0, dashCd: 0, dx: 1, dy: 0, stop: 0, step: 0, trail: [], ghosts: [] };
  const DUMMY = { x: 90, y: 40, a: 0, va: 0, flash: 0 };
  const LIGHTS = [{ x: -150, y: -90, c: [255, 150, 60] }, { x: 190, y: 60, c: [70, 220, 200] }, { x: -40, y: 260, c: [255, 150, 60] }, { x: 330, y: -210, c: [255, 150, 60] }];
  const parts = [];
  const spark = (x, y, n, col, v, up) => { for (let i = 0; i < n; i++) { const an = Math.random() * TAU, sp = v * (0.3 + Math.random()); parts.push({ x, y, z: 0, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp * 0.6, vz: (up || 40) * (0.4 + Math.random()), l: 0.25 + Math.random() * 0.3, col }); } };
  const ease = u => u * u * (3 - 2 * u), clamp01 = u => (u < 0 ? 0 : u > 1 ? 1 : u), lerp = (a, b, u) => a + (b - a) * u;

  /* three blows in a row. Each: wind back, cut through fast, overshoot, settle. Angles for the weapon arm, the body's turn and lean. */
  const BLOWS = [
    { t: 0.36, wind: 0.11, cut: 0.07, from: [-150, -30, 135], to: [-50, -15, 185], twist: 14, lunge: 12 },
    { t: 0.36, wind: 0.09, cut: 0.07, from: [30, -20, 190], to: [-120, -20, 160], twist: 10, lunge: 12 },
    { t: 0.52, wind: 0.17, cut: 0.07, from: [-170, -40, 130], to: [-30, -10, 175], twist: 20, lunge: 20 },
  ];
  /* the pose asked for at this instant; springs carry the body toward it */
  const REST = [5, -45, 95];
  const SMK = 0.2, DUTY = 0.27, CAD = 0.121, deg = r => r * 180 / Math.PI, clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  /* a leg is posed from where its foot should be: xoff along the ground from its resting place, lift above the ground, both in the
     art's own pixels. Two bones and the law of cosines give the knee, bent the way the figure faces. 'short' squeezes the thigh, which
     is how a knee coming toward the eye reads. The foot then holds its own pitch whatever the leg does. */
  const LEGS = { on: false, n: null, f: null, over: 0 };
  /* how far the hips must sink so a foot half a stride away still reaches the floor with the knee a little bent */
  function sink(half) { const set = H.back ? 'back_' : 'front_', R = RIG[set], th = R.thigh_n, sh = R.shin_n, ft = R.foot_n, pT = P[set + 'thigh_n'], pS = P[set + 'shin_n'];
    const v1 = [(sh.at[0] - th.piv[0]) * pT.w, (sh.at[1] - th.piv[1]) * pT.h], v2 = [(ft.at[0] - sh.piv[0]) * pS.w, (ft.at[1] - sh.piv[1]) * pS.h], reach = (Math.hypot(v1[0], v1[1]) + Math.hypot(v2[0], v2[1])) * 0.975, x = half + Math.abs(v1[0] + v2[0]);
    return Math.max(0, v1[1] + v2[1] - Math.sqrt(Math.max(1, reach * reach - x * x))); }
  function leg(a, k, xoff, lift, pitch, short) {
    const set = H.back ? 'back_' : 'front_', R = RIG[set], th = R['thigh_' + k], sh = R['shin_' + k], ft = R['foot_' + k], pT = P[set + 'thigh_' + k], pS = P[set + 'shin_' + k];
    const v1 = [(sh.at[0] - th.piv[0]) * pT.w, (sh.at[1] - th.piv[1]) * pT.h], v2 = [(ft.at[0] - sh.piv[0]) * pS.w, (ft.at[1] - sh.piv[1]) * pS.h];
    let tx = v1[0] + v2[0] + xoff - a.rootX, ty = v1[1] + v2[1] - a.rootY - lift;
    const s1 = [v1[0], v1[1] * short], L1 = Math.hypot(s1[0], s1[1]), L2 = Math.hypot(v2[0], v2[1]), t10 = Math.atan2(-s1[0], s1[1]), t20 = Math.atan2(-v2[0], v2[1]);
    let d = Math.hypot(tx, ty); if (d > (L1 + L2) * 0.999) LEGS.over = Math.max(LEGS.over, d / (L1 + L2)); const dm = clamp(d, Math.abs(L1 - L2) + 2, (L1 + L2) * 0.999); tx *= dm / d; ty *= dm / d; d = dm;
    const t1 = Math.atan2(-tx, ty) - Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), kx = -Math.sin(t1) * L1, ky = Math.cos(t1) * L1, t2 = Math.atan2(-(tx - kx), ty - ky);
    const r1 = deg(t1 - t10), r2 = deg(t2 - t20);
    a['thigh_' + k] = r1; a['shin_' + k] = r2 - r1; a['foot_' + k] = pitch - r2; a['t' + k] = short;
  }
  function want() {
    const a = { rootX: 0, rootY: 0, sx: 1, sy: 1, tn: 1, tf: 1, an: 1, af: 1, wep: REST[2] };
    for (const k in BONES) a[k] = 0;
    const sp = Math.hypot(H.vx, H.vy), mv = Math.min(1, sp / 70), w = H.walk, s = Math.sin(w), c = Math.cos(w), br = Math.sin(H.t * 2.1), side = Math.min(1, Math.abs(H.dx) * 1.3), dir = H.flip ? -1 : 1;
    /* standing: breath you can see, weight drifting from foot to foot over planted feet, arms hanging close */
    const sd = Math.abs(H.dx), vt = Math.abs(H.dy), bare = H.stance === 'none';
    a.rootY = 2 + br * 3.5; a.sy = 1 + br * 0.018; a.sx = 1 - br * 0.008; a.rootX = Math.sin(H.t * 0.8) * 6; a.torso = Math.sin(H.t * 0.8 + 0.6) * 2.2 + br * 0.8; a.head = Math.sin(H.t * 1.3 + 1) * 3 - br * 1.5;
    a.uarm_n = (bare ? 9 : REST[0]) + br * 3; a.farm_n = (bare ? -12 : REST[1]) - br * 3; a.uarm_f = -8 - br * 3; a.farm_f = -10 + br * 2;
    /* running. Each foot is down for a third of the cycle and holds its place on the ground while it is; the cadence follows the speed,
       so a planted foot never slides. Between the two there is a moment with both feet off the floor. */
    const cyc = w / TAU, pn = cyc - Math.floor(cyc), pf = (pn + 0.5) % 1, stride = (TAU / CAD) * DUTY / SMK;
    /* a foot's path with no corners: on the ground it goes back at the ground's own speed; in the air it is a curve that leaves and
       lands at that same speed, so there is no jerk at toe-off or touchdown. Lift and pitch start and end at rest. */
    const sv = (1 - DUTY) / DUTY, hm = v => { const v2 = v * v, v3 = v2 * v; return -0.5 * (2 * v3 - 3 * v2 + 1) + 0.5 * (-2 * v3 + 3 * v2) - sv * (v3 - 2 * v2 + v) - sv * (v3 - v2); };
    const foot = p => { if (p < DUTY) { const u = p / DUTY; const r = 22 * Math.pow(Math.max(0, (u - 0.55) / 0.45), 2); return { x: 0.5 - u, lift: 0, pitch: r, roll: r }; } const v = (p - DUTY) / (1 - DUTY), up = Math.sin(Math.PI * v); const r = 22 * (1 - ease(Math.min(1, v * 2.2))); return { x: hm(v), lift: up * up * (1.15 - 0.3 * v), roll: r, pitch: r + 30 * Math.sin(Math.PI * Math.min(1, v * 1.25)) * (1 - v) - 12 * Math.sin(Math.PI * v) * v }; };
    const fn = foot(pn), ff = foot(pf), fwd = Math.cos(TAU * pn), air = Math.cos(2 * TAU * (pn - (DUTY + 0.5) / 2));
    if (mv > 0.05) {
      a.rootY = lerp(a.rootY, Math.max(5, sink(stride * 0.5 * sd) + 2) - air * 5, mv); a.sy = lerp(a.sy, 1 + air * 0.03, mv); a.sx = lerp(a.sx, 1 - air * 0.02, mv);
      a.rootX = lerp(a.rootX, 0, mv); a.torso = lerp(a.torso, 8 * sd + Math.sin(TAU * pn) * 3, mv); a.head = lerp(a.head, -4 * sd - Math.sin(TAU * pn) * 2, mv);
      /* arms: opposite to the legs, elbows bent. Sideways it is a swing; toward or away from the eye it is the forearm shortening. */
      a.uarm_n = lerp(a.uarm_n, lerp(9, 8 - 24 * fwd, sd) - 5 * vt * fwd, mv); a.farm_n = lerp(a.farm_n, lerp(-10 - 8 * fwd, -58 - 14 * fwd, sd), mv); a.uarm_f = lerp(a.uarm_f, lerp(-9, -6 + 24 * fwd, sd) - 5 * vt * fwd, mv); a.farm_f = lerp(a.farm_f, lerp(6 - 8 * fwd, -50 + 14 * fwd, sd), mv);
      a.an = 1 - 0.4 * vt * Math.max(0, fwd) * mv; a.af = 1 - 0.4 * vt * Math.max(0, -fwd) * mv;
      a.wep += fwd * 10 * mv;
    }
    /* leaning into a start and back against a stop */
    a.torso += clamp((H.accS || 0) * 0.012, -10, 12) * sd;
    for (const [k, f] of [['n', fn], ['f', ff]]) {
      const lift = f.lift * (30 + 14 * vt) * mv, depth = f.x * stride * H.dy * 0.2 * mv;
      /* the heel comes up by rolling over the toe, which stays where it is: the ankle is moved to suit */
      const th = rad(f.roll * sd * mv), rx = 32 - (32 * Math.cos(th) - 45 * Math.sin(th)), ry = 45 - (32 * Math.sin(th) + 45 * Math.cos(th));
      LEGS[k] = [f.x * stride * sd * mv + rx, lift - depth - ry, f.pitch * sd * mv, clamp(1 - vt * lift / 62, 0.55, 1)];
    }
    LEGS.on = true;
    /* turning round: the figure closes like a card and opens facing the other way */
    if (H.turn) a.sx *= 1 - 0.7 * Math.sin(Math.PI * clamp(H.turn.t, 0, 1));
    if (H.stance === 'shield') { a.uarm_f = -20; a.farm_f = -80; a.torso += 3; }
    if (H.stance === 'staff' && !H.atk) { a.uarm_n = lerp(0, a.uarm_n, 0.4); a.farm_n = -35; }
    if (H.dash > 0 || H.atk) LEGS.on = false;
    if (H.dash > 0) { a.torso = 26; a.head = -14; a.sx = 1.16; a.sy = 0.86; a.rootY = 8; a.uarm_n = 70; a.farm_n = -30; a.uarm_f = 60; a.farm_f = -30; a.thigh_n = 34; a.thigh_f = -30; a.shin_f = 50; a.tf = 0.7; }
    const A = H.atk;
    if (A) {
      const B = A.b, u = A.t, wu = clamp01(u / B.wind), cu = clamp01((u - B.wind) / B.cut), ru = clamp01((u - B.wind - B.cut) / (B.t - B.wind - B.cut));
      if (H.stance === 'shield') {
        /* a shove: draw the shield in, drive it out with the whole body, hold, ease back */
        const out = ease(cu) * (1 - ease(ru));
        a.uarm_f = lerp(-20, 15, ease(wu)) - 75 * out; a.farm_f = lerp(-80, -105, ease(wu)) + 70 * out; a.torso = -8 * ease(wu) + 22 * out; a.rootX = (-5 * ease(wu) + 16 * out); a.sy = 1 - 0.06 * ease(wu) + 0.03 * out; a.sx = 1 + 0.08 * out; a.head = -6 * out; a.thigh_n = 16 * out; a.thigh_f = -14 * out;
      } else if (H.stance === 'staff') {
        /* raise the bell high, bring the butt down, and let the ring go out */
        const dn = ease(cu) * (1 - ease(ru) * 0.9);
        a.uarm_n = lerp(0, -150, ease(wu)) + 118 * dn; a.farm_n = lerp(-35, -20, ease(wu)) - 12 * dn; a.rootY = -14 * ease(wu) * (1 - cu) + 9 * dn; a.sy = 1 + 0.07 * ease(wu) * (1 - cu) - 0.1 * dn; a.sx = 1 + 0.08 * dn; a.torso = -6 * ease(wu) + 10 * dn; a.head = -10 * ease(wu) + 12 * dn;
        a.uarm_f = 30 * ease(wu) * (1 - cu); a.tn = a.tf = 1 - 0.14 * dn;
      } else {
        const sw = ease(cu), back = ease(ru), W = B.from, T = B.to;
        const up = lerp(lerp(REST[0], W[0], ease(wu)), T[0], sw), fa = lerp(lerp(REST[1], W[1], ease(wu)), T[1], sw), we = lerp(lerp(REST[2], W[2], ease(wu)), T[2], sw);
        a.uarm_n = lerp(up, REST[0], back); a.farm_n = lerp(fa, REST[1], back); a.wep = lerp(we, REST[2], back);
        const tw = (-B.twist * 0.7 * ease(wu) * (1 - sw) + B.twist * sw) * (1 - back);
        a.torso = tw; a.head = -tw * 0.5; a.hips = tw * 0.3;
        a.rootX = (-4 * ease(wu) * (1 - sw) + B.lunge * sw) * (1 - back * 0.8); a.rootY = (6 * ease(wu) * (1 - sw) - 3 * sw) * (1 - back);
        a.sy = 1 - 0.07 * ease(wu) * (1 - sw) + 0.03 * sw * (1 - back); a.sx = 1 + 0.05 * ease(wu) * (1 - sw) + 0.07 * sw * (1 - back);
        a.uarm_f = (34 * sw - 20 * ease(wu) * (1 - sw)) * (1 - back) + 4; a.farm_f = -30;
        a.thigh_n = 20 * sw * (1 - back); a.thigh_f = -18 * sw * (1 - back); a.shin_f = 18 * sw * (1 - back);
      }
    }
    /* the staff stays upright whatever the arm does, tipping a little into the slam */
    if (H.stance === 'staff') a.wep = 8 - a.uarm_n - a.farm_n - a.torso * 0.5;
    return a;
  }
  /* springs: every number of the pose chases its target and overshoots a little, which is where the life comes from */
  const cur = {}, vel = {};
  const STIFF = { thigh_n: [2600, 95], thigh_f: [2600, 95], shin_n: [2600, 95], shin_f: [2600, 95], foot_n: [2600, 95], foot_f: [2600, 95], an: [900, 50], af: [900, 50], head: [150, 11], wep: [210, 13], hand_n: [200, 14], rootY: [520, 34], rootX: [420, 32], sx: [600, 30], sy: [600, 30], tn: [2600, 95], tf: [2600, 95] };
  function spring(a, dt) {
    const fast = H.atk && H.atk.t > H.atk.b.wind && H.atk.t < H.atk.b.wind + H.atk.b.cut + 0.03;
    for (const k in a) {
      if (cur[k] === undefined) { cur[k] = a[k]; vel[k] = 0; }
      let [st, dp] = STIFF[k] || [340, 24];
      if (fast && (k === 'uarm_n' || k === 'farm_n' || k === 'wep' || k === 'torso' || k === 'uarm_f' || k === 'farm_f' || k === 'rootX')) { st = 5200; dp = 120; }
      const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
      for (let i = 0; i < n; i++) { vel[k] += ((a[k] - cur[k]) * st - vel[k] * dp) * h; cur[k] += vel[k] * h; }
    }
    if (cur.sx < 0.2) cur.sx = 0.2;
    if (LEGS.on) for (const k of ['n', 'f']) { leg(cur, k, ...LEGS[k]); for (const j of ['thigh_', 'shin_', 'foot_']) vel[j + k] = 0; vel['t' + k] = 0; }
    return cur;
  }
  /* how far the hip pivot stands above the soles, measured from the parts themselves */
  const LEG = {};
  /* the tunic was painted with a bare waist under its hem; the belt covers that join, so the bare part is cut away along the hem */
  function trim() { for (const [key, cx, hem] of [['front_torso', 0.57, 0.835], ['back_torso', 0.5, 0.8]]) { const im = img[key], c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    for (let x = 0; x < c.width; x++) { const u = (x / c.width - cx) / 0.36, y = Math.round((hem + 0.04 * Math.max(0, 1 - u * u)) * c.height); g.clearRect(x, y, 1, c.height - y); } img[key] = c; }
    for (const key of ['front_foot_n', 'front_foot_f', 'back_foot_n', 'back_foot_f']) { const im = img[key], c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); g.clearRect(0, 0, c.width, Math.round(c.height * 0.25)); img[key] = c; } }
  function measure() { for (const set of ['front_', 'back_']) { const R = RIG[set]; let y = -R.hips.piv[1] * P[set + 'hips'].h; for (const k of ['thigh_n', 'shin_n', 'foot_n']) { const bn = R[k], pp = P[pic(set, bn.par)], im = P[pic(set, k)]; y += bn.at[1] * pp.h - bn.piv[1] * im.h; if (k === 'foot_n') y += im.h * 0.95; } LEG[set] = y; } }
  /* draw the puppet with feet at 0,0 into any 2D context; returns where the weapon's grip and tip are */
  function puppet(g, a) {
    const set = H.back ? 'back_' : 'front_', M = {}, R = RIG[set];
    /* a joint's own frame (origin on its pivot) is kept apart from how its picture is drawn. A thigh or forearm coming toward the eye
       is drawn shorter along its length, and the next piece hangs from the shortened end, but is not itself squeezed. */
    const SC = { thigh_n: a.tn, thigh_f: a.tf, farm_n: a.an, farm_f: a.af }, F = {};
    const fr = (k) => {
      if (F[k]) return F[k];
      const b = R[k]; let m;
      if (!b.par) m = new DOMMatrix().scale(a.sx, a.sy).translate(a.rootX, -LEG[set] + a.rootY);
      else { const pb = R[b.par], pp = P[pic(set, b.par)]; m = fr(b.par).translate((b.at[0] - pb.piv[0]) * pp.w, (b.at[1] - pb.piv[1]) * pp.h * (SC[b.par] || 1)); }
      return (F[k] = m.rotate(a[k] || 0));
    };
    const mat = (k) => { if (M[k]) return M[k]; const b = R[k], im = P[pic(set, k)]; return (M[k] = fr(k).scale(1, SC[k] || 1).translate(-b.piv[0] * im.w, -b.piv[1] * im.h)); };
    const put = (k, key) => { const m = mat(k); g.setTransform(g.base.multiply(m)); g.drawImage(img[key || pic(set, k)], 0, 0); };
    const held = (bone, key, piv, ang, sc, behind) => {
      const im = P[pic(set, bone)], gi = P[key], m = mat(bone).translate(0.5 * im.w, 0.5 * im.h).rotate(ang).scale(sc).translate(-piv[0] * gi.w, -piv[1] * gi.h);
      g.setTransform(g.base.multiply(m)); g.drawImage(img[key], 0, 0); return m;
    };
    const shield = H.stance === 'shield', staff = H.stance === 'staff', key = staff ? 'gear_staff' : H.stance === 'sword' ? 'gear_sword' : 'gear_knife';
    let wm = null;
    if (shield && H.back) held('farm_f', 'gear_shield_in', [0.5, 0.5], -(a.farm_f + a.uarm_f + a.torso), 0.95);
    for (const k of ORDER[set]) put(k);
    DBG.feet = ['foot_n', 'foot_f'].map(k => { const im = P[pic(set, k)], q = mat(k).transformPoint(new DOMPoint(im.w * 0.5, im.h * 0.95)); return [q.x, q.y]; });
    if (H.stance === 'none') { put('hand_n'); put('hand_f'); return { tx: 0, ty: 0, gx: 0, gy: 0 }; }
    wm = held('hand_n', key, staff ? [0.4, 0.58] : [0.5, 0.86], a.wep, staff ? 1.5 : 1.15);
    put('hand_n', H.back ? 'gear_fist_f' : 'gear_fist_n');
    if (shield && !H.back) held('farm_f', 'gear_shield', [0.5, 0.5], -(a.farm_f + a.uarm_f + a.torso), 0.95);
    put('hand_f');
    if (H.bones) { g.fillStyle = '#ff3b6b'; for (const k in R) { const b = R[k], im = P[pic(set, k)]; g.setTransform(g.base.multiply(mat(k))); g.fillRect(b.piv[0] * im.w - 3, b.piv[1] * im.h - 3, 6, 6); } }
    const gi = P[key], tip = wm.transformPoint(new DOMPoint(gi.w * (staff ? 0.3 : 0.5), 0)), grip = wm.transformPoint(new DOMPoint(gi.w * 0.5, gi.h * (staff ? 1 : 0.6)));
    return { tx: tip.x, ty: tip.y, gx: grip.x, gy: grip.y };
  }

  /* small buffer: the puppet at a fifth of its size, hard-edged, then lit */
  const SM = 0.2, BW = 176, BH = 168, buf = document.createElement('canvas'); buf.width = BW; buf.height = BH;
  const bg = buf.getContext('2d', { willReadFrequently: true });
  function small(a, light) {
    bg.setTransform(1, 0, 0, 1, 0, 0); bg.clearRect(0, 0, BW, BH);
    bg.imageSmoothingEnabled = true; bg.imageSmoothingQuality = 'high';
    bg.base = new DOMMatrix([H.flip ? -SM : SM, 0, 0, SM, BW / 2, BH - 14]);
    const wp = puppet(bg, a);
    const id = bg.getImageData(0, 0, BW, BH), d = id.data, al = new Uint8Array(BW * BH);
    for (let i = 0; i < BW * BH; i++) al[i] = d[i * 4 + 3] > 110 ? 1 : 0;
    const lx = Math.sign(light.dx) || 1, ly = light.dy < -20 ? -1 : 0, k = light.k, c = light.c;
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
      const i = y * BW + x, o = i * 4;
      if (!al[i]) { d[o + 3] = 0; continue; }
      /* fewer colours: snap each channel to steps, the way a small palette would */
      let r = d[o], g = d[o + 1], b = d[o + 2];
      r = Math.round(r / 24) * 24; g = Math.round(g / 24) * 24; b = Math.round(b / 24) * 24;
      /* cellar dark, then the torch on the side that faces it, and a hard rim where the edge faces it */
      const edge = (x + lx < 0 || x + lx >= BW || !al[i + lx]) || (ly && (y + ly < 0 || !al[i + ly * BW])), near2 = !edge && (x + 2 * lx >= 0 && x + 2 * lx < BW && !al[i + 2 * lx]);
      const side = 0.5 + 0.5 * lx * ((x - BW / 2) / 14), lit = Math.max(0, Math.min(1, side)) * k;
      r = r * (0.66 + 0.5 * lit * c[0] / 255); g = g * (0.68 + 0.5 * lit * c[1] / 255); b = b * (0.76 + 0.5 * lit * c[2] / 255);
      if (edge) { r += c[0] * 0.55 * k; g += c[1] * 0.55 * k; b += c[2] * 0.55 * k; } else if (near2) { r += c[0] * 0.2 * k; g += c[1] * 0.2 * k; b += c[2] * 0.2 * k; }
      d[o] = Math.min(255, r); d[o + 1] = Math.min(255, g); d[o + 2] = Math.min(255, b); d[o + 3] = 255;
    }
    /* a dark outline, one pixel, so the figure holds together */
    for (let y = 1; y < BH - 1; y++) for (let x = 1; x < BW - 1; x++) { const i = y * BW + x; if (!al[i] && (al[i - 1] || al[i + 1] || al[i - BW] || al[i + BW])) { const o = i * 4; d[o] = 22; d[o + 1] = 14; d[o + 2] = 12; d[o + 3] = 255; } }
    bg.setTransform(1, 0, 0, 1, 0, 0); bg.putImageData(id, 0, 0);
    return wp;
  }

  /* the cellar floor: drawn once, small */
  const TILE = 256, floor = document.createElement('canvas'); floor.width = floor.height = TILE;
  (function () {
    const g = floor.getContext('2d'); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    g.fillStyle = '#1d1a19'; g.fillRect(0, 0, TILE, TILE);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { const v = 34 + rnd() * 16 | 0; g.fillStyle = `rgb(${v + 6},${v + 2},${v})`; g.fillRect(x * 64 + (y & 1) * 32 + 1, y * 32 + 1, 62, 30); if (rnd() < 0.3) { g.fillStyle = 'rgba(60,84,50,.35)'; g.fillRect(x * 64 + (y & 1) * 32 + rnd() * 40, y * 32 + rnd() * 20, 14, 6); } }
    for (let i = 0; i < 500; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.25)' : 'rgba(120,110,100,.12)'; g.fillRect(rnd() * TILE | 0, rnd() * TILE | 0, 2, 1); }
  })();

  let S = 3; const cam = { x: 0, y: 0, shake: 0 };
  function resize() { const d = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d; S = Math.max(2, Math.round(Math.min(cv.width, cv.height) / 200)); }
  function hit() {
    const dir = H.flip ? -1 : 1, staff = H.stance === 'staff', dx = DUMMY.x - H.x, dy = DUMMY.y - H.y, d = Math.hypot(dx, dy);
    if (staff ? d < 92 : (d < 58 && dx * dir > -12)) {
      const heavy = H.combo === 0 || staff;
      H.stop = heavy ? 0.11 : 0.07; cam.shake = heavy ? 7 : 4; DUMMY.va += (dx >= 0 ? 1 : -1) * (heavy ? 11 : 7); DUMMY.flash = 0.1;
      spark(DUMMY.x, DUMMY.y - 26, heavy ? 16 : 9, staff ? '#7df0df' : '#ffe6a0', 150, 90); spark(DUMMY.x, DUMMY.y - 20, 6, '#c9b089', 70, 50);
    }
  }
  /* for frame-by-frame study: SPIRE.dbg.manual stops the clock, SPIRE.step(dt) advances it, SPIRE.dbg.force pushes the stick */
  const DBG = { manual: false, force: null, sx: 0, sy: 0 };
  function step(dt) { frame.l = 1000; frame(1000 + dt * 1000); }
  function frame(now) {
    if (!DBG.manual) requestAnimationFrame(frame);
    const real = Math.min(0.05, (now - (frame.l || now)) / 1000); frame.l = now;
    /* a blow that lands holds the world still for an instant */
    let dt = real; if (H.stop > 0) { H.stop -= real; dt = real * 0.04; }
    H.t += dt;
    const k = input(), km = Math.hypot(k.x, k.y);
    if (km > 0.15) { H.dx = k.x / km; H.dy = k.y / km; }
    if (H.dashCd > 0) H.dashCd -= dt;
    if (H.dash > 0) { H.dash -= dt; H.vx = H.dx * 360; H.vy = H.dy * 360; if ((H.t * 40 | 0) !== ((H.t - dt) * 40 | 0)) ghost(); }
    else {
      const slow = H.atk ? 0.18 : 1, tx = k.x * 118 * slow, ty = k.y * 118 * slow, acc = Math.min(1, dt * 9);
      H.vx += (tx - H.vx) * acc; H.vy += (ty - H.vy) * acc;
    }
    H.x += H.vx * dt; H.y += H.vy * dt;
    const sp = Math.hypot(H.vx, H.vy);
    if (sp > 12 && !H.atk) { const wb = Math.abs(H.dy) > 0.5 ? H.dy < 0 : H.back, wf = Math.abs(H.dx) > 0.3 ? H.dx < 0 : H.flip; if ((wb !== H.back || wf !== H.flip) && !H.turn) H.turn = { t: 0, wb, wf }; }
    if (H.turn) { const was = H.turn.t; H.turn.t += dt / 0.13; if (was < 0.5 && H.turn.t >= 0.5) { H.back = H.turn.wb; H.flip = H.turn.wf; } if (H.turn.t >= 1) H.turn = null; }
    { const fv = H.vx * H.dx + H.vy * H.dy; if (dt > 0) H.accS = (H.accS || 0) + ((fv - (H.pv || 0)) / dt - (H.accS || 0)) * Math.min(1, dt * 10); H.pv = fv; }
    if (sp > 12) { const before = Math.sin(H.walk); H.walk += dt * Math.max(6, sp * CAD); if (before * Math.sin(H.walk) < 0 && H.dash <= 0) spark(H.x, H.y, 3, 'rgba(160,150,135,.7)', 26, 16); } else H.walk += (Math.round(H.walk / Math.PI) * Math.PI - H.walk) * Math.min(1, dt * 12);
    const A = H.atk;
    if (A) {
      const was = A.t; A.t += dt; const B = A.b;
      if (was < B.wind + B.cut * 0.6 && A.t >= B.wind + B.cut * 0.6) { hit(); if (H.stance === 'staff') H.ring = 0.001; H.x += (H.flip ? -1 : 1) * B.lunge * 0.5; }
      if (A.t >= B.t || (H.queued && A.t > B.wind + B.cut + 0.08)) { H.atk = null; if (H.queued) { H.queued = false; H.combo = (H.combo + 1) % 3; begin(); } else H.combo = 0; }
    }
    if (H.ring) { H.ring += dt; if (H.ring > 0.45) H.ring = 0; }
    DUMMY.va += (-DUMMY.a * 190 - DUMMY.va * 7) * dt; DUMMY.a += DUMMY.va * dt; if (DUMMY.flash > 0) DUMMY.flash -= real;
    cam.x += (H.x + H.dx * 14 - cam.x) * Math.min(1, dt * 5); cam.y += (H.y + H.dy * 14 - cam.y) * Math.min(1, dt * 5);
    const w = cv.width, h = cv.height, vw = w / S, vh = h / S, shx = (Math.random() - 0.5) * cam.shake, shy = (Math.random() - 0.5) * cam.shake; cam.shake *= Math.exp(-real * 16);
    const snap = v => Math.round(v * S) / S, ox = snap(vw / 2 - cam.x + shx), oy = snap(vh / 2 - cam.y * 0.6 + shy);
    ctx.setTransform(S, 0, 0, S, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = ctx.createPattern(floor, 'repeat'); ctx.save(); ctx.translate(ox, oy); ctx.scale(1, 0.6); ctx.fillRect(-ox - 4, (-oy) / 0.6 - 4, vw + 8, vh / 0.6 + 8); ctx.restore();
    ctx.fillStyle = 'rgba(8,6,10,.4)'; ctx.fillRect(0, 0, vw, vh);
    let best = null;
    ctx.globalCompositeOperation = 'lighter';
    for (const L of LIGHTS) {
      const fx = ox + L.x, fy = oy + L.y * 0.6, fl = 0.85 + Math.sin(H.t * 9 + L.x) * 0.08, R = 120;
      const g = ctx.createRadialGradient(fx, fy, 2, fx, fy, R); g.addColorStop(0, `rgba(${L.c},${0.55 * fl})`); g.addColorStop(1, `rgba(${L.c},0)`);
      ctx.fillStyle = g; ctx.save(); ctx.translate(fx, fy); ctx.scale(1, 0.6); ctx.translate(-fx, -fy); ctx.fillRect(fx - R, fy - R, R * 2, R * 2); ctx.restore();
      const d = Math.hypot(L.x - H.x, L.y - H.y); if (!best || d < best.d) best = { d, dx: L.x - H.x, dy: L.y - H.y, c: L.c };
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const L of LIGHTS) { const fx = ox + L.x, fy = oy + L.y * 0.6, f = (H.t * 10 | 0) & 1; ctx.fillStyle = '#3b2b1f'; ctx.fillRect(fx - 1, fy - 12, 3, 12); ctx.fillStyle = `rgb(${L.c})`; ctx.fillRect(fx - 2, fy - 17 - f, 5, 6); ctx.fillStyle = '#fff6d0'; ctx.fillRect(fx - 1, fy - 15, 3, 3); }
    const light = { dx: best.dx, dy: best.dy, c: best.c, k: Math.max(0.15, 1 - best.d / 260) };
    const a = spring(want(), dt), hx = ox + H.x, hy = oy + H.y * 0.6; DBG.sx = hx * S; DBG.sy = hy * S; DBG.pose = a;
    const drawDummy = () => {
      const x = ox + DUMMY.x, y = oy + DUMMY.y * 0.6; ctx.save(); ctx.translate(x, y); ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(0, 0, 11, 4, 0, 0, TAU); ctx.fill(); ctx.rotate(DUMMY.a * 0.03);
      const fl = DUMMY.flash > 0; ctx.fillStyle = fl ? '#fff' : '#4a3626'; ctx.fillRect(-3, -40, 6, 40); ctx.fillStyle = fl ? '#fff' : '#8a744e'; ctx.fillRect(-9, -36, 18, 20); ctx.fillStyle = fl ? '#fff' : '#6d5a3a'; ctx.fillRect(-9, -22, 18, 3); ctx.fillRect(-13, -31, 26, 4); ctx.fillStyle = fl ? '#fff' : '#a08a60'; ctx.fillRect(-6, -48, 12, 11); ctx.restore();
    };
    if (H.stance !== 'none' && DUMMY.y <= H.y) drawDummy();
    for (const g of H.ghosts) { ctx.globalAlpha = g.l * 0.9; ctx.drawImage(g.c, Math.round(ox + g.x - BW / 2), Math.round(oy + g.y * 0.6 - BH + 14)); g.l -= real; } ctx.globalAlpha = 1; while (H.ghosts.length && H.ghosts[0].l <= 0) H.ghosts.shift();
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.l -= dt; if (p.l <= 0) { parts.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= 260 * dt; if (p.z < 0) { p.z = 0; p.vx *= 0.6; p.vy *= 0.6; } ctx.fillStyle = p.col; ctx.fillRect(Math.round(ox + p.x), Math.round(oy + p.y * 0.6 - p.z), 2, 2); }
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(hx, hy, 13 * Math.max(0.2, a.sx), 5, 0, 0, TAU); ctx.fill();
    let wp;
    if (H.px) { wp = small(a, light); ctx.drawImage(buf, snap(hx - BW / 2), snap(hy - BH + 14)); }
    else { ctx.save(); ctx.imageSmoothingEnabled = true; ctx.base = new DOMMatrix([S, 0, 0, S, 0, 0]).translate(hx, hy).scale(H.flip ? -SM : SM, SM); wp = puppet(ctx, a); ctx.restore(); ctx.setTransform(S, 0, 0, S, 0, 0); ctx.imageSmoothingEnabled = false; }
    /* the smear a fast edge leaves: the last few places the blade was, joined and fading */
    const fl = H.flip ? -1 : 1, T = { tx: hx + wp.tx * SM * fl, ty: hy + wp.ty * SM, gx: hx + wp.gx * SM * fl, gy: hy + wp.gy * SM, l: 0.09 };
    const cutting = A && H.stance !== 'shield' && A.t > A.b.wind && A.t < A.b.wind + A.b.cut + 0.03;
    if (cutting) {
      /* fill the gap since the last frame by sweeping the blade round the grip, so the smear is a curve and not corners */
      const p = H.trail[H.trail.length - 1];
      if (p) { const a0 = Math.atan2(p.ty - p.gy, p.tx - p.gx), r0 = Math.hypot(p.tx - p.gx, p.ty - p.gy), r1 = Math.hypot(T.tx - T.gx, T.ty - T.gy); let da = Math.atan2(T.ty - T.gy, T.tx - T.gx) - a0; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
        const nn = Math.min(8, Math.ceil(Math.abs(da) / 0.16));
        for (let i = 1; i < nn; i++) { const u = i / nn, an = a0 + da * u, r = r0 + (r1 - r0) * u, gx = p.gx + (T.gx - p.gx) * u, gy = p.gy + (T.gy - p.gy) * u; H.trail.push({ tx: gx + Math.cos(an) * r, ty: gy + Math.sin(an) * r, gx, gy, l: p.l + (T.l - p.l) * u }); } }
      H.trail.push(T);
    }
    for (const t of H.trail) t.l -= real; while (H.trail.length && H.trail[0].l <= 0) H.trail.shift();
    if (H.trail.length > 2) {
      /* a crescent: only the outer part of the blade, thin at the old end and full at the new */
      const n = H.trail.length, isStaff = H.stance === 'staff', inner = [];
      ctx.beginPath();
      for (let i = 0; i < n; i++) { const q = H.trail[i], wd = (i / (n - 1)) * (isStaff ? 0.3 : 0.5); if (i) ctx.lineTo(q.tx, q.ty); else ctx.moveTo(q.tx, q.ty); inner.push([q.tx + (q.gx - q.tx) * wd, q.ty + (q.gy - q.ty) * wd]); }
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(inner[i][0], inner[i][1]);
      const al = Math.min(1, H.trail[n - 1].l / 0.05);
      ctx.fillStyle = isStaff ? `rgba(125,240,223,${al * 0.75})` : `rgba(255,246,222,${al * 0.9})`; ctx.fill();
    }
    if (H.ring) { const u = H.ring / 0.45; ctx.strokeStyle = `rgba(110,240,220,${1 - u})`; ctx.lineWidth = 3 * (1 - u) + 1; ctx.beginPath(); ctx.ellipse(hx, hy - 2, 12 + ease(u) * 86, 7 + ease(u) * 52, 0, 0, TAU); ctx.stroke(); }
    if (H.stance !== 'none' && DUMMY.y > H.y) drawDummy();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.75)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  }
  function ghost() { const c = document.createElement('canvas'); c.width = BW; c.height = BH; const g = c.getContext('2d'); g.drawImage(buf, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#7df0df'; g.fillRect(0, 0, BW, BH); H.ghosts.push({ c, x: H.x, y: H.y, l: 0.22 }); }
  function begin() { H.atk = { t: 0, b: H.stance === 'sword' ? BLOWS[H.combo] : H.stance === 'staff' ? { t: 0.62, wind: 0.2, cut: 0.08, lunge: 0 } : { t: 0.4, wind: 0.1, cut: 0.08, lunge: 16 } }; H.trail.length = 0; }
  const strike = () => { if (H.dash > 0 || H.stance === 'none') return; if (H.atk) H.queued = true; else begin(); };
  const dash = () => { if (H.dashCd > 0 || H.dash > 0) return; H.dash = 0.17; H.dashCd = 0.5; H.atk = null; H.queued = false; spark(H.x, H.y, 8, 'rgba(170,160,145,.8)', 60, 30); };
  /* input */
  const keys = {}; let ptr = null;
  function input() {
    if (DBG.force) return DBG.force;
    let x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), y = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (!x && !y && ptr && ptr.m) { x = (ptr.x - ptr.ox) / 40; y = (ptr.y - ptr.oy) / 40; }
    const m = Math.hypot(x, y); return m > 1 ? { x: x / m, y: y / m } : { x, y };
  }
  addEventListener('keydown', e => { keys[e.code] = 1; if (e.code === 'Space') { strike(); e.preventDefault(); } if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') dash(); if (e.code === 'Digit1') stance('sword'); if (e.code === 'Digit2') stance('shield'); if (e.code === 'Digit3') stance('staff'); });
  addEventListener('keyup', e => { keys[e.code] = 0; });
  cv.addEventListener('pointerdown', e => { if (ptr) { strike(); return; } ptr = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, m: false, t: performance.now() }; });
  cv.addEventListener('pointermove', e => { if (ptr && e.pointerId === ptr.id) { ptr.x = e.clientX; ptr.y = e.clientY; if (Math.hypot(ptr.x - ptr.ox, ptr.y - ptr.oy) > 8) ptr.m = true; } });
  const up = e => { if (ptr && e.pointerId === ptr.id) { if (!ptr.m && performance.now() - ptr.t < 350) strike(); ptr = null; } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  function stance(s) { H.stance = s; document.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === s)); }
  document.querySelectorAll('[data-s]').forEach(b => { b.onclick = () => stance(b.dataset.s); });
  document.getElementById('px').onclick = e => { H.px = !H.px; e.target.textContent = 'Pixels: ' + (H.px ? 'on' : 'off'); };
  document.getElementById('bones').onclick = e => { H.bones = !H.bones; e.target.textContent = 'Joints: ' + (H.bones ? 'on' : 'off'); };
  document.getElementById('dash').onclick = dash;
  window.SPIRE = { H, strike, stance, dash, step, dbg: DBG, legs: LEGS };
  /* load every part, then go */
  let left = 0;
  for (const k in P) { left++; const im = new Image(); im.onload = () => { img[k] = im; if (!--left) { trim(); measure(); stance('none'); resize(); addEventListener('resize', resize); window.done = true; requestAnimationFrame(frame); } }; im.src = P[k].src; }
})();
