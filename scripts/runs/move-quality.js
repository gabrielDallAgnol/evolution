// How good a baked move looks, measured on his real skinned body on the move stage (not by the lab's rules, which misread
// recorded floor work: a knee down while kneeling is not a fault). For each move, frame by frame at 60 a second:
//   ground: the deepest the skin goes under the ground (cm; a body lying or kneeling touches it at 0);
//   jump: the largest sudden change of speed of any of hips, head, hands, feet from one frame to the next (cm a frame,
//         a frame's move against the one before: an axe swing is fast, not a jump; a pop from one pose to another is);
//   slide: the most a foot moves along the ground while it is planted (lowest, near the ground, slow), in cm per step.
// Good enough to play: ground under 2 cm, jump under 4 cm, slide under 3 cm.
//   npm run play -- "?stage" run=scripts/runs/move-quality.js          (every move from the library: index.json `source`)
//   `&moves=name,name` for some; `&all=1` for every move in index.json.
for (let i = 0; i < 300 && !window.__STAGE__; i++) await new Promise((r) => setTimeout(r, 100));
const S = window.__STAGE__;
const q = new URLSearchParams(location.search);
const index = await (await fetch('/assets/hero/moves/hero_base/index.json', { cache: 'no-store' })).json();
const names = q.has('moves') ? q.get('moves').split(',') : Object.keys(index).filter((n) => q.has('all') || /^Mixamo/.test(index[n].source ?? ''));
const parts = ['Hips', 'Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'];
const rows = [];
for (const name of names) {
  await S.poseMove(name, 0);
  const mesh = S.skin();
  const pos = mesh.geometry.attributes.position;
  const v = new (mesh.position.constructor)();
  const step = Math.max(1, Math.floor(pos.count / 1500));
  const dur = index[name].duration;
  let ground = 0, jump = { cm: 0, part: '', t: 0 }, slide = 0;
  let last = null;
  let lastMove = null;
  const planted = { LeftToeBase: null, RightToeBase: null };
  for (let t = 0; t <= dur + 1e-6; t += 1 / 60) {
    S.poseNow(name, t);
    mesh.updateMatrixWorld(true);
    let low = Infinity;
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i);
      mesh.applyBoneTransform(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      if (v.y < low) low = v.y;
    }
    ground = Math.max(ground, -low * 100);
    const at = parts.map((p) => S.bone(p).getWorldPosition(new (v.constructor)()));
    const move = last ? at.map((p, k) => p.clone().sub(last[k])) : null;
    if (move && lastMove) move.forEach((m, k) => { const cm = m.distanceTo(lastMove[k]) * 100; if (cm > jump.cm) jump = { cm: +cm.toFixed(1), part: parts[k], t: +t.toFixed(2) }; });
    lastMove = move;
    // A toe on the ground and nearly still is planted; how far it creeps over the time it stays planted.
    for (const toe of ['LeftToeBase', 'RightToeBase']) {
      const p = at[parts.indexOf(toe)];
      const moved = last ? p.distanceTo(last[parts.indexOf(toe)]) * 100 : 0;
      if (p.y < 0.06 && moved < 0.6) {
        planted[toe] ??= p.clone();
        slide = Math.max(slide, Math.hypot(p.x - planted[toe].x, p.z - planted[toe].z) * 100);
      } else planted[toe] = null;
    }
    last = at;
  }
  const ok = ground < 2 && jump.cm < 4 && slide < 3;
  rows.push(`${ok ? 'ok  ' : 'LOOK'} ${name.padEnd(32)} ground ${ground.toFixed(1)} cm, jump ${jump.cm} cm (${jump.part} at ${jump.t} s), slide ${slide.toFixed(1)} cm`);
}
return rows.join('\n');
