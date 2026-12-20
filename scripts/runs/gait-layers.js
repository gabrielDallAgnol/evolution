// What the game adds to a walk and run, bone by bone: each frame of play is set beside the moment of the move as
// made that it is nearest to, and each bone's turn away from that moment is kept (degrees, usual and most). A bone
// the game leaves alone reads under a degree. For finding which of the animator's layers changes a move.
//   npm run play -- "?gait=genshin" run=scripts/runs/gait-layers.js          (his own: "?" and &moves=walk,run)
const q = new URLSearchParams(location.search);
const prefix = q.get('gait');
const files = prefix ? { walk: `${prefix}_walk`, run: `${prefix}_run` } : { walk: 'walk', run: 'run' };
const bones = new Map();
g.heroModel.traverse((o) => { if (o.isBone && !bones.has(o.name)) bones.set(o.name, o); });
const ang = (a, b) => { const d = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]); return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI; };
const out = {};
for (const [name, keys] of [['walk', ['KeyW']], ['run', ['KeyW', 'ShiftLeft']]]) {
  const move = await (await fetch(`/assets/hero/moves/hero_base/${files[name]}.json`, { cache: 'no-store' })).json();
  const names = move.bones.filter((b) => bones.has(b));
  // The move at four moments a frame, so that the nearest is near.
  const made = [];
  for (let i = 0; i < move.frames.length; i++) for (let s = 0; s < 4; s++) {
    const a = move.frames[i], b = move.frames[(i + 1) % move.frames.length], t = s / 4;
    made.push(names.map((n) => { const k = 3 + move.bones.indexOf(n) * 4; const x = a.slice(k, k + 4), y = b.slice(k, k + 4); const sign = x[0] * y[0] + x[1] * y[1] + x[2] * y[2] + x[3] * y[3] < 0 ? -1 : 1; const m = x.map((v, j) => v * (1 - t) + sign * y[j] * t); const l = Math.hypot(...m); return m.map((v) => v / l); }));
  }
  const legs = names.map((n, i) => (/UpLeg|Leg$/.test(n) ? i : -1)).filter((i) => i >= 0);
  for (const k of keys) window.dispatchEvent(new KeyboardEvent('keydown', { code: k, key: k }));
  go(2);
  const sum = names.map(() => 0), most = names.map(() => 0);
  const frames = 180;
  for (let f = 0; f < frames; f++) {
    go(1 / 60);
    const now = names.map((n) => bones.get(n).quaternion.toArray());
    let best = 0, least = Infinity;
    made.forEach((m, i) => { let d = 0; for (const j of legs) d += ang(now[j], m[j]); if (d < least) { least = d; best = i; } });
    names.forEach((n, j) => { const d = ang(now[j], made[best][j]); sum[j] += d; if (d > most[j]) most[j] = d; });
  }
  for (const k of keys) window.dispatchEvent(new KeyboardEvent('keyup', { code: k, key: k }));
  go(1.5);
  out[name] = Object.fromEntries(names.map((n, j) => [n.replace('mixamorig', ''), [+(sum[j] / frames).toFixed(1), +most[j].toFixed(1)]]).filter(([n, v]) => v[1] >= 2 && !/Hand\w/.test(n)).sort((a, b) => b[1][0] - a[1][0]).map(([n, v]) => [n, `usual ${v[0]}, most ${v[1]}`]));
  const fingers = names.map((n, j) => (/Hand\w/.test(n) ? sum[j] / frames : -1)).filter((v) => v >= 0);
  out[name]['(fingers, usual)'] = +(fingers.reduce((a, b) => a + b, 0) / fingers.length).toFixed(1);
}
// Clips still in the mixer that the animator no longer holds, and their weight: any with weight is mixed into every pose.
{
  const a = g.animator, live = new Set();
  for (const c of a.clips.values()) { live.add(c.upper); live.add(c.lower); }
  const left = a.glb.mixer._actions.filter((x) => !live.has(x) && a.glb.mixer._isActiveAction(x));
  out['clips left in the mixer'] = `${left.length}, with weight: ${left.filter((x) => x.getEffectiveWeight() > 0).map((x) => x.getClip().name).join(' ') || 'none'}`;
}
return out;
