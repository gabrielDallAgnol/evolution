// npm run play -- "?water&cape&quality=low" run=scripts/runs/cape-lie.js size=500x500 (`&at=here` on land where he starts): the cape (hero/cape.ts) as he is knocked onto his back and gets up (B, B), in the shallows of the pool by default, then walks: stretch, folding, blow-ups, and a sheet of pictures (cape_lie__sheet.jpg).
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
g.manual = false;
const cape = () => g.features.cape;
for (let i = 0; i < 150 && !/^(W|none)/.test(cape()?.stats().backend || ''); i++) await wait(100);
if (new URLSearchParams(location.search).get('at') !== 'here') g.teleport(...(new URLSearchParams(location.search).get('at') || '-170,-0.38,-6.5').split(',').map(Number));
await wait(3000);
const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code }));
const out = [];
const look = async (name) => {
  const s = cape().stats();
  const m = g.heroModel;
  const V = m.position.constructor;
  const at = m.getWorldPosition(new V());
  const f = m.getWorldDirection(new V());
  const side = new V(f.z, 0, -f.x).multiplyScalar(1.6).add(f.clone().multiplyScalar(-1.2));
  window.view = [at.x + side.x, at.y + 1.2, at.z + side.z, at.x, at.y + 0.5, at.z];
  await shot(`cape_lie_${name}`);
  window.view = null;
  out.push(`${name}: state ${g.controller.state} task ${g.task?.kind ?? g.task ?? '-'} feet ${g.body.y.toFixed(2)}, stretch mean ${s.stretchMeanPct.toFixed(1)}%, folded ${s.foldedPct.toFixed(0)}%, blown up ${s.blowUps}, laid again ${s.resets}`);
};
await look('0_before');
key('keydown', 'KeyB'); await wait(100); key('keyup', 'KeyB');
for (let i = 1; i <= 4; i++) { await wait(1200); await look(`${i}`); }
key('keydown', 'KeyB'); await wait(100); key('keyup', 'KeyB');
for (let i = 5; i <= 8; i++) { await wait(1200); await look(`${i}`); }
await sheet('cape_lie_', 4, 1);
key('keydown', 'KeyW'); await wait(2000); key('keyup', 'KeyW'); await wait(2000); await look('9_walked');
await sheet('cape_lie_9', 1, 1);
return out;
