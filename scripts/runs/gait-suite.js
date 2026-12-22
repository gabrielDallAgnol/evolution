// His feet through every start, stop and turn, each from six moments of a stride (a fault that shows at one moment in
// six is missed by one try):
//   npm run play -- "?fair&blind" run=scripts/runs/gait-suite.js size=160x100     (&only=stop: only the cases so named)
// For each case, in cm:
//  - step: the furthest an ankle goes in one frame, and pop: how far that stands out from the frames either side, the
//    most and the mean of the six (a foot put somewhere else at once; over 6 is counted under "pops");
//  - slide: how far the toes go along the ground while they are on it, the mean of the six in all, and the worst single one.
// And for a strike and a roll begun from a walk and a run at eight moments: the kink (the change of a foot's step from
// one frame to the next) going in and coming out. docs/gait-reference.md, "The feet's hold on the ground".
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const held = new Set();
const keys = (s) => {
  const want = new Set(s ? s.split('+') : []);
  for (const k of [...held]) if (!want.has(k)) { key(k, false); held.delete(k); }
  for (const k of want) if (!held.has(k)) { key(k, true); held.add(k); }
};
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const B = Object.fromEntries(['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].map((n) => [n, bone(n)]));
const V = B.LeftFoot.position.constructor;
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {}; // (a boar otherwise knocks him down on the way)
const wait = (s) => { for (let i = 0; i < Math.round(s * 60); i++) g.step(1 / 60, false); };
const snap = () => { g.heroModel.updateMatrixWorld(true); return { y: g.controller.pos.y, state: g.controller.state, ...Object.fromEntries(Object.entries(B).map(([n, b]) => [n, b.getWorldPosition(new V())])) }; };
const record = (k, s, rows = []) => { keys(k); for (let i = 0; i < Math.round(s * 60); i++) { g.step(1 / 60, false); rows.push(snap()); } return rows; };
const reset = () => { keys(''); g.teleport(g.level.spawn.x + 6, 0, -1.5); g.setCamera(-Math.PI / 2, 0.2); g.animator.inertia?.reset(); keys('KeyW'); wait(0.12); keys(''); wait(0.9); };
wait(1);
const rest = snap();
const toeRest = Math.min(rest.LeftToeBase.y, rest.RightToeBase.y) - rest.y;
const judge = (rows) => {
  let [step, pop, pops, slide, worst] = [0, 0, 0, 0, 0];
  for (const side of ['Left', 'Right']) {
    const [foot, toe] = [`${side}Foot`, `${side}ToeBase`];
    const moved = rows.map((r, i) => (i ? r[foot].distanceTo(rows[i - 1][foot]) * 100 : 0));
    const down = (r) => r[toe].y - r.y < toeRest + 0.012;
    let run = 0;
    for (let i = 2; i < rows.length - 1; i++) {
      const out = moved[i] - Math.max(moved[i - 1], moved[i + 1]);
      [step, pop] = [Math.max(step, moved[i]), Math.max(pop, out)];
      if (out > 6) pops++;
      if (down(rows[i]) && down(rows[i - 1])) {
        const s = Math.hypot(rows[i][toe].x - rows[i - 1][toe].x, rows[i][toe].z - rows[i - 1][toe].z) * 100;
        [run, slide] = [run + s, slide + s];
        worst = Math.max(worst, run);
      } else run = 0;
    }
  }
  return { step, pop, pops, slide, worst };
};
const RUN = 'KeyW+ShiftLeft';
const CASES = {
  'stand > walk': (k) => { wait(k * 0.13); return record('KeyW', 0.8); },
  'stand > run': (k) => { wait(k * 0.13); return record(RUN, 0.8); },
  'walking': () => { keys('KeyW'); wait(1.2); return record('KeyW', 0.8); },
  'running': () => { keys(RUN); wait(1); return record(RUN, 0.8); },
  'walk > run': (k) => { keys('KeyW'); wait(1 + k * 0.1); return record(RUN, 0.6); },
  'run > walk': (k) => { keys(RUN); wait(0.9 + k * 0.11); return record('KeyW', 0.6); },
  'walk > stop': (k) => { keys('KeyW'); wait(1 + k * 0.1); return record('', 0.9); },
  'run > stop': (k) => { keys(RUN); wait(0.9 + k * 0.11); return record('', 0.9); },
  'running, a quarter turn': (k) => { keys(RUN); wait(0.9 + k * 0.11); return record('KeyD+ShiftLeft', 0.7); },
  'running, about turn': (k) => { keys(RUN); wait(0.9 + k * 0.11); return record('KeyS+ShiftLeft', 0.8); },
  'walking, about turn': (k) => { keys('KeyW'); wait(0.9 + k * 0.17); return record('KeyS', 0.8); },
  'stand > back': (k) => { wait(k * 0.13); return record('KeyS', 0.8); },
};
const only = new URLSearchParams(location.search).get('only');
const out = {};
for (const [name, play] of Object.entries(CASES)) {
  if (only && !name.includes(only)) continue;
  const all = [];
  for (let k = 0; k < 6; k++) { reset(); all.push(judge(play(k))); }
  const most = (q) => Math.max(...all.map((j) => j[q])).toFixed(1);
  const mean = (q) => (all.reduce((sum, j) => sum + j[q], 0) / 6).toFixed(1);
  out[name] = `step ${most('step')}, pop ${most('pop')} (mean ${mean('pop')}), pops ${mean('pops')}; slide ${mean('slide')}, worst ${most('worst')}`;
}
const kink = (rows, from, n) => {
  let w = 0;
  for (const f of ['LeftFoot', 'RightFoot']) for (let i = Math.max(2, from); i < Math.min(rows.length, from + n); i++) w = Math.max(w, rows[i][f].clone().addScaledVector(rows[i - 1][f], -2).add(rows[i - 2][f]).length() * 100);
  return w;
};
for (const [pace, k] of [['walk', 'KeyW'], ['run', RUN]]) for (const [move, button, state] of [['strike', 'KeyJ', 'attack'], ['roll', 'Space', 'dodge']]) {
  const name = `${pace} > ${move}`;
  if (only && !name.includes(only)) continue;
  const [into, outOf] = [[], []];
  for (let i = 0; i < 8; i++) {
    reset(); keys(k); wait(0.8 + i * 0.09);
    const rows = record(k, 0.1);
    const from = rows.length;
    record(`${k}+${button}`, 0.05, rows); record(k, 1.4, rows);
    into.push(kink(rows, from, 6));
    outOf.push(kink(rows, rows.findIndex((r, j) => j > from + 3 && r.state !== state), 8));
  }
  const said = (v) => `mean ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)}, worst ${Math.max(...v).toFixed(1)}`;
  out[name] = `kink going in: ${said(into)}; coming out: ${said(outOf)}`;
}
// A strike played just as it was made (a tried character's, or `?plain`: the feet are not fitted to the ground), then a
// stop: how far a foot is shown from where the clips have it afterwards. An old hold taken up again dragged it 10 to 48 cm.
if (!only || 'strike as made'.includes(only)) {
  const lock = g.animator.footLock;
  let [far, wasPlain] = [0, 0];
  for (const k of ['KeyW', RUN]) for (let i = 0; i < 4; i++) {
    reset(); keys(k); wait(0.8 + i * 0.16);
    g.animator.strikeAsMade = true;
    keys('KeyJ'); wait(0.1); keys('');
    for (let n = 0; n < 200 && g.controller.state === 'attack'; n++) { g.animator.strikeAsMade = true; g.step(1 / 60, false); if (g.animator.plainGait) wasPlain++; }
    g.animator.strikeAsMade = false;
    for (let n = 0; n < 12; n++) { g.step(1 / 60, false); for (const l of lock) far = Math.max(far, l.off.length() * 100); }
  }
  out['strike as made > stop'] = `a foot held at most ${far.toFixed(1)} cm from where the clips have it (${wasPlain} frames as made)`;
}
keys('');
return out;
