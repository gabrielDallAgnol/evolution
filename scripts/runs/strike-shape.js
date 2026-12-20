// The shape of a strike on the stage, for fine adjustments: how far his chest leans forward at the most (degrees from
// upright, toward where his hips face), how far behind his hips the rear ankle goes at the most and how far ahead the
// front one (cm, along the way his hips face), how low his hips go, and the right hand's speed through the last
// 0.25 s (m/s, each frame).
//   npm run play -- "?stage&moves=genshin main strike 1,genshin main strike 2" run=scripts/runs/strike-shape.js
for (let i = 0; i < 300 && !window.__STAGE__; i++) await new Promise((r) => setTimeout(r, 100));
const S = window.__STAGE__;
const out = {};
const V = (b) => b.getWorldPosition(new (b.position.constructor)());
for (const name of new URLSearchParams(location.search).get('moves').split(',')) {
  const move = await (await fetch(`/assets/hero/moves/hero_base/${name.replace(/ /g, '_')}.json`, { cache: 'no-store' })).json();
  const [hips, chest, neck, la, ra, hand] = ['Hips', 'Spine2', 'Neck', 'LeftFoot', 'RightFoot', 'RightHand'].map((n) => S.bone(n));
  let lean = 0, back = 0, front = 0, low = Infinity, last = null; const speeds = [];
  const n = Math.round(move.duration * 60);
  for (let f = 0; f <= n; f++) {
    await S.poseMove(name, f / 60);
    const q = hips.getWorldQuaternion(new (hips.quaternion.constructor)());
    const fwd = new (hips.position.constructor)(0, 0, 1).applyQuaternion(q); fwd.y = 0; fwd.normalize();
    const up = V(neck).sub(V(chest)).normalize();
    lean = Math.max(lean, (Math.atan2(up.dot(fwd), up.y) * 180) / Math.PI);
    const h = V(hips);
    for (const a of [la, ra]) { const d = V(a).sub(h).dot(fwd) * 100; back = Math.min(back, d); front = Math.max(front, d); }
    low = Math.min(low, h.y * 100);
    const p = V(hand);
    if (last && f > n - 15) speeds.push(+(p.distanceTo(last) * 60).toFixed(1));
    last = p;
  }
  out[name] = { seconds: +move.duration.toFixed(2), 'chest leans forward at the most (deg)': Math.round(lean), 'rear ankle behind his hips at the most (cm)': Math.round(-back), 'front ankle ahead (cm)': Math.round(front), 'hips at their lowest (cm up)': Math.round(low), 'hand in the last quarter second (m/s)': speeds.join(' ') };
}
return out;
