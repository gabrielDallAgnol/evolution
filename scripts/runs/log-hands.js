// The skin of his hands against the ends of a log, through a lift, a walk with it and a set-down: how far the nearest
// skin of each hand's palm is from its end face (cm; under 0 is in it), when he takes it, carried, and as he lets go;
// from several sides, the log turned. For the test log and each log the woods give (their lengths differ: 62 and 67 cm).
//   npm run play -- "?trials&blind" run=scripts/runs/log-hands.js size=160x100      (&pics, with size=480x480: pictures)
const { loadStaticGlb } = await import('/src/game/assets.ts');
const { makeLog } = await import('/src/game/home/woodcutting.ts');
const THREE = await import('/scripts/runs/three.js');
const q = new URLSearchParams(location.search);
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};
const key = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(1 / 60, false); };
const tap = (c) => { key(c, true); step(); key(c, false); };
let mesh = null;
g.heroModel.traverse((o) => { if (!mesh && o.isSkinnedMesh && o.visible) mesh = o; });
const names = mesh.skeleton.bones.map((b) => b.name.replace(/^mixamorig:?/, '')), at = mesh.geometry.attributes, skin = { Left: [], Right: [] };
for (let i = 0; i < at.position.count; i++) {
  let b = 0, m = -1;
  for (let c = 0; c < 4; c++) if (at.skinWeight.getComponent(i, c) > m) [m, b] = [at.skinWeight.getComponent(i, c), at.skinIndex.getComponent(i, c)];
  for (const s of ['Left', 'Right']) if (new RegExp(`^${s}Hand`).test(names[b])) skin[s].push(i);
}
const log = g.level.usables.find((u) => u.label === 'log'), test = log.object, v = new THREE.Vector3(), inv = new THREE.Matrix4();
const gaps = () => {
  const o = log.object;
  g.heroModel.updateMatrixWorld(true); o.updateWorldMatrix(true, true); inv.copy(o.matrixWorld).invert();
  if (!o.userData.ends) {
    let lo = 1, hi = -1;
    const m = new THREE.Matrix4();
    o.traverse((c) => { if (!c.isMesh) return; m.multiplyMatrices(inv, c.matrixWorld); const p = c.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); lo = Math.min(lo, v.x); hi = Math.max(hi, v.x); } });
    o.userData.ends = [lo, hi];
  }
  const [lo, hi] = o.userData.ends;
  return ['Left', 'Right'].map((s) => {
    let best = Infinity;
    for (const i of skin[s]) {
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
      if (Math.hypot(v.y, v.z) > 0.1) continue;
      best = Math.min(best, v.x > 0 ? v.x - hi : lo - v.x);
    }
    return best * 100;
  });
};
g.setScreen('playing'); step(60);
const out = {}, home = { x: log.x, z: log.z }, y = test.position.y;
for (const kind of [null, 'oak', 'pine', 'birch', 'dead']) {
  if (q.get('species') && q.get('species') !== String(kind)) continue;
  if (kind) {
    const model = makeLog(await loadStaticGlb(`land/log_${kind}.glb`));
    model.position.set(home.x, y, home.z);
    log.object.removeFromParent(); g.level.group.add(model);
    Object.assign(log, { object: model, label: kind === 'oak' ? 'log' : `${kind} log`, species: kind, taken: false });
  }
  const T = g.useThings('log')[0], rows = [];
  for (const [dx, dz, yaw] of [[-0.25, -1.5, 0], [-0.1, 1, 0.6], [0.6, -1, 1.4], [0.6, -1, 2.5]]) {
    T.place(home.x, home.z, yaw);
    g.teleport(home.x + dx, 0, home.z + dz); step(20);
    const row = { taken: false }, f = (a) => a.map((x) => x.toFixed(1)).join('/');
    tap('KeyE');
    let last = null;
    for (let i = 0; i < 500 && (g.task || i < 4); i++) {
      if (g.task?.phase === 'act' && !log.taken) last = gaps();
      step();
      if (log.taken && !row.taken) { row.taken = true; row.take = f(last); if (q.has('pics') && !rows.length) await shot(`lh_${kind}_take`); }
    }
    if (g.carried) {
      step(30); row.stand = f(gaps());
      g.setCamera(yaw, 0.3); key('KeyW', true); step(50); row.walk = f(gaps());
      if (q.has('pics') && !rows.length) await shot(`lh_${kind}_walk`);
      key('KeyW', false); step(30);
      tap('KeyE');
      for (let i = 0; i < 500 && g.carried; i++) { row.down = f(gaps()); step(); }
      for (let i = 0; i < 300 && g.task; i++) step();
    } else row.why = g.task ? 'stuck' : 'left';
    rows.push(Object.entries(row).map(([k, x]) => `${k} ${x}`).join(', '));
  }
  out[kind ?? 'test log'] = rows;
}
return out;
