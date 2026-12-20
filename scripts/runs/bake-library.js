// Bake clips of the animation library (docs/animation-library.md: Mixamo on hero_base, in evolution-3d/mixamo/hero_base/)
// into moves the game plays, as `scripts/runs/bake-mixamo.js` does one: each judged frame by frame by the pose lab's
// rules as a person's motion (PoseRig.ranges 'person', the pose read from the bones), and with `&save=1` written to
// public/assets/hero/moves/hero_base/ with its line in index.json (its check, and `source`).
//   npm run play -- "?pose&body=hero_base&save=1" run=scripts/runs/bake-library.js
// The list is scripts/runs/library-moves.json: { name, file, clip, from?, to?, loop?, cap?, inPlace?, ground?, tone?, toneAt? }. `&only=name,name` bakes some.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const q = new URLSearchParams(location.search);
const list = await (await fetch('/scripts/runs/library-moves.json', { cache: 'no-store' })).json();
const only = q.has('only') ? q.get('only').split(',') : null;
const THREE = await import('/node_modules/.vite/deps/three.js');
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const files = new Map();
const clipOf = async (file, name) => {
  if (!files.has(file)) files.set(file, (await createGlbLoader().parseAsync(await (await fetch(`/evolution-3d/mixamo/hero_base/${file}.glb`)).arrayBuffer(), '')).animations);
  return files.get(file).find((a) => a.name === name);
};
const fps = 30;
const dir = 'public/assets/hero/moves/hero_base';
const index = await (await fetch('/assets/hero/moves/hero_base/index.json', { cache: 'no-store' })).json();
const out = [];
for (const m of list) {
  if (only && !only.includes(m.name)) continue;
  const clip = await clipOf(m.file, m.clip);
  if (!clip) { out.push(`${m.name}: no clip ${m.clip} in ${m.file}`); continue; }
  const turns = clip.tracks.filter((t) => t.name.endsWith('.quaternion'));
  const ip = [clip.tracks.find((t) => /Hips\.position$/.test(t.name)), ...turns].map((t) => t.createInterpolant());
  const from = m.from ?? 0;
  const to = Math.min(clip.duration, m.to ?? clip.duration);
  const frames = [];
  for (let n = 0; from + n / fps <= to + 1e-6; n++) frames.push(ip.flatMap((i) => [...i.evaluate(from + n / fps)].map((v) => +v.toFixed(5))));
  // (A loop's last frame is its first: left out, as a bake's loop has it.)
  if (m.loop) frames.pop();
  // Toned down: every frame blended toward one pose of the same recording (`toneAt`, in seconds: his ready stance) so
  // that only `tone` of the motion is kept (0..1). For a recorded fight that is too big for a plain blow: the timing,
  // the follow-through and the way one strike runs into the next stay the recording's; the wind-up over the head, the
  // spin and the travel shrink. Strikes cut from one recording toned from the same pose still join where they did.
  if (m.tone != null) {
    const base = ip.flatMap((i) => [...i.evaluate(m.toneAt ?? 0)]);
    const qa = new THREE.Quaternion();
    const qb = new THREE.Quaternion();
    frames.forEach((f) => {
      for (let c = 0; c < 3; c++) f[c] = +(base[c] + (f[c] - base[c]) * m.tone).toFixed(5);
      for (let k = 3; k + 3 < f.length; k += 4) {
        qa.fromArray(base, k).slerp(qb.fromArray(f, k), m.tone).toArray(f, k);
        for (let j = k; j < k + 4; j++) f[j] = +f[j].toFixed(5);
      }
    });
  }
  // In place: the hips' travel along the ground taken out (they stay over where they began), for a move the game moves
  // him through itself (the roll, a strike's step: game.ts sets his speed). `inPlace: true` in the list.
  if (m.inPlace) {
    const rig = P.rig;
    const names = turns.map((t) => t.name.split('.')[0]);
    rig.putFrame(names, frames[0]);
    const start = rig.at('Hips');
    const cols = [0, 1, 2].map((c) => { const p = [...frames[0]]; p[c] += 0.01; rig.putFrame(names, p); return rig.at('Hips').sub(start).multiplyScalar(100); });
    const M = new THREE.Matrix3().set(cols[0].x, cols[1].x, cols[2].x, cols[0].y, cols[1].y, cols[2].y, cols[0].z, cols[1].z, cols[2].z).invert();
    frames.forEach((f) => {
      rig.putFrame(names, f);
      const h = rig.at('Hips');
      const back = new THREE.Vector3(start.x - h.x, 0, start.z - h.z).applyMatrix3(M);
      for (let c = 0; c < 3; c++) f[c] = +(f[c] + back.getComponent(c)).toFixed(5);
    });
  }
  // Kept on the ground: his body is not the actor's, and where the actor kneels or lies his skin goes under the
  // ground (planting 18 cm, lying 9). Each frame the lowest point of his skin is found, and the whole body lifted by
  // what is under, eased over a quarter of a second either side (the most needed nearby, then smoothed), so that
  // nothing pops. `ground: false` in the list leaves a move as recorded.
  if (m.ground !== false) {
    const rig = P.rig;
    const mesh = rig.mesh;
    const pos = mesh.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pos.count / 1200));
    const names = turns.map((t) => t.name.split('.')[0]);
    const v = new (mesh.position.constructor)();
    const under = frames.map((f) => {
      rig.putFrame(names, f);
      mesh.updateMatrixWorld(true);
      let low = Infinity;
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i);
        mesh.applyBoneTransform(i, v);
        v.applyMatrix4(mesh.matrixWorld);
        low = Math.min(low, v.y);
      }
      return Math.max(0, -low);
    });
    const w = Math.round(fps / 4);
    const most = under.map((_, n) => Math.max(...under.slice(Math.max(0, n - w), n + w + 1)));
    const lift = most.map((_, n) => { const near = most.slice(Math.max(0, n - w), n + w + 1); return near.reduce((a, b) => a + b, 0) / near.length; });
    // A metre up in the world, said in the hips' own place (its parent's frame, which may be turned), found by trying
    // each of its three ways.
    rig.putFrame(names, frames[0]);
    const base = rig.at('Hips');
    const cols = [0, 1, 2].map((c) => {
      const probe = [...frames[0]];
      probe[c] += 0.01;
      rig.putFrame(names, probe);
      return rig.at('Hips').sub(base).multiplyScalar(100);
    });
    const M = new THREE.Matrix3().set(cols[0].x, cols[1].x, cols[2].x, cols[0].y, cols[1].y, cols[2].y, cols[0].z, cols[1].z, cols[2].z).invert();
    const up = new THREE.Vector3(0, 1, 0).applyMatrix3(M);
    frames.forEach((f, n) => { for (let c = 0; c < 3; c++) f[c] = +(f[c] + up.getComponent(c) * lift[n]).toFixed(5); });
    m.lifted = Math.max(...lift);
  }
  const cap = m.cap ?? 0.8;
  const b = P.bakeFrom(m.name, { bones: turns.map((t) => t.name.split('.')[0]), frames, duration: frames.length / fps - (m.loop ? 0 : 1 / fps), speed: 0, cap, loop: !!m.loop, skip: ['balance'] });
  const c = b.check;
  out.push(`${m.name.padEnd(32)} ${m.lifted ? `lifted ${(m.lifted * 100).toFixed(1)} cm ` : ''}${b.duration.toFixed(2)} s  broken ${c.brokeIn}/${c.frames} ${JSON.stringify(c.byRule)}  most ${Math.round(c.mostStress * 100)}% (${c.mostAt})  skin ${c.skinCm} cm`);
  if (q.get('save') === '1') {
    const file = m.name.replace(/ /g, '_');
    index[m.name] = { file: `${file}.json`, duration: +b.duration.toFixed(3), loop: !!m.loop, speed: 0, cap, framesBroken: c.brokeIn, frames: c.frames, mostStress: c.mostStress, mostAt: c.mostAt, skinCm: c.skinCm, thingCm: c.thingCm, thingIn: c.thingIn, rules: c.byRule, source: `Mixamo ${m.file}/${m.clip}${m.from || m.to ? ` ${from}-${to.toFixed(2)} s` : ''}` };
    saves[`${dir}/${file}.json`] = JSON.stringify(b);
  }
}
if (q.get('save') === '1') saves[`${dir}/index.json`] = JSON.stringify(index, null, 1);
return out.join('\n');
