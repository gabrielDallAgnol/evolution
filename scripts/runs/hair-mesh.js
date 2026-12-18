// The modelled hair on hero_base: close views in the game's light, and how it swings through a run, a stop and a turn.
let hm = null;
for (let i = 0; i < 150 && !(hm = window.__HAIRMESH__?.()); i++) go(0.1);
if (!hm) return 'no hair mesh';
go(1);
const headAt = () => {
  const head = g.heroModel.getObjectByName('mixamorigHead'); head.updateWorldMatrix(true, false);
  const e = head.matrixWorld.elements; return { p: [e[12], e[13] + 0.07, e[14]], f: [e[8], e[9], e[10]], s: [e[0], e[1], e[2]] };
};
const at = (dx, dz, k, up = 0.04) => { const { p, f, s } = headAt(); return [p[0] + (f[0] * dz + s[0] * dx) * k, p[1] + up, p[2] + (f[2] * dz + s[2] * dx) * k, ...p]; };
const pics = async (tag) => {
  window.view = at(0, 1, 0.75); await shot(`hairmesh_${tag}_front`);
  window.view = at(0.7, 0.7, 0.75); await shot(`hairmesh_${tag}_three`);
  window.view = at(1, 0, 0.75); await shot(`hairmesh_${tag}_side`);
  window.view = at(-0.6, -0.8, 0.75, 0.12); await shot(`hairmesh_${tag}_back`);
  window.view = null;
};
await pics('stand');
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const log = {};
const span = (name, seconds, each) => { let most = 0; for (let f = 0; f < seconds * 60; f++) { go(1 / 60); each?.(f); most = Math.max(most, hm.swing); } log[name] = { mostCm: +(most * 100).toFixed(2), endCm: +(hm.swing * 100).toFixed(2) }; };
span('standing', 1.5);
key('KeyW', true); span('running', 1.0);
window.view = at(1, 0, 0.8); await shot('hairmesh_run_side'); window.view = at(-0.6, -0.8, 0.8, 0.12); await shot('hairmesh_run_back'); window.view = null;
span('running on', 0.5);
key('KeyW', false);
for (let f = 0; f < 36; f++) { go(1 / 60); if (f % 4 === 0) { window.view = at(1, 0, 0.8); await shot(`hairmesh_stop_${String(f).padStart(2, '0')}`); } }
window.view = null;
span('after the stop', 1.5);
key('KeyD', true); span('turning', 0.5); key('KeyD', false); span('after the turn', 1.2);
await sheet('hairmesh_stop_', 9, 1);
window.view = null; go(0.3); await shot('hairmesh_game');
return log;
