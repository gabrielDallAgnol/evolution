// npm run play -- "?fair&cape&quality=low" run=scripts/runs/cape.js size=960x600   The cape (hero/cape.ts, docs/cloth.md) in
// the real game in real time: standing, walking, running, turning and stopping, a picture of each, the cloth's speed
// and how much the cape moves on him (swing, cm). Try &capedamp=, &capesmooth=, &capedensity= beside each other.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
g.manual = false;
const cape = () => g.features.cape;
for (let i = 0; i < 150 && !/^(W|none)/.test(cape()?.stats().backend || ''); i++) await wait(100);
await wait(2500);
const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code }));
const out = {};
const phase = async (name, ms) => {
  cape().swingReset();
  await wait(ms);
  const s = cape().stats();
  out[name] = { swingCm: +s.swingCm.toFixed(1), reachCm: +s.reachCm.toFixed(1), speedCmS: +s.speedCmS.toFixed(0), clothSpeed: +(s.clothSpeed * 100).toFixed(0), stepMs: +s.stepMs.toFixed(0) };
  await shot(`cape_${name}`);
};
await phase('stand', 2000);
key('keydown', 'KeyW'); await phase('walk', 3000);
key('keydown', 'ShiftLeft'); await phase('run', 3000);
key('keydown', 'KeyA'); await phase('turn', 2000); key('keyup', 'KeyA');
key('keyup', 'ShiftLeft'); key('keyup', 'KeyW'); await phase('stop', 2500);
const s = cape().stats();
return { damping: s.damping, smoothing: s.smoothing, density: s.density, backend: s.backend, ...out };
