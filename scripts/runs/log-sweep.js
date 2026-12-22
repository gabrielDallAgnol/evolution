// The log taken from many places, as the game does it: is it taken, and if not, why. docs/hero-moves.md.
// npm run play -- "?trials" run=scripts/runs/log-sweep.js   (add &sweep=nudged or &sweep=round for half of it, &sweep=quick for 20 cases)
// For each case the log is turned, the hero is put somewhere round it facing some way, E is pressed, and the game's
// own code does the rest. At the moment the lift reaches its contact it notes how far the further palm is from its end
// face, how far he stands from the spot the move was made for, and how far he is turned from square to the log.
// The animals hold still: this asks about him and the log.
for (const herd of [g.boars, g.rabbits, g.slimes]) if (herd) herd.update = () => {};
const log = g.level.usables.find((u) => u.label === 'log');
const obj = log.object;
const home = { x: log.x, z: log.z, ry: obj.rotation.y };
const V = (x = 0, y = 0, z = 0) => new (g.camera.position.constructor)(x, y, z);
const warns = [];
const warn = console.warn;
console.warn = (...a) => { warns.push(a.join(' ')); warn(...a); };
const deg = (r) => (r * 180) / Math.PI;
let hips = null;
g.heroModel.traverse((o) => { if (!hips && o.isBone && /Hips$/.test(o.name)) hips = o; });
// Which way his hips face (the model's root keeps its own turn; the body is turned below it).
const yawOf = () => { const d = V(); hips.getWorldDirection(d); return Math.atan2(d.x, d.z); };
const cases = [];
// From every side, near and far, the log square and askew; and some starting already turned away.
for (const turn of [0, 25, 60, 90, 140]) for (const from of [0, 45, 90, 135, 180, 225, 270, 315]) for (const far of [0.5, 1.4]) cases.push({ turn, from, far, along: 0, across: 0 });
// And the log not where he judged it as he walked up (ground that is not flat, a stand he could not reach): moved
// along its length and across it, in centimetres, as he arrives. He must put it right at the touch, or leave it.
for (const along of [-10, -6, -3, 3, 6, 10]) for (const across of [-6, 0, 6]) cases.push({ turn: 35, from: 0, far: 1.2, along, across });
for (const across of [-12, -9, 9, 12]) cases.push({ turn: 35, from: 0, far: 1.2, along: 0, across });
// And he himself turned off square as the lift begins (a turn that ran out of time), in degrees.
for (const twist of [-20, -12, -6, 6, 12, 20]) cases.push({ turn: 35, from: 0, far: 1.2, along: 0, across: 0, twist });
// "?trials&sweep=nudged" tries only the log moved as he arrives; "sweep=round", only the turns and sides.
const only = new URLSearchParams(location.search).get('sweep');
// "&frame=0.05": each frame that long, as on a slow machine (the game takes at most 0.05 s a frame). At 1/60 s the
// lift was taken every time while the owner's browser, at slow frames, judged the hands 11 cm past the log.
const frame = Number(new URLSearchParams(location.search).get('frame') ?? 1 / 60);
// ("?blind": nothing drawn, for a machine with no graphics chip: the 20 quick cases in 11 s; drawn, one did not end in 5 minutes.)
const draws = !new URLSearchParams(location.search).has('blind');
// ("sweep=quick": the turns from four sides, near only, when the machine is busy.)
const nudged = (c) => !!(c.along || c.across || c.twist);
const chosen = cases.filter((c) => !only || (only === 'quick' ? !nudged(c) && c.from % 90 === 0 && c.far < 1 : (only === 'nudged') === nudged(c)));
const rows = [];
for (const c of chosen) {
  // Put the log back and turned; put the hero down.
  obj.rotation.y = home.ry + (c.turn * Math.PI) / 180;
  obj.visible = true;
  if (obj.parent !== g.level.group) g.level.group.attach(obj);
  obj.position.set(home.x, obj.position.y, home.z);
  Object.assign(log, { x: home.x, z: home.z, taken: false });
  const a = (c.from * Math.PI) / 180;
  g.teleport(home.x + Math.sin(a) * c.far, 0, home.z + Math.cos(a) * c.far);
  go(0.4);
  if (g.carried) {
    // (Struck by an animal as he put it down, he kept it, and the 101 cases after that one were passed over as "elsewhere".)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' })); go(1 / 60);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' }));
    for (let f = 0; f < 360 && (g.task || g.carried); f++) go(1 / 60);
    if (g.carried) { rows.push({ ...c, result: 'already carrying' }); continue; }
    Object.assign(log, { x: home.x, z: home.z, taken: false });
    obj.position.set(home.x, obj.position.y, home.z);
    obj.rotation.y = home.ry + (c.turn * Math.PI) / 180;
    g.teleport(home.x + Math.sin(a) * c.far, 0, home.z + Math.cos(a) * c.far);
    go(0.4);
  }
  const w0 = warns.length;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' })); go(1 / 60);
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' }));
  let row = { ...c, result: 'no task' };
  let atContact = null, approach = 0, turnS = 0, other = null, settled = null, takeCm = null, lastOff = NaN;
  for (let f = 0; f < 8 / frame; f++) {
    const t = g.task;
    if (t && t.usable !== log) { other = t.usable.label; break; }
    if (t && t.phase === 'act' && c.twist && !c.nudged) {
      c.nudged = true;
      // (Turned again each frame of the first moment, as if he had stopped turning there.)
      g.heroYaw = Math.atan2(t.toward.x, t.toward.y) + (c.twist * Math.PI) / 180;
    }
    if (t && t.phase === 'act' && (c.along || c.across) && !c.nudged) {
      c.nudged = true;
      const ax = V(1, 0, 0).transformDirection(obj.matrixWorld).setY(0).normalize();
      const by = V(ax.x * c.along + -ax.z * c.across, 0, ax.z * c.along + ax.x * c.across).multiplyScalar(0.01);
      obj.position.add(by);
      log.x += by.x; log.z += by.z;
    }
    if (t && !atContact) {
      if (t.phase === 'approach') approach += frame;
      if (t.phase === 'turn') turnS += frame;
    }
    if (t && t.settle && !settled) settled = { tries: t.settle.tries, logCm: +(t.settle.log.distanceTo(t.settle.logTo) * 100).toFixed(1), feetCm: +(t.settle.body.distanceTo(t.settle.bodyTo) * 100).toFixed(1) };
    if (t && t.settle) settled.tries = t.settle.tries;
    if (log.taken && takeCm === null) takeCm = +(window.__TAKEN_OFF__ * 100).toFixed(1);
    // (Measured every frame before the touch and kept from the last: once taken, the game carries it where the move has it.)
    if (t && !t.contactDone && t.phase === 'act') lastOff = window.__PALMS_OFF__(obj);
    if (t && t.contactDone && !atContact) {
      const p = g.heroModel.getWorldPosition(V());
      const sq = Math.atan2(t.toward.x, t.toward.y);
      let dy = yawOf() - sq; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      atContact = { palmCm: +(lastOff * 100).toFixed(1), standCm: +(Math.hypot(p.x - t.stand.x, p.z - t.stand.y) * 100).toFixed(1), yawDeg: +deg(dy).toFixed(1) };
    }
    if (!t && f > 2) break;
    g.step(frame, draws);
  }
  if (other) { rows.push({ ...c, result: `went to the ${other}, nearer` }); for (let f = 0; f < 600 && g.task; f++) go(1 / 60); continue; }
  row = { ...c, taken: !!g.carried, settled, palmAtTakeCm: takeCm, approachS: +approach.toFixed(2), turnS: +turnS.toFixed(2), ...(atContact ?? { contact: 'never' }), warn: warns.slice(w0).join(' | ') };
  rows.push(row);
  // Put it down again, so the next case starts empty-handed.
  if (g.carried) {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' })); go(1 / 60);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' }));
    for (let f = 0; f < 60 * 6 && (g.task || g.carried); f++) go(1 / 60);
  }
}
console.warn = warn;
const tried = rows.filter((r) => !r.result);
const frameMs = Math.round(frame * 1000);
const missed = tried.filter((r) => !r.taken);
const mended = tried.filter((r) => r.settled).map((r) => `along ${r.along} across ${r.across}${r.twist ? ` turned ${r.twist}°` : ''}: first ${r.palmCm} cm off, ${r.taken ? `taken at ${r.palmAtTakeCm} cm` : 'LEFT'} after ${r.settled.tries} settle(s), log slid ${r.settled.logCm} cm, feet ${r.settled.feetCm} cm`);
saves['scratch/log-sweep.json'] = JSON.stringify(rows, null, 1);
return { frameMs, cases: tried.length, elsewhere: rows.length - tried.length, taken: tried.length - missed.length, worstPalmAtTakingCm: Math.max(...tried.map((r) => r.palmAtTakeCm ?? 0)), worstYawDeg: Math.max(...tried.map((r) => Math.abs(r.yawDeg ?? 0))), mended, missed: missed.map((r) => `turn ${r.turn} from ${r.from} far ${r.far} along ${r.along} across ${r.across}: palm ${r.palmCm ?? '-'} cm, stand ${r.standCm ?? '-'} cm, yaw ${r.yawDeg ?? '-'}°, approach ${r.approachS} s, turn ${r.turnS} s ${r.warn ? '— ' + r.warn : ''}`) };
