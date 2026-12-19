// npm run play -- "?trials" run=scripts/runs/face-play.js     Which face the hero wears, second by second, through running, a hit, eating and standing about.
for (let i = 0; i < 100 && !window.__FACE__?.(); i++) go(0.1);
const face = window.__FACE__?.();
if (!face) return 'no face';
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { key(code, true); go(1 / 60); key(code, false); };
const log = {};
const watch = (name, seconds) => {
  const seen = {};
  for (let f = 0; f < seconds * 60; f++) { go(1 / 60); const k = `${face.eyes}/${face.mouth}`; seen[k] = (seen[k] ?? 0) + 1; }
  log[name] = Object.entries(seen).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${(n / 60).toFixed(1)}s`).join(', ');
};
watch('standing', 12);
key('KeyW', true); key('ShiftLeft', true); watch('running', 6); key('ShiftLeft', false); key('KeyW', false);
watch('after running', 3);
tap('KeyH'); watch('hit', 2);
tap('KeyN'); watch('knocked down', 4);
const bush = [...g.forest.fruitBushes].sort((a, b) => Math.hypot(a.x - g.body.x, a.z - g.body.z) - Math.hypot(b.x - g.body.x, b.z - g.body.z))[0];
g.teleport(bush.x, 0, bush.z - 1.3); g.setCamera(Math.PI, 0.2, 4); go(0.3); key('KeyW', true); go(0.25); key('KeyW', false); go(0.4); tap('KeyE');
watch('eating', 8);
return log;
