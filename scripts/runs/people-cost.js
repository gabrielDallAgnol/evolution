// npm run play -- "?fair&quality=low&cost" run=scripts/runs/people-cost.js size=160x100      (and "?fair&quality=high&cost")
// What people cost (docs/people.md): with none, one (the peddler, the game as it is), five and twenty people standing
// by the track, the hero 7 m from them and the camera turned to them: draw calls and triangles of a whole frame, every
// pass counted (as scripts/runs/frame-parts.js counts them), what each person adds, the processor's time for their own
// frame (`?cost`, features.ts), the time to draw a frame HERE (a renderer in software when there is no graphics chip:
// to set one row beside another, not a phone's time), and the textures they hold on the graphics chip (counted as
// scripts/runs/texture-memory.js counts). Then the same from 20 m, where they are drawn lightly (no ink line, no
// shadow cast). Run it at light and at full quality.
const THREE = await import('/scripts/runs/three.js');
const { featureCost } = await import('/src/game/features.ts');
const { POST } = await import('/src/game/people/visitor.ts');
const { QUALITY } = await import('/src/game/quality.ts');
const V = g.features.visitor;
if (!V) throw new Error('the visitor is not in this game');
for (let i = 0; i < 600 && !V.person; i++) await new Promise((res) => setTimeout(res, 100));
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};
const info = g.renderer.info;
const count = () => {
  info.autoReset = false;
  info.reset();
  g.step(0, true);
  const r = { draws: info.render.calls, tris: info.render.triangles };
  info.autoReset = true;
  return r;
};
/** The time to draw a frame here: the middle of five, each finished before the clock is read. */
const drawMs = () => {
  const gl = g.renderer.getContext(), px = new Uint8Array(4), all = [];
  for (let k = 0; k < 5; k++) { const t = performance.now(); g.step(0, true); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); all.push(performance.now() - t); }
  return all.sort((a, b) => a - b)[2];
};
/** Their own frame on the processor: the visitor's `update`, over 300 frames not drawn. */
const ownMs = () => {
  const c = featureCost.get('visitor');
  if (!c) return null;
  c.ms = c.frames = 0;
  for (let i = 0; i < 300; i++) g.step(1 / 60, false);
  return c.ms / c.frames;
};
/** The textures in the materials of these objects, each counted once: megabytes on the chip. */
const textures = (roots) => {
  const seen = new Map();
  const note = (t) => {
    if (!t || !t.isTexture) return;
    const id = t.source?.uuid ?? t.uuid;
    if (seen.has(id)) return;
    const im = t.image ?? {};
    const [w, h] = [im.width ?? 0, im.height ?? 0];
    const compressed = !!t.isCompressedTexture;
    const bytes = compressed ? (t.mipmaps ?? []).reduce((s, m) => s + (m.data?.byteLength ?? 0), 0) : w * h * 4 * (t.generateMipmaps !== false && t.minFilter !== 1006 && t.minFilter !== 1003 ? 4 / 3 : 1);
    seen.set(id, { name: t.name || im.src?.split('/assets/').pop()?.slice(0, 44) || im.constructor?.name || '?', w, h, bytes, compressed });
  };
  for (const root of roots) root.traverse((o) => {
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const k in m) note(m[k]);
      for (const k in m.userData?.look ?? {}) note(m.userData.look[k]?.value);
    }
  });
  return [...seen.values()].sort((a, b) => b.bytes - a.bytes);
};
const mb = (b) => +(b / 1048576).toFixed(1);

// The camera turned to the people: the yaw at which the peddler is nearest the middle of the picture.
const turnTo = (heroX) => {
  g.teleport(heroX, 0, POST.z + 0.4);
  let best = [9, 0];
  for (let k = 0; k < 32; k++) {
    const yaw = (k / 32) * Math.PI * 2;
    g.setCamera(yaw, 0.25);
    g.step(0, false);
    g.camera.updateMatrixWorld();
    const p = new THREE.Vector3(POST.x - 3, 1, POST.z + 1).project(g.camera);
    if (p.z < 1 && Math.abs(p.x) < best[0]) best = [Math.abs(p.x), yaw];
  }
  g.setCamera(best[1], 0.25);
  go(0.3);
};

const lines = [`quality: ${QUALITY.name}; the picture ${g.renderer.domElement.width}x${g.renderer.domElement.height}; hours ${g.daytime?.hour?.toFixed?.(1)}`];
const rows = {};
for (const [where, heroX] of [['7 m from them', POST.x - 9.5], ['20 m from them', POST.x - 22.5]]) {
  turnTo(heroX);
  lines.push(`the hero ${where}:`);
  lines.push('  people   draws  triangles   added a person: draws  triangles   their own frame   a frame drawn here');
  let none = null, was = null;
  for (const n of [0, 1, 5, 20]) {
    const have = await V.crowd(n);
    go(0.4);
    const c = count();
    const ms = drawMs();
    const own = ownMs();
    none ??= c;
    const each = have ? { draws: (c.draws - none.draws) / have, tris: (c.tris - none.tris) / have } : { draws: 0, tris: 0 };
    lines.push(`  ${String(have).padStart(6)}  ${String(c.draws).padStart(6)}  ${(c.tris / 1000).toFixed(0).padStart(8)}k   ${each.draws.toFixed(1).padStart(21)}  ${(each.tris / 1000).toFixed(1).padStart(8)}k   ${own === null ? 'run with &cost' : (own.toFixed(3) + ' ms').padStart(13)}   ${ms.toFixed(0).padStart(10)} ms`);
    rows[`${where}, ${have}`] = c;
    if (!Number.isFinite(c.draws + c.tris + ms)) throw new Error('a count was no number');
    was = c;
  }
}
// Textures: the peddler alone, then all twenty, then everything in the scene.
await V.crowd(1); go(0.2);
const one = textures([V.person.group]);
await V.crowd(20); go(0.2);
const people = [];
g.scene.traverse((o) => { if (o.name === 'person' || o.name === 'visitor') people.push(o); });
const twenty = textures(people);
const all = textures([g.scene]);
const sum = (l) => l.reduce((s, t) => s + t.bytes, 0);
lines.push(`textures: the peddler holds ${one.length}, ${mb(sum(one))} MB on the chip; ${people.length} people (8 looks: 5 outfits, 8 hair styles) hold ${twenty.length}, ${mb(sum(twenty))} MB; everything in the scene ${all.length}, ${mb(sum(all))} MB; the renderer holds ${info.memory.textures} textures and ${info.memory.geometries} geometries`);
lines.push(...twenty.slice(0, 16).map((t) => `   ${String(mb(t.bytes)).padStart(5)} MB  ${String(t.w).padStart(4)}x${String(t.h).padEnd(4)} ${t.compressed ? 'ktx2' : 'full'}  ${t.name}`));
lines.push(`a person: ${V.person.triangles} triangles of body, hair and their two ink lines; ${V.person.bones.size} bones`);
// The frame budget's own view of home (scripts/runs/frame-parts.js, `npm run check:frame`), 8.6 m from his post: with him and without.
{
  const light = QUALITY.name === 'light';
  const most = light ? { tris: 1_970_000, draws: 500 } : { tris: 4_400_000, draws: 700 };
  g.teleport(-145, 0, 0); g.setCamera(0, 0.3);
  await V.crowd(0); go(1.5);
  const without = count();
  await V.crowd(1); go(0.5);
  const withHim = count();
  lines.push(`the budget's view of home: ${without.draws} draws and ${Math.round(without.tris / 1000)}k triangles without him, ${withHim.draws} and ${Math.round(withHim.tris / 1000)}k with him; the budget is ${most.draws} and ${most.tris / 1000}k: ${withHim.draws > most.draws || withHim.tris > most.tris ? 'OVER' : 'kept'}`);
}
await V.crowd(1);
return lines.join('\n');
