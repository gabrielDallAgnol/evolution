// Kneeling (key 0), then pushed forward: he must not slide on his knees; he gets up, then walks.
//   npm run play -- run=scripts/runs/kneel-move.js
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code === 'KeyW' ? 'w' : code.slice(-1).toLowerCase() }));
let hips = null;
g.heroModel.traverse((o) => { if (!hips && o.isBone && /Hips$/.test(o.name)) hips = o; });
const at = () => hips.getWorldPosition(g.camera.position.clone());
for (let i = 0; i < 30; i++) g.step(1 / 30);
const out = [];
const say = (what) => { const p = at(); out.push(`${what}: hips ${(p.y * 100).toFixed(0)} cm up, at ${p.x.toFixed(2)},${p.z.toFixed(2)}`); };
say('standing');
key('Digit0', true); g.step(1 / 30); key('Digit0', false);
for (let i = 0; i < 75; i++) g.step(1 / 30);
say('after 2.5 s');
key('KeyW', true);
for (let i = 0; i < 30; i++) g.step(1 / 30);
say('W held 1 s');
for (let i = 0; i < 45; i++) g.step(1 / 30);
say('W held 2.5 s');
for (let i = 0; i < 45; i++) g.step(1 / 30);
say('W held 4 s');
key('KeyW', false);
return out;
