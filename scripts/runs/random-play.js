// Random play: ways, strikes, rolls, blows, tool changes and things used, pressed at random moments in random order, on the
// real game, and every single-frame jolt of a hand, a foot or his head set down with what came before it. The planned
// checks each play what their writer thought of; this finds what nobody did (docs/hero-moves.md, "Random play").
//   npm run play -- "?trials&blind" run=scripts/runs/random-play.js size=160x100     (&seed=2, &n=60, &fps=30, &only=log)
//  - jolt: how far a part is from halfway between where it was a frame before and where it is a frame after (cm), over
//    the ground; the frames of a blow's freeze are left out;
//  - for each change of state and part: how many, the mean, how many past the limit (feet 12, hands and head 25), the worst;
//  - worst: the ten worst with the last presses before them, to play again with &ep=<n>&list.
const q = new URLSearchParams(location.search);
const FPS = +(q.get('fps') ?? 60), seed = +(q.get('seed') ?? 1), N = +(q.get('n') ?? 48);
let [s1, s2] = [seed * 7919, 1];
Math.random = () => (s1 = (s1 * 1103515245 + 12345) % 2147483648) / 2147483648;
const R = () => (s2 = (s2 * 48271) % 2147483647) / 2147483647;
const V = g.camera.position.constructor, c = g.controller;
const send = (code, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code, key: code }));
const fr = () => g.step(1 / FPS, false);
const wait = (s) => { for (let i = 0; i < s * FPS; i++) fr(); };
wait(1);
const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
if (!g.equipment.carried.includes('axe')) { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); }
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};
const boar = g.boars?.list[0];
const NAMES = ['LeftFoot', 'RightFoot', 'LeftHand', 'RightHand', 'Head'];
const LIMIT = { LeftFoot: 12, RightFoot: 12, LeftHand: 25, RightHand: 25, Head: 25 };
const B = Object.fromEntries(NAMES.map((n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return [n, f]; }));
const doing = () => (g.task ? `${g.task.action}:${g.task.phase}` : g.toolSwitch ? 'tool' : g.carried ? `${c.state}+load` : c.state);
const snap = () => { g.heroModel.updateMatrixWorld(true); const r = { st: doing(), t: c.time, frozen: c.hitstopTimer > 0 }; for (const n of NAMES) r[n] = B[n].getWorldPosition(new V()); return r; };
const WAYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyW+ShiftLeft', 'KeyA+ShiftLeft', 'KeyS+ShiftLeft', '', '', '', ''];
const ACTS = ['KeyJ', 'KeyJ', 'KeyJ', 'Space', 'Space', 'hurt', 'hurt', 'KeyQ', 'none', 'none', 'KeyE', 'KeyE'];
const things = ['log', 'mushroom', 'apple'].map((l) => g.level.usables.find((u) => u.label === l)).filter((u) => u?.object).map((u) => ({ u, p: u.object.position.clone(), q: u.object.quaternion.clone(), parent: u.object.parent, x: u.x, z: u.z, h: u.height }));
const open = { x: g.level.spawn.x + 6, z: -1.5 };
const jolts = [];
const only = q.get('only'), one = q.get('ep');
for (let ep = 0; ep < N; ep++) {
  if (one !== null && +one !== ep) continue;
  s2 = ((seed * 104729 + ep * 7919) % 2147483646) + 1; for (let i = 0; i < 5; i++) R();
  // A log, a mushroom or an apple a step away, an angry boar, or open ground.
  const at = things.length ? [...things, null, null, 'boar'][ep % (things.length + 3)] : ep % 3 ? null : 'boar';
  if (only && at?.u?.label !== only && at !== only) continue;
  for (const t of things) if (t.u.taken || g.carried === t.u) { t.parent.attach(t.u.object); t.u.object.position.copy(t.p); t.u.object.quaternion.copy(t.q); Object.assign(t.u, { taken: false, x: t.x, z: t.z, height: t.h }); }
  g.combat.health = 100;
  if (at?.u) g.teleport(at.x + R() - 0.5, 0, at.z - 1.2 - R() * 0.4); else g.teleport(open.x, 0, open.z);
  g.setCamera(at?.u ? Math.PI : -Math.PI / 2, 0.2);
  if (boar) { boar.placeAt(at === 'boar' ? open.x + 3 : open.x + 400, open.z, -Math.PI / 2); boar.mood = at === 'boar' ? 'angry' : 'calm'; }
  g.animator.inertia?.reset?.();
  wait(0.7);
  const rows = [], log = [];
  let held = [];
  const play = (s, press) => { for (let i = 0; i < s * FPS; i++) { fr(); if (i === 1 && press) send(press, false); const r = snap(); if (!r.frozen) rows.push(r); } };
  for (let k = 0; k < 8; k++) {
    for (const h of held) send(h, false);
    held = (k === 0 && at?.u ? '' : WAYS[Math.floor(R() * WAYS.length)]).split('+').filter(Boolean);
    for (const h of held) send(h, true);
    const a = k === 0 && at?.u ? 'KeyE' : ACTS[Math.floor(R() * ACTS.length)];
    log.push([rows.length, `${held.join('+') || '-'}/${a}`]);
    if (a === 'hurt') g.combat.hurt(1, R() < 0.2, R() * 6.28); else if (a !== 'none') send(a, true);
    // (Something begun with E is now and then left to go its whole way.)
    play(a === 'KeyE' && R() < 0.6 ? 4.5 : 0.06 + R() * 0.55, a !== 'hurt' && a !== 'none' ? a : null);
    if (a !== 'hurt' && a !== 'none') send(a, false);
  }
  for (const h of held) send(h, false);
  play(1);
  for (let i = 2; i < rows.length - 1; i++) for (const n of NAMES) {
    const j = rows[i][n].clone().multiplyScalar(2).sub(rows[i - 1][n]).sub(rows[i + 1][n]).length() * 50 * (FPS < 60 ? (FPS / 60) : 1);
    const [from, to] = [rows[i - 1].st, rows[i].st];
    jolts.push({ j, n, what: from !== to ? `${from} > ${to}` : rows[i].t < 0.15 && /attack|dodge|hit/.test(to) ? `early ${to}` : `in ${to}`, say: () => `ep ${ep}, frame ${i}, ${n}, ${from} > ${to} ${rows[i].t.toFixed(2)}, after ${log.filter((l) => l[0] <= i).slice(-3).map((l) => l[1]).join(' ')}` });
  }
}
const past = jolts.filter((e) => !(e.j <= LIMIT[e.n]));
const by = {};
for (const e of past) (by[`${e.what}, ${e.n.replace(/Left|Right/, '')}`] ??= []).push(e.j);
return {
  frames: jolts.length / NAMES.length,
  'past the limit': past.length,
  where: Object.fromEntries(Object.entries(by).sort((a, b) => Math.max(...b[1]) - Math.max(...a[1])).map(([k, v]) => [k, `${v.length}, worst ${Math.max(...v).toFixed(0)}`])),
  worst: past.sort((a, b) => b.j - a.j).slice(0, 14).map((e) => `${e.j.toFixed(0)} cm: ${e.say()}`),
};
