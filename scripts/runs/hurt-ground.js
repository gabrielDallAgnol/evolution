// How high off the ground (cm) the lowest of the hero's real skin is through a roll, a fall and getting up, by seconds
// of the recorded move, as the game plays them: under 0 he is in the ground, over 3 or so he hangs in the air. From it
// is read the curve for scripts/motion/lower-hips.mjs.
//   npm run play -- "?fair&blind" at=-120,10 run=scripts/runs/hurt-ground.js size=160x100
//   (&with=axe with the axe in his hand; &pics for a contact sheet of the fall and the rise from the side, size=480x360)
const q = new URLSearchParams(location.search);
const key = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code })); go(1 / 60); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code })); };
let mesh = null;
g.heroModel.traverse((o) => { if (o.isSkinnedMesh && o.visible && !/outline/.test(o.name) && (!mesh || o.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = o; });
const c = g.controller;
const v = new c.pos.constructor();
const count = mesh.geometry.attributes.position.count;
const low = () => {
  g.heroModel.updateMatrixWorld(true);
  mesh.skeleton.update();
  let least = 9;
  for (let i = 0; i < count; i += 3) least = Math.min(least, mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).y);
  return Math.round((least - c.pos.y) * 1000) / 10;
};
go(1);
if (q.get('with') === 'axe') { g.wield?.('axe'); go(1.5); }
const out = { standing: low(), holding: g.animator.holding?.() ?? undefined };
const times = g.animator.stateTime;
const watch = async (seconds, clips, name) => {
  const seen = Object.fromEntries(clips.map((one) => [one, []]));
  let last = {};
  let least = 9, most = -9;
  const [x, z] = [g.body.x, g.body.z];
  for (let i = 0; i < seconds * 60; i++) {
    for (const one of clips) {
      const t = times.get(one);
      if (t !== last[one] && last[one] !== undefined && t > 0) { const h = low(); seen[one].push(`${t.toFixed(2)}:${h}`); least = Math.min(least, h); most = Math.max(most, h); }
      last[one] = t;
    }
    go(1 / 60);
    if (q.has('pics') && i % 12 === 6) { window.view = [x + Math.cos(c.yaw) * 3.4, 1.1, z - Math.sin(c.yaw) * 3.4, x, 0.6, z]; await shot(`ground_${name}_${String(i).padStart(3, '0')}`); }
  }
  for (const one of clips) out[one] = seen[one].join(' ');
  out[`${name}: least and most`] = [least, most];
  go(1.5);
};
key('Space');
await watch(0.8, ['roll'], 'roll');
key('KeyN');
await watch(3, ['knockdown', 'get_up'], 'down');
// Thrown while he is doing a move of its own (a key's, as a log's lift is): how high he lies a second and a half later.
for (const [name, at] of [['KeyY', 0.6], ['KeyI', 1]]) {
  key(name);
  go(at);
  const doing = !!g.animator.performance;
  key('KeyN');
  go(1.5);
  out[`thrown during a move by key, ${name}`] = { doing, lowest: low(), stillDoing: !!g.animator.performance };
  go(3);
}
if (q.has('pics')) await sheet('ground_down_', 5, 0.8);
return out;
