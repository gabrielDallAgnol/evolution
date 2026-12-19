// npm run play -- "?fair&quality=low" size=2560x1440 run=scripts/runs/frame-cost.js
// What each part of the scene costs the graphics chip: the time to draw a frame, whole and with each part hidden,
// the chip made to finish each frame before the clock is read. At a large size the pixels are most of it, as on a
// phone; at size=320x180 what is left is triangles and draw calls. A Mac's chip is not a phone's: read the shares,
// not the milliseconds. `&at=x,z,yaw` adds a place.
const gl = g.renderer.getContext();
const px = new Uint8Array(4);
const cost = (n = 24) => {
  const t = [];
  for (let i = 0; i < n; i++) {
    const a = performance.now();
    g.step(0, true);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    t.push(performance.now() - a);
  }
  t.sort((a, b) => a - b);
  return t[n >> 1];
};
const asked = new URLSearchParams(location.search).get('at')?.split(',').map(Number);
const places = [
  { name: 'home', x: -145, z: 0, yaw: 0 },
  { name: 'pool', x: -170, z: -22, yaw: 1.35 },
  { name: 'woods', x: -160, z: 34, yaw: 2.4 },
  { name: 'in the cave', x: -175, z: -50, yaw: 3.1 },
  { name: 'cave, looking out', x: -175, z: -50, yaw: 0 },
  ...(asked ? [{ name: 'asked', x: asked[0], z: asked[1], yaw: asked[2] ?? 0 }] : []),
];
const level = g.scene.children.find((o) => o.name === 'Level');
const sun = g.scene.children.find((o) => o.isDirectionalLight);
const out = [`${g.renderer.domElement.width}x${g.renderer.domElement.height}`];
for (const p of places) {
  g.teleport(p.x, 0, p.z);
  g.setCamera(p.yaw, 0.3);
  go(1.5);
  cost(8);
  const whole = cost();
  const rows = [];
  const without = (name, hide, show) => {
    hide();
    const c = cost();
    show();
    rows.push({ name, saved: whole - c });
  };
  for (const o of [...level.children, ...g.scene.children.filter((c) => c !== level && !c.isLight)]) {
    if (!o.visible) continue;
    without(o.name || o.type, () => (o.visible = false), () => (o.visible = true));
  }
  without('shadows', () => (sun.castShadow = false), () => (sun.castShadow = true));
  rows.sort((a, b) => b.saved - a.saved);
  out.push(`${p.name} (${p.x}, ${p.z}): ${whole.toFixed(1)} ms a frame`, ...rows.filter((r) => r.saved > whole * 0.03).slice(0, 10).map((r) => `   ${r.saved.toFixed(1).padStart(6)} ms  ${Math.round((r.saved / whole) * 100)}%  ${r.name}`));
}
return out.join('\n');
