// Drawing the axe and putting it away, at many moments of the stride, and setting off with each: how smooth, and what
// goes into him. For standing, walking and running, `&n=12` moments each (`&only=run`), Q pressed there:
//   hand   the worst change in a wrist's movement from one frame to the next (cm; either hand, and when)
//   turn   the same of the axe's own turning (degrees)
//   in     how deep the axe goes into his body (cm), and which bone
// Then setting off from a stand, empty-handed and with the axe, to a walk and a run, from `n` moments of his standing.
// Measured as the animation check does (labs/verify.ts), at &fps=60 (30, 120: jumps are given as they would be at 60).
//   npm run play -- "?fair&blind" run=scripts/runs/tool-switch.js size=160x100
const { BodyProbe, GearProbe } = await import('/src/game/labs/verify.ts');
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
if (!g.equipment.carried.includes('axe')) { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); }
const THREE = await import('/scripts/runs/three.js');
const q = new URLSearchParams(location.search);
const n = Number(q.get('n') ?? 12), only = q.get('only') ?? '', fps = Number(q.get('fps') ?? 60), dt = 1 / fps;
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const root = g.heroModel, probe = new BodyProbe(root), gear = new GearProbe(root);
const bone = (s) => { let f = null; root.traverse((o) => { if (!f && o.isBone && o.name.endsWith(s)) f = o; }); return f; };
const hands = [bone('LeftHand'), bone('RightHand')];
const step = () => g.step(dt, false);
const skip = (s) => { for (let i = 0; i < Math.round(s * fps); i++) step(); };
const seen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const held = () => { let t = null; root.traverse((o) => { if (o.name.startsWith('held:') && seen(o)) t = o; }); return t; };
const inv = new THREE.Matrix4(), v = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
const measure = (until, most, depth = true) => {
  const w = hands.map(() => ({ last: null, step: null }));
  let dir = null, turn = null, tool = null;
  const r = { hand: 0, raw: 0, turn: 0, in: 0 };
  for (let i = 0; i < most * fps; i++) {
    step();
    root.updateMatrixWorld(true);
    inv.copy(root.matrixWorld).invert();
    hands.forEach((h, k) => {
      const p = h.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv), s = w[k].last && p.clone().sub(w[k].last);
      // (A jump of speed: per frame at 60. At other rates the frame's own share of a smooth push is taken out by the rate twice.)
      if (s && w[k].step) { const raw = s.distanceTo(w[k].step) * 100, j = raw * (fps / 60) ** (fps > 60 ? 1 : 2); r.raw = Math.max(r.raw, raw); if (j > r.hand) Object.assign(r, { hand: j, who: k ? 'right' : 'left', at: i / fps }); }
      w[k].last = p; w[k].step = s;
    });
    const t = held();
    if (t !== tool) dir = turn = null;
    tool = t;
    if (t) {
      const d = new THREE.Vector3(0, 1, 0).applyQuaternion(t.getWorldQuaternion(qa)).applyQuaternion(root.getWorldQuaternion(qb).invert());
      if (dir) { const a = dir.angleTo(d) * 57.3; if (turn !== null && Math.abs(a - turn) * (fps / 60) > r.turn) Object.assign(r, { turn: Math.abs(a - turn) * (fps / 60), turnAt: i / fps }); turn = a; }
      dir = d;
    }
    if (depth && i % Math.round(fps / 20) === 0) {
      probe.update();
      gear.each((p, label, by) => { const c = probe.depth(p, by) * 100; if (c > r.in) Object.assign(r, { in: c, inWhat: label + ' in ' + probe.lastBone, inAt: i / fps }); });
    }
    if (until && i > 3 && until()) break;
  }
  return r;
};
const sum = (rows) => {
  const f = (x) => (x ?? 0).toFixed(2), out = {};
  for (const k of ['hand', 'turn', 'in']) {
    const s = rows.map((r) => r[k]).sort((a, b) => a - b), w = rows.reduce((a, b) => (b[k] > a[k] ? b : a));
    out[k] = `mid ${s[s.length >> 1].toFixed(1)}  90% ${s[Math.floor(s.length * 0.9)].toFixed(1)}  worst ${s.at(-1).toFixed(1)}` + (k === 'hand' ? ` ${w.who} at ${f(w.at)}` : k === 'turn' ? ` at ${f(w.turnAt)}` : ` ${w.inWhat ?? ''} at ${f(w.inAt)}`);
  }
  if (fps < 60) out.raw = `${Math.max(...rows.map((r) => r.raw)).toFixed(1)} cm as drawn, not scaled to 60`;
  return out;
};
const base = { x: g.level.spawn.x + 28, z: -1.5 };
const ready = (go) => {
  key('KeyW', false); key('ShiftLeft', false);
  g.teleport(base.x, 0, base.z); g.setCamera(-Math.PI / 2, 0.2);
  skip(0.5);
  if (go) { if (go === 'run') key('ShiftLeft', true); key('KeyW', true); skip(0.8); }
};
const tap = (c) => { key(c, true); step(); key(c, false); };
const want = async (id) => { for (let i = 0; i < 4 && g.equipment.held !== id; i++) { tap('KeyQ'); for (let k = 0; k < 200 && (g.toolSwitch || k < 4); k++) step(); } };
const report = {};
for (const how of ['stand', 'walk', 'run']) for (const to of ['axe', null]) {
  if (only && !how.includes(only)) continue;
  const rows = [];
  for (let k = 0; k < n; k++) {
    await want(to ? null : 'axe');
    ready(how === 'stand' ? null : how);
    skip((k / n) * (how === 'run' ? 0.75 : how === 'walk' ? 1.1 : 3));
    key('KeyQ', true); step(); key('KeyQ', false);
    rows.push(measure(() => !g.toolSwitch, 3));
    // (And the moment after: the arm going back to its swing.)
    const after = measure(null, 0.35, false);
    for (const f of ['hand', 'turn']) if (after[f] > rows.at(-1)[f]) Object.assign(rows.at(-1), { [f]: after[f], ...(f === 'hand' ? { who: after.who + ' after', at: after.at } : { turnAt: after.turnAt }) });
  }
  report[`${to ? 'draw' : 'stow'}, ${how}`] = sum(rows);
}
// Broken off by a roll, so many frames after Q: how far the axe turns, relative to him, in the worst frame of the 16 from there.
if (!only || only === 'broken') for (const to of [null, 'axe']) {
  const row = [];
  for (const wait of [4, 8, 12, 16, 20, 24, 28, 34]) {
    await want(to ? null : 'axe'); ready(null);
    tap('KeyQ'); skip(wait / 60);
    const had = !!g.toolSwitch; let last = null, worst = 0, was = null;
    const lie = () => { root.updateMatrixWorld(true); const t = held(); if (!t) return null; return t.quaternion.clone(); };
    was = lie(); key('Space', true);
    for (let i = 0; i < 16; i++) { step(); if (i === 0) key('Space', false); const now = lie(); if (was && now) worst = Math.max(worst, was.angleTo(now) * 57.3); was = now; }
    skip(2); row.push(`${wait}${had ? '' : ' (over)'}: ${worst.toFixed(0)}`);
  }
  report[`${to ? 'draw' : 'stow'}, broken off by a roll (degrees in the hand, a frame)`] = row.join('  ');
}
if (!only || only === 'off') for (const id of [null, 'axe']) for (const how of ['walk', 'run']) {
  const rows = [];
  await want(id);
  for (let k = 0; k < n; k++) {
    ready(null); skip((k / n) * 3);
    if (how === 'run') key('ShiftLeft', true);
    key('KeyW', true);
    rows.push(measure(null, 0.8, false));
  }
  report[`setting off to a ${how}, ${id ?? 'empty hands'}`] = sum(rows);
}
key('KeyW', false); key('ShiftLeft', false);
return report;
