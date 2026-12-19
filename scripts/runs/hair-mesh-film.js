// Frames of the modelled hair through a walk-up, a run, a stop and a turn, from a camera that follows the head
// from three-quarters behind; 30 frames a second of game time.
let hm = null;
for (let i = 0; i < 150 && !(hm = window.__HAIRMESH__?.()); i++) go(0.1);
if (!hm) return 'no hair mesh';
go(1);
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const cam = (side) => {
  const head = g.heroModel.getObjectByName('mixamorigHead'); head.updateWorldMatrix(true, false);
  const e = head.matrixWorld.elements; const p = [e[12], e[13] + 0.05, e[14]];
  const f = [e[8], e[10]]; const n = Math.hypot(f[0], f[1]) || 1; const fx = f[0] / n, fz = f[1] / n;
  return [p[0] + (fx * 0.55 + fz * side) * 1.0, p[1] + 0.12, p[2] + (fz * 0.55 - fx * side) * 1.0, ...p];
};
let n = 0;
const film = async (seconds, side = 0.75) => { for (let i = 0; i < seconds * 30; i++) { go(1 / 30); window.view = cam(side); await shot(`hairfilm_${String(n++).padStart(3, '0')}`); } };
await film(0.8);
key('KeyW', true); await film(1.6); key('KeyW', false);
await film(1.2);
key('KeyA', true); await film(0.5); key('KeyA', false);
await film(1.2);
window.view = null;
return { frames: n };
