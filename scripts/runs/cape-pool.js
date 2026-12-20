// npm run play -- "?water&cape&quality=low" run=scripts/runs/cape-pool.js size=500x600   The cape (hero/cape.ts) in the pool,
// where it once blew up (its floor was at the ground's height, over him as he waded): standing, walking and rolling
// in the deep part, its stretch and blow-ups, and pictures from behind (cape_pool_*.jpg).
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
g.manual = false;
const cape = () => g.features.cape;
for (let i = 0; i < 150 && !/^(W|none)/.test(cape()?.stats().backend || ''); i++) await wait(100);
g.teleport(-168.83, -0.74, 5.44);
await wait(3000);
const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code }));
const out = [];
const look = async (name) => {
  const s = cape().stats();
  const m = g.heroModel;
  const at = m.getWorldPosition(new m.position.constructor());
  const dir = m.getWorldDirection(new m.position.constructor()).multiplyScalar(-1.8);
  window.view = [at.x + dir.x, at.y + 1.3, at.z + dir.z, at.x, at.y + 0.9, at.z];
  await shot(`cape_pool_${name}`);
  window.view = null;
  out.push(`${name}: feet at ${g.body.y.toFixed(2)} m, stretch mean ${s.stretchMeanPct.toFixed(2)}% most ${s.stretchMostPct.toFixed(0)}%, folded ${s.foldedPct.toFixed(0)}%, blown up ${s.blowUps}, laid again ${s.resets}`);
};
await look('stand');
key('keydown', 'KeyW'); await wait(2500); key('keyup', 'KeyW'); await wait(1500);
await look('walk');
key('keydown', 'Space'); await wait(60); key('keyup', 'Space'); await wait(2500);
await look('roll');
key('keydown', 'KeyS'); await wait(2500); key('keyup', 'KeyS'); await wait(1500);
await look('back');
return out;
