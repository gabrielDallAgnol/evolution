// npm run play -- "?fair&cape" run=scripts/runs/cape.js size=960x600   The cape (hero/cape.ts, docs/cloth.md) in the real
// game in real time: standing, walking and running, a picture of each and its numbers.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
g.manual = false;
const cape = () => g.features.cape;
for (let i = 0; i < 100 && !(cape()?.stats().backend || '').startsWith('W') && !(cape()?.stats().backend || '').startsWith('none'); i++) await wait(100);
await wait(3000);
const out = { stand: cape().stats() };
await shot('cape_stand');
const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code }));
key('keydown', 'KeyW'); await wait(3000);
out.walk = cape().stats(); await shot('cape_walk');
key('keydown', 'ShiftLeft'); await wait(3000);
out.run = cape().stats(); await shot('cape_run');
key('keyup', 'ShiftLeft'); key('keyup', 'KeyW'); await wait(2000);
out.stop = cape().stats(); await shot('cape_stop');
return out;
