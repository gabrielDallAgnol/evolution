// A strike in play beside the move as made, bone by bone: he strikes three times in a row (each press as soon as the
// game takes it), and every frame of each strike is set beside the same moment of its move. Gives, for each strike,
// its length in play and as made, when the blow landed, and each bone's turn away from the move (degrees, usual and
// most, the first `skip` seconds left out: a join by inertia from standing or from the strike before is still being
// taken up there). Ends with the clips left in the mixer that the animator no longer holds: must be none.
//   npm run play -- "?fair&strike=genshin" run=scripts/runs/strike-layers.js      (his own: "?fair")
const q = new URLSearchParams(location.search);
const prefix = q.get('strike');
const skip = +(q.get('skip') ?? 0.2);
const file = (n) => (prefix ? `${prefix}_strike_${n}`.replace(/ /g, "_") : `combat_strike_${n}`);
const bones = new Map();
g.heroModel.traverse((o) => { if (o.isBone && !bones.has(o.name)) bones.set(o.name, o); });
const ang = (a, b) => { const d = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]); return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI; };
const moves = [];
// (A set may have two strikes: the third place of the combo then goes round to the first.)
for (const n of [1, 2, 3]) { const got = await fetch(`/assets/hero/moves/hero_base/${file(n)}.json`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null); if (got) moves.push(got); }
const at = (move, names, t) => {
  const f = Math.min(move.frames.length - 1.0001, Math.max(0, t * move.fps)), i = Math.floor(f), u = f - i;
  return names.map((n) => { const k = 3 + move.bones.indexOf(n) * 4; const x = move.frames[i].slice(k, k + 4), y = move.frames[i + 1].slice(k, k + 4); const s = x[0] * y[0] + x[1] * y[1] + x[2] * y[2] + x[3] * y[3] < 0 ? -1 : 1; const m = x.map((v, j) => v * (1 - u) + s * y[j] * u); const l = Math.hypot(...m); return m.map((v) => v / l); });
};
const tap = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); go(1 / 60); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
// (With the axe in his hand unless `&bare`: the strikes are for a weapon.)
if (!q.has('bare')) {
  const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
  if (!g.equipment.carried.includes('axe')) { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); }
  for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { tap('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
}
go(1.5);
const out = { held: g.equipment.held };
const ctl = g.controller;
let step = -1, row = null, wasTime = 0;
const begin = () => tap('KeyJ');
begin();
for (let f = 0; f < 60 * 8; f++) {
  go(1 / 60);
  if (ctl.state !== 'attack') { if (row) break; continue; }
  if (ctl.comboStep !== step || ctl.time < wasTime - 0.2) {
    if (step === moves.length - 1) break;
    step = ctl.comboStep;
    const move = moves[step], names = move.bones.filter((b) => bones.has(b));
    row = out[`strike ${step + 1}`] = { move, names, sum: names.map(() => 0), most: names.map(() => 0), n: 0, frames: 0, last: 0 };
  }
  wasTime = ctl.time;
  row.frames++;
  row.last = ctl.time;
  const t = ctl.time * row.move.duration;
  // (The next is asked for as soon as this one's blow has landed, as a player pressing in rhythm.)
  if (row.move.contact !== undefined ? t > row.move.contact + 0.05 && !row.asked : ctl.time > 0.5 && !row.asked) { row.asked = true; begin(); }
  if (t < skip) continue;
  const made = at(row.move, row.names, t);
  row.names.forEach((n, j) => { const d = ang(bones.get(n).quaternion.toArray(), made[j]); row.sum[j] += d; if (d > row.most[j]) row.most[j] = d; });
  row.n++;
}
for (const [name, r] of Object.entries(out)) {
  if (!r.names) continue;
  const per = Object.fromEntries(r.names.map((n, j) => [n.replace('mixamorig', ''), [+(r.sum[j] / Math.max(1, r.n)).toFixed(1), +r.most[j].toFixed(1)]]).filter(([n, v]) => v[1] >= 2 && !/Hand\w/.test(n)).sort((a, b) => b[1][0] - a[1][0]).slice(0, 8).map(([n, v]) => [n, `usual ${v[0]}, most ${v[1]}`]));
  const all = r.names.map((n, j) => r.sum[j] / Math.max(1, r.n));
  out[name] = { 'seconds as made': r.move.duration, 'seconds in play (to the next strike or its end)': +(r.frames / 60).toFixed(2), 'share of the move played': +r.last.toFixed(2), 'frames measured': r.n, 'all bones, usual': +(all.reduce((a, b) => a + b, 0) / all.length).toFixed(2), 'worst bones': per };
}
{
  const a = g.animator, live = new Set();
  for (const c of a.clips.values()) { live.add(c.upper); live.add(c.lower); }
  const left = a.glb.mixer._actions.filter((x) => !live.has(x) && a.glb.mixer._isActiveAction(x));
  out['clips left in the mixer'] = `${left.length}, with weight: ${left.filter((x) => x.getEffectiveWeight() > 0).map((x) => x.getClip().name).join(' ') || 'none'}`;
}
return out;
