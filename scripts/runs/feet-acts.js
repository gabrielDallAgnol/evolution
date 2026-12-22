// His feet through what is sudden: a roll and a strike begun at 16 moments of the walk and the run; turning about from
// standing (a quarter, three eighths, half round, each way) and walking off; and a stagger from each side.
//   npm run play -- "?fair&blind" run=scripts/runs/feet-acts.js size=160x100   (&only=turn, roll, strike, struck, out; &fps=30; &only=turn&pics=turn or &only=struck&pics=struck with size=300x300: a sheet of each)
//  - into: the kink, the change of a foot's step from one frame to the next (cm), in the first 6 frames: mean and worst of
//    the 16, over the ground, and beside it the same of the hips (what the body's own change of speed gives every part);
//  - slide: how far the ball of each foot goes along the ground while it is down (cm), and the most in one go;
//  - turned: seconds until he faces within 10 degrees of the new way; twist: the most a foot points away from his hips.
const q = new URLSearchParams(location.search);
const FPS = +(q.get('fps') ?? 60);
const only = q.get('only');
const pics = q.get('pics');
const V = g.camera.position.constructor;
const c = g.controller;
const send = (code, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code, key: code }));
const held = new Set();
const keys = (s) => { const w = new Set(s ? s.split('+') : []); for (const k of [...held]) if (!w.has(k)) { send(k, false); held.delete(k); } for (const k of w) if (!held.has(k)) { send(k, true); held.add(k); } };
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};
const fr = () => g.step(1 / FPS, false);
const wait = (s) => { for (let i = 0; i < Math.round(s * FPS); i++) fr(); };
const NAMES = ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'Hips'];
const B = Object.fromEntries(NAMES.map((n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return [n, f]; }));
const snap = () => { g.heroModel.updateMatrixWorld(true); const r = { y: c.pos.y, yaw: c.yaw, state: c.state, frozen: c.hitstopTimer > 0 }; for (const n of NAMES) r[n] = B[n].getWorldPosition(new V()); return r; };
const reset = () => { keys(''); g.combat.health = 100; g.teleport(g.level.spawn.x + 6, 0, -1.5); g.setCamera(-Math.PI / 2, 0.2); g.animator.inertia?.reset(); keys('KeyW'); wait(0.12); keys(''); wait(1.2); };
wait(1);
const rest = snap();
const toeRest = Math.min(rest.LeftToeBase.y, rest.RightToeBase.y) - rest.y;
const kink = (rows, n, from) => { let w = 0; for (let i = Math.max(2, from); i < Math.min(rows.length, from + 6 * FPS / 60); i++) w = Math.max(w, rows[i][n].clone().addScaledVector(rows[i - 1][n], -2).add(rows[i - 2][n]).length() * 100); return w; };
const slides = (rows) => ['Left', 'Right'].map((side) => {
  const toe = `${side}ToeBase`;
  let [sum, run, worst] = [0, 0, 0];
  for (let i = 1; i < rows.length; i++) {
    const down = [rows[i], rows[i - 1]].every((r) => r[toe].y - r.y < toeRest + 0.012);
    if (!down) { run = 0; continue; }
    const s = Math.hypot(rows[i][toe].x - rows[i - 1][toe].x, rows[i][toe].z - rows[i - 1][toe].z) * 100;
    sum += s; run += s; worst = Math.max(worst, run);
  }
  return [sum, worst];
});
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a)) * 180 / Math.PI;
const twist = (rows) => { let w = 0; for (const r of rows) for (const s of ['Left', 'Right']) { const f = r[`${s}Foot`], t = r[`${s}ToeBase`]; w = Math.max(w, Math.abs(angle(Math.atan2(t.x - f.x, t.z - f.z) - r.yaw))); } return w; };
const look = () => { window.view = [c.pos.x + 1.6, c.pos.y + 1.1, c.pos.z + 2.4, c.pos.x, c.pos.y + 0.75, c.pos.z]; }; // the whole of him, feet and all
const out = {};
const f1 = (v) => v.toFixed(1);
const stat = (v) => `mean ${f1(v.reduce((a, b) => a + b, 0) / v.length)}, worst ${f1(Math.max(...v))}`;
for (const [pace, k] of [['walk', 'KeyW'], ['run', 'KeyW+ShiftLeft']]) for (const [move, button] of [['roll', 'Space'], ['strike', 'KeyJ']]) {
  if (only && only !== move) continue;
  const [feet, hips] = [[], []]; const each = [];
  for (let i = 0; i < 16; i++) {
    reset(); keys(k); wait(0.8 + i * 0.045);
    const rows = [];
    for (let n = 0; n < 5; n++) { fr(); rows.push(snap()); }
    const from = rows.length;
    keys(`${k}+${button}`); for (let n = 0; n < 3; n++) { fr(); rows.push(snap()); } keys(k); for (let n = 0; n < 10; n++) { fr(); rows.push(snap()); }
    const each2 = ['LeftFoot', 'RightFoot'].map((n) => kink(rows, n, from));
    each.push(each2.map((v) => Math.round(v)).join('/'));
    feet.push(Math.max(...each2)); hips.push(kink(rows, 'Hips', from));
  }
  out[`${pace} > ${move}`] = `into: ${stat(feet)}; hips ${stat(hips)}; left/right each: ${each.join(' ')}`;
}
if (!only || only === 'turn') for (const [name, k, turn] of [['a quarter left', 'KeyA', 90], ['a quarter right', 'KeyD', -90], ['back and left', 'KeyS+KeyA', 135], ['back and right', 'KeyS+KeyD', -135], ['about', 'KeyS', 180]]) {
  if (pics && pics === 'turn' && k !== 'KeyS' && k !== 'KeyD') continue;
  const [slid, worst, turned, tw] = [[], [], [], []];
  for (let i = 0; i < (pics ? 1 : 4); i++) {
    reset(); wait(i * 0.21);
    const yaw0 = c.yaw; const rows = [snap()]; let done = -1;
    keys(k);
    for (let n = 0; n < FPS * 0.8; n++) {
      fr(); rows.push(snap());
      if (done < 0 && Math.abs(Math.abs(angle(c.yaw - yaw0)) - Math.abs(turn)) < 10) done = (n + 1) / FPS;
      if (pics === 'turn' && n < 28 && n % 4 === 1) { look(); await shot(`turn_${turn}_${String(n).padStart(2, '0')}`); }
    }
    const s = slides(rows); slid.push(s[0][0] + s[1][0]); worst.push(Math.max(s[0][1], s[1][1])); turned.push(done); tw.push(twist(rows));
  }
  if (pics === 'turn') await sheet(`turn_${turn}_`, 7, 0.8);
  out[`turn ${name}`] = `slide of both ${stat(slid)}; the most in one go ${stat(worst)}; turned in ${turned.map((v) => v.toFixed(2)).join(' ')} s; twist ${Math.round(Math.max(...tw))}°`;
}
if (!only || only === 'struck') for (const [name, from] of [['ahead', 0], ['his left', Math.PI / 2], ['behind', Math.PI], ['his right', -Math.PI / 2]]) {
  if (pics && from && from !== Math.PI / 2) continue;
  reset(); wait(1);
  const rows = [snap()]; const at = c.pos.clone(); let steps = 0; const air = [false, false];
  g.combat.hurt(1, false, from);
  const frames = [];
  for (let n = 0; n < FPS * 1.4; n++) {
    fr(); const r = snap(); if (!r.frozen) rows.push(r);
    ['Left', 'Right'].forEach((s, i) => { const up = r[`${s}ToeBase`].y - r.y > toeRest + 0.012; if (up && !air[i]) steps++; air[i] = up; });
    if (pics === 'struck' && n % 10 === 1 && n < 70) { look(); await shot(`struck_${name.replace(' ', '')}_${String(n).padStart(2, '0')}`); }
    if (q.get('list')) frames.push(`${n} ${r.state} ${['Left', 'Right'].map((s) => `${Math.round((r[`${s}ToeBase`].y - r.y - toeRest) * 100)}up ${Math.round((r[`${s}ToeBase`].x - rest.x || r[`${s}ToeBase`].x) * 100)},${Math.round(r[`${s}ToeBase`].z * 100)}`).join(' | ')} hips ${Math.round(r.Hips.x * 100)},${Math.round(r.Hips.y * 100)},${Math.round(r.Hips.z * 100)} at ${Math.round(c.pos.x * 100)},${Math.round(c.pos.z * 100)}`);
  }
  if (pics === 'struck') await sheet(`struck_${name.replace(' ', '')}_`, 7, 0.8);
  const s = slides(rows);
  let most = 0; for (let i = 2; i < rows.length; i++) for (const n of ['LeftFoot', 'RightFoot']) most = Math.max(most, rows[i][n].clone().addScaledVector(rows[i - 1][n], -2).add(rows[i - 2][n]).length() * 100);
  out[`struck from ${name}`] = `feet slid ${f1(s[0][0])} and ${f1(s[1][0])}, the most in one go ${f1(Math.max(s[0][1], s[1][1]))}; lifted ${steps} times; worst kink of a foot ${f1(most)}; carried ${Math.round(Math.hypot(c.pos.x - at.x, c.pos.z - at.z) * 100)}`;
  if (frames.length) out[`struck from ${name}`] = [out[`struck from ${name}`], ...frames];
}
// Coming out of what is sudden, which is where a foot held to the ground is let go of: the worst jolt of a foot in one frame,
// from the press to a second after. A strike pressed with a way; struck on the move, then off some way; struck just after a strike.
if (!only || only === 'out') {
  const jolt = (rows, from = 2) => { let w = 0; for (let i = Math.max(2, from); i < rows.length - 1; i++) for (const n of ['LeftFoot', 'RightFoot']) { const d = (k) => rows[k][n].clone().sub(rows[k - 1][n]); w = Math.max(w, d(i).sub(d(i - 1).add(d(i + 1)).multiplyScalar(0.5)).length() * 100); } return w; };
  const film = (rows, s) => { for (let i = 0; i < s * FPS; i++) { fr(); const r = snap(); if (!r.frozen) rows.push(r); } };
  for (const [name, way] of [['left', 'KeyA'], ['right', 'KeyD'], ['about', 'KeyS']]) {
    const all = [];
    for (let n = 0; n < 4; n++) { reset(); wait(n * 0.2); const rows = [snap()]; keys(`${way}+KeyJ`); film(rows, 0.03); keys(way); film(rows, 0.07); keys(''); film(rows, 1.8); all.push(jolt(rows)); }
    out[`strike pressed with ${name}`] = `foot, in and out: ${stat(all)}`;
  }
  for (const [pace, k] of [['standing', ''], ['walk', 'KeyW'], ['run', 'KeyW+ShiftLeft']]) for (const then of ['', 'KeyW', 'KeyS']) {
    const all = [];
    for (let n = 0; n < 8; n++) { reset(); keys(k); wait(0.6 + n * 0.075); g.combat.hurt(1, false, n * 1.57); wait(0.15); keys(then); const rows = [snap()]; film(rows, 1); all.push(jolt(rows)); }
    out[`${pace}, struck, then ${then || 'nothing'}`] = `foot, from 0.15 s in: ${stat(all)}`;
  }
  const all = [];
  for (let n = 0; n < 8; n++) { reset(); keys('KeyJ'); wait(0.05); keys(''); for (let i = 0; i < FPS * 1.5 && c.state === 'attack'; i++) fr(); wait(0.05 + n * 0.04); const rows = [snap(), (fr(), snap())]; g.combat.hurt(1, false, n * 1.1); film(rows, 0.4); all.push(jolt(rows)); }
  out['struck just after a strike'] = `foot: ${stat(all)}`;
}
keys('');
return out;
