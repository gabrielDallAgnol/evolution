// What being struck, thrown and rolling feel like, in numbers: whether a press made at any moment of a roll, a stagger,
// a freeze or lying on the ground is kept and does its one act (and when, seconds from the start), what a double tap of
// the roll does, where the head goes for a blow from each side, how far a part's movement in one frame stands out from
// the frames round it (cm: a jolt) and how far each foot slides on the ground, through a stagger, a throw and a roll,
// and that a faint still ends in the cave.
//   npm run play -- "?fair&blind" at=-120,10 run=scripts/runs/hurt-felt.js size=160x100          (&fps=30 for uneven play)
const q = new URLSearchParams(location.search);
const FPS = +(q.get('fps') ?? 60);
const V = g.camera.position.constructor;
const c = g.controller;
const send = (code, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code, key: code }));
const fr = () => g.step(1 / FPS, false);
const press = (code) => { send(code, true); fr(); send(code, false); };
const wait = (s) => { for (let i = 0; i < s * FPS; i++) fr(); };
const NAMES = ['Hips', 'Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'];
const parts = NAMES.map((n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; });
const home = { ...g.body };
const back = () => { wait(3.2); g.teleport(home.x, home.y, home.z); g.combat.health = 100; wait(0.6); };
wait(1);
const out = {};

// ----- presses -----
/** Begin something, press a key so many seconds later (or several), and see how many of an act begin, and when. */
const kept = (begin, at, key, want) => {
  begin();
  let t = 1 / FPS;
  let was = { state: c.state, time: c.time };
  const starts = [];
  const presses = [at].flat();
  for (let n = 0; t < 4; ) {
    if (n < presses.length && t >= presses[n] - 1e-6) { n++; press(key); } else fr();
    t += 1 / FPS;
    if (c.state === want && (was.state !== want || c.time < was.time - 0.05)) starts.push(t.toFixed(2));
    was = { state: c.state, time: c.time };
  }
  back();
  return `${presses.join(' and ')} -> ${starts.length ? starts.join(', ') : 'nothing'}`;
};
const roll = () => press('Space');
const struck = () => { g.combat.hurt(1); fr(); };
const thrown = () => { g.combat.hurt(1, true); fr(); };
out['struck, then roll'] = [0.03, 0.1, 0.25, 0.4].map((t) => kept(struck, t, 'Space', 'dodge'));
out['struck, then strike'] = [0.03, 0.1, 0.25, 0.4].map((t) => kept(struck, t, 'KeyJ', 'attack'));
out['roll, then roll (0.05 is a double tap)'] = [0.05, 0.2, 0.4].map((t) => kept(roll, t, 'Space', 'dodge'));
out['roll, then strike'] = [0.05, 0.2, 0.4].map((t) => kept(roll, t, 'KeyJ', 'attack'));
out['roll, then strike pressed four times'] = kept(roll, [0.1, 0.2, 0.3, 0.4], 'KeyJ', 'attack');
// A tool, a use and the shield must not wait for the end of a stagger or a roll: when he is out of it, seconds from the start.
const outOf = (begin, at, code) => {
  begin();
  const state = c.state;
  let t = 1 / FPS;
  while (t < at) { fr(); t += 1 / FPS; }
  send(code, true); fr(); send(code, false);
  for (; t < 3 && c.state === state; t += 1 / FPS) fr();
  back();
  return `${at} -> out at ${t.toFixed(2)}`;
};
for (const [name, begin] of [['struck', struck], ['roll', roll]]) out[`${name}, then a tool; and nothing`] = [outOf(begin, 0.35, 'KeyQ'), outOf(begin, 0.35, 'F24')];
out['thrown, then roll'] = [0.05, 0.6, 1.5, 2.2].map((t) => kept(thrown, t, 'Space', 'dodge'));
out['thrown, then strike'] = [0.6, 2.2].map((t) => kept(thrown, t, 'KeyJ', 'attack'));

// ----- blows from each side -----
const where = (o) => g.heroModel.worldToLocal(o.getWorldPosition(new V()));
for (const [name, from] of [['ahead', 0], ['his left', Math.PI / 2], ['behind', Math.PI], ['his right', -Math.PI / 2]]) {
  const from0 = where(parts[1]);
  g.combat.hurt(1, false, from);
  let far = new V();
  for (let i = 0; i < 0.6 * FPS; i++) { fr(); g.heroModel.updateMatrixWorld(true); const d = where(parts[1]).sub(from0); if (d.length() > far.length()) far = d; }
  out[`struck from ${name}: head goes (left, up, ahead, cm)`] = far.toArray().map((v) => Math.round(v * 100)).join(', ');
  back();
}

// ----- jolts and feet -----
const watch = (name, begin, seconds) => {
  const rows = [];
  begin();
  for (let i = 0; i < seconds * FPS; i++) { fr(); g.heroModel.updateMatrixWorld(true); rows.push({ s: c.state, frozen: c.hitstopTimer > 0, y: c.pos.y, at: parts.map((p) => p.getWorldPosition(new V())) }); }
  const r = rows.filter((x) => !x.frozen);
  const step = (i, k) => r[i].at[k].clone().sub(r[i - 1].at[k]);
  const jolts = [];
  for (let i = 2; i < r.length - 1; i++) for (let k = 0; k < NAMES.length; k++) jolts.push([step(i, k).sub(step(i - 1, k).add(step(i + 1, k)).multiplyScalar(0.5)).length() * 100, `${NAMES[k]} at ${(i / FPS).toFixed(2)} (${r[i].s})`]);
  jolts.sort((a, b) => b[0] - a[0]);
  const slid = [4, 5].map((k) => { let sum = 0; for (let i = 1; i < r.length; i++) if (r[i].at[k].y - r[i].y < 0.12 && r[i - 1].at[k].y - r[i - 1].y < 0.12) { const d = step(i, k); sum += Math.hypot(d.x, d.z) * 100; } return Math.round(sum); });
  out[name] = `${jolts.slice(0, 3).map(([j, s]) => `${j.toFixed(1)} cm ${s}`).join('; ')}; feet slid ${slid.join(' and ')} cm`;
  back();
};
watch('stagger', () => g.combat.hurt(1), 1.4);
watch('thrown', () => g.combat.hurt(1, true), 3.4);
watch('roll', roll, 1.2);

// ----- a faint -----
g.combat.health = 4;
g.combat.hurt(50, true);
let least = 1, lying = 0;
for (let i = 0; i < 8 * FPS; i++) { fr(); if (i === FPS) lying = Math.round((parts[1].getWorldPosition(new V()).y - c.pos.y) * 100); }
out.faint = `head ${lying} cm up a second after; then at ${g.body.x.toFixed(1)}, ${g.body.z.toFixed(1)}, health ${g.combat.health}, ${c.state}`;
return out;
