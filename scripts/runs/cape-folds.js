// npm run play -- "?fair&cape&quality=low" run=scripts/runs/cape-folds.js size=500x600   Does the cape (hero/cape.ts)
// get caught folded over? In real time: strikes, rolls, turns and runs, each followed by 2.5 s standing; how much of
// it is folded over then (per cent of its triangles facing back) and a picture from behind, cape_fold_<n>.jpg.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
g.manual = false;
const cape = () => g.features.cape;
for (let i = 0; i < 150 && !/^(W|none)/.test(cape()?.stats().backend || ''); i++) await wait(100);
await wait(2500);
const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code }));
const tap = async (code, ms = 80) => { key('keydown', code); await wait(ms); key('keyup', code); };
const out = [];
let n = 0;
const look = async (name) => {
  await wait(2500);
  const s = cape().stats();
  const m = g.heroModel;
  const at = m.getWorldPosition(new m.position.constructor());
  const dir = m.getWorldDirection(new m.position.constructor()).multiplyScalar(-1.7);
  window.view = [at.x + dir.x, at.y + 1.3, at.z + dir.z, at.x, at.y + 0.95, at.z];
  await shot(`cape_fold_${String(n++).padStart(2, '0')}_${name}`);
  window.view = null;
  out.push(`${name}: folded ${s.foldedPct.toFixed(1)}%  laid again ${s.resets}  speed ${(s.clothSpeed * 100).toFixed(0)}%`);
};
await look('start');
for (let i = 0; i < 3; i++) { await tap('KeyJ'); await wait(350); }
await look('three strikes');
await tap('Space'); await wait(900);
await look('roll');
key('keydown', 'KeyW'); key('keydown', 'ShiftLeft'); await wait(1500); key('keydown', 'KeyA'); await wait(900); key('keyup', 'KeyA'); key('keydown', 'KeyD'); await wait(900); key('keyup', 'KeyD');
key('keyup', 'ShiftLeft'); key('keyup', 'KeyW');
await look('run and turn');
key('keydown', 'KeyW'); await wait(600); await tap('Space'); await wait(900); key('keyup', 'KeyW');
await look('roll while walking');
key('keydown', 'KeyS'); await wait(800); key('keyup', 'KeyS');
await look('turn round');
for (let i = 0; i < 3; i++) { await tap('KeyJ'); await wait(350); }
await tap('Space'); await wait(900);
await look('strikes then roll');
await sheet('cape_fold_', 4, 1);
return out;
