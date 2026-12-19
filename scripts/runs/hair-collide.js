// Does the modelled hair go into the hero's head or body? __HAIRCHECK__() (src/game/labs/hairCheck.ts): every third point of the
// hair as drawn against his skinned skin, every third frame, through standing, a run, turns and a stop, at several lengths.
// Prints a table; then pictures of the hair standing at the longest length, the points under the skin in red, with the
// hair shown and hidden (hairhit_*).
// npm run play -- "?body=hero_base" run=scripts/runs/hair-collide.js      (other lengths: "?body=hero_base&hairlengths=1,2")
let hm = null;
for (let i = 0; i < 150 && !(hm = window.__HAIRMESH__?.()); i++) go(0.1);
if (!hm) return 'no hair mesh';
const check = window.__HAIRCHECK__();
if (!check) return 'no body to check against';
go(1);
const lengths = (new URLSearchParams(location.search).get('hairlengths') ?? '1,2,3').split(',').map(Number);
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const rows = [];
for (const L of lengths) {
  hm.length = L; go(0.5);
  const span = (name, seconds) => {
    const r = { length: `x${L}`, moment: name, mostIn: 0, deepMm: 0, where: {} };
    for (let f = 0; f < seconds * 60; f++) {
      go(1 / 60);
      if (f % 3) continue;
      const m = check.measure();
      r.mostIn = Math.max(r.mostIn, m.in); r.deepMm = Math.max(r.deepMm, m.deepMm);
      for (const [k, v] of Object.entries(m.where)) r.where[k] = Math.max(r.where[k] ?? 0, v);
    }
    rows.push(r);
  };
  span('standing', 1);
  key('KeyW', true); span('running', 1.2);
  key('KeyD', true); span('turning while running', 0.6); key('KeyD', false);
  key('KeyA', true); span('turning back', 0.6); key('KeyA', false);
  key('KeyW', false); span('the stop', 1.2);
}
// Pictures: the longest length, standing.
hm.length = Math.max(...lengths); go(1.5);
const m = check.measure(1);
check.mark(m.points);
const head = g.heroModel.getObjectByName('mixamorigHead'); head.updateWorldMatrix(true, false);
const e = head.matrixWorld.elements, p = [e[12], e[13] - 0.12, e[14]], f = [e[8], e[9], e[10]], s = [e[0], e[1], e[2]];
const at = (dx, dz, k, up = 0) => [p[0] + (f[0] * dz + s[0] * dx) * k, p[1] + up, p[2] + (f[2] * dz + s[2] * dx) * k, ...p];
const views = { front: at(0, 1, 1.1), three: at(0.7, 0.7, 1.1), side: at(1, 0, 1.1), back: at(-0.6, -0.8, 1.1, 0.1) };
for (const [name, v] of Object.entries(views)) { window.view = v; await shot(`hairhit_${name}`); }
hm.mesh.visible = false;
for (const [name, v] of Object.entries(views)) { window.view = v; await shot(`hairhit_${name}_bare`); }
hm.mesh.visible = true; check.mark(null); window.view = null; hm.length = 1;
const table = rows.map((r) => `${r.length.padEnd(4)} ${r.moment.padEnd(22)} in ${String(r.mostIn).padStart(4)}  deepest ${String(r.deepMm).padStart(5)} mm  ${Object.entries(r.where).map(([k, v]) => `${k} ${v}`).join(', ')}`);
return [...table, `pictures at x${Math.max(...lengths)} standing: ${m.in} points under the skin (every point), deepest ${m.deepMm} mm`];
