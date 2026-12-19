// npm run play -- "?fair&quality=low" run=scripts/runs/frame-parts.js
// What one frame draws, by part, every pass counted (shadows, the passes under the water, the mirror): draw calls
// and triangles for the whole frame, then for each part of the scene by hiding it and counting what is no longer
// drawn. At the places a phone was slow (docs/playing-on-a-phone.md). `&at=x,z` adds a place; `&budget` fails when a
// frame draws more than it may (`npm run check:frame`).
const info = g.renderer.info;
const count = () => {
  info.autoReset = false;
  info.reset();
  g.step(0, true);
  const r = { draws: info.render.calls, tris: info.render.triangles };
  info.autoReset = true;
  return r;
};
const label = (o, i) => o.name || `${o.type}#${i}`;
const asked = new URLSearchParams(location.search).get('at');
const places = [
  { name: 'home', x: -145, z: 0, yaw: 0 },
  { name: 'pool', x: -170, z: -22, yaw: 1.35 },
  { name: 'woods', x: -160, z: 34, yaw: 2.4 },
  { name: 'cave', x: -175, z: -50, yaw: 3.1 },
  ...(asked ? [{ name: 'asked', x: +asked.split(',')[0], z: +asked.split(',')[1], yaw: 0 }] : []),
];
const out = [];
const totals = [];
for (const p of places) {
  g.teleport(p.x, 0, p.z);
  g.setCamera(p.yaw, 0.3);
  go(1.5);
  const whole = count();
  totals.push({ name: p.name, ...whole });
  const parts = [];
  const measure = (o, name) => {
    if (!o.visible) return;
    o.visible = false;
    const without = count();
    o.visible = true;
    const d = { name, draws: whole.draws - without.draws, tris: whole.tris - without.tris };
    if (d.draws || d.tris) parts.push(d);
    return d;
  };
  g.scene.children.forEach((o, i) => {
    const d = measure(o, label(o, i));
    // One level down in whatever is a fifth of the frame or more.
    if (d && d.tris > whole.tris * 0.2) o.children.forEach((c, j) => measure(c, `  ${label(o, i)} / ${label(c, j)}`));
  });
  // Shadows: the frame with nothing casting.
  const sun = g.scene.children.find((o) => o.isDirectionalLight);
  sun.castShadow = false;
  const unshadowed = count();
  sun.castShadow = true;
  parts.sort((a, b) => b.tris - a.tris);
  out.push(
    `${p.name} (${p.x}, ${p.z}): ${whole.draws} draws, ${(whole.tris / 1000).toFixed(0)}k triangles; the shadow pass ${whole.draws - unshadowed.draws} draws, ${((whole.tris - unshadowed.tris) / 1000).toFixed(0)}k`,
    ...parts.slice(0, 22).map((d) => `   ${String(d.draws).padStart(4)}  ${(d.tris / 1000).toFixed(0).padStart(6)}k  ${d.name}`),
  );
}
// The budget (`npm run check:frame`): the most a frame may draw at any of these places, a tenth over what it drew on
// 19 December 2026. Something new drawn everywhere, or a model far heavier than it looks, fails here and not on a phone.
// Raise a number only knowing what was added, and say so in docs/playing-on-a-phone.md.
if (new URLSearchParams(location.search).has('budget')) {
  const light = new URLSearchParams(location.search).get('quality') === 'low';
  // (Light's draws were 450 at first. Main on 19 December 2026 drew 459 at home: the house had gone from 94 draws to
  // 146 with the same 53 thousand triangles, since the seats and the new things to build. Raised knowing that.)
  const most = light ? { tris: 1_970_000, draws: 500 } : { tris: 4_400_000, draws: 700 };
  const over = totals.filter((t) => t.tris > most.tris || t.draws > most.draws).map((t) => `${t.name}: ${t.draws} draws, ${Math.round(t.tris / 1000)}k triangles`);
  out.push(`budget (${light ? 'light' : 'full'} quality): at most ${most.draws} draws and ${most.tris / 1000}k triangles a frame: ${over.length ? `OVER at ${over.join('; ')}` : 'kept'}`);
  if (over.length) throw new Error(`\n${out.join('\n')}`);
}
return out.join('\n');
