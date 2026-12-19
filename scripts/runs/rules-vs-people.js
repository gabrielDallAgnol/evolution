// The pose lab's ranges beside how far real people go: every frame of Mixamo's recordings, made on the body's own
// rig, is read the lab's way (PoseRig.readPose) and measured by the rules. For each joint and way it turns: the
// most people reach either way, and the rule's most. Where people go past it, the rule (or how it is measured) is
// what wants looking at, not the people (docs/mixamo-keys.md).
//   npm run play -- "?pose&body=hero_base" run=scripts/runs/rules-vs-people.js
// `&files=lift_heavy,push` for others in evolution-3d/mixamo/<body>/ (the body's walk and run are always in).
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const rig = window.__POSE__.rig;
// People are judged against what a person can do, not the search's narrower ranges (PoseRig.ranges).
rig.ranges = 'person';
const q = new URLSearchParams(location.search);
const body = q.get('body') ?? 'hero_base';
const { createGlbLoader } = await import('/src/engine3d/glbLoader.ts');
const load = async (url) => (await createGlbLoader().parseAsync(await (await fetch(url)).arrayBuffer(), '')).animations;
const clips = [];
for (const c of await load(`/assets/hero/clips/${body}.glb`)) clips.push(['own ' + c.name, c]);
for (const f of (q.get('files') ?? 'lift_heavy,lift_light,push,chair_sit,chair_stand').split(',')) {
  try { for (const c of await load(`/evolution-3d/mixamo/${body}/${f}.glb`)) clips.push([f, c]); } catch { /* not there */ }
}
const skeleton = rig.mesh.skeleton.bones;
const byName = (n) => skeleton.find((b) => b.name.replace(/^mixamorig:?/, '') === n.replace(/^mixamorig:?/, ''));
const seen = {};
const inside = {};
for (const [file, clip] of clips) {
  const turns = clip.tracks.filter((t) => t.name.endsWith('.quaternion'));
  const names = turns.map((t) => t.name.split('.')[0]);
  const ip = [clip.tracks.find((t) => t.name.endsWith('Hips.position')), ...turns].map((t) => t.createInterpolant());
  for (let t = 0; t <= clip.duration + 1e-6; t += 0.1) {
    // (PoseRig.putFrame: every bone back where it stands first; this read had the leak too.)
    rig.putFrame(names, ip.flatMap((i) => [...i.evaluate(t)]));
    const r = rig.measure(rig.readPose());
    for (const j of r.joints) {
      for (const m of j.note.matchAll(/([a-z() ]+?) (-?[\d.]+)° \(most (-?[\d.]+)°\)/g)) {
        const key = `${j.name}: ${m[1].trim()}`;
        const v = +m[2];
        const s = (seen[key] ??= { lo: Infinity, hi: -Infinity, loAt: '', hiAt: '', most: new Set() });
        if (v < s.lo) [s.lo, s.loAt] = [v, `${file} ${t.toFixed(1)}`];
        if (v > s.hi) [s.hi, s.hiAt] = [v, `${file} ${t.toFixed(1)}`];
        s.most.add(+m[3]);
      }
    }
    for (const b of r.broken) if (b.rule === 'inside') {
      const k = b.text.replace(/[\d.]+ cm/, '#').replace(/^inside: /, '');
      const cm = +(b.text.match(/([\d.]+) cm/)?.[1] ?? 0);
      if (cm > (inside[k]?.cm ?? 0)) inside[k] = { cm, at: `${file} ${t.toFixed(1)}` };
    }
  }
}
const rows = Object.entries(seen).map(([k, s]) => {
  const mosts = [...s.most];
  const lo = Math.min(...mosts), hi = Math.max(...mosts);
  const past = s.hi > hi + 1 || (lo < 0 && s.lo < lo - 1);
  return `${past ? 'PAST ' : '     '}${k.padEnd(42)} people ${s.lo.toFixed(0)} to ${s.hi.toFixed(0)}  rule's most ${mosts.map((m) => m.toFixed(0)).join('/')}  (${s.loAt} | ${s.hiAt})`;
});
rows.sort((a, b) => (b.startsWith('PAST') ? 1 : 0) - (a.startsWith('PAST') ? 1 : 0));
const ins = Object.entries(inside).sort((a, b) => b[1].cm - a[1].cm).slice(0, 14).map(([k, v]) => `  ${v.cm} cm  ${k}  (${v.at})`);
return `clips: ${clips.map((c) => c[0]).join(', ')}\n${rows.join('\n')}\nInside (deepest, by what):\n${ins.join('\n')}`;
