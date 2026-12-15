// PLAY_HANG=170 npm run play -- "?trials&soak=130&seed=1" run=scripts/runs/soak.js
// For a game that freezes in play and not in the checks: the checks step the game by hand, and this lets it run
// in real time, the animals and all, with the hero walked about the pool for `soak` seconds. With PLAY_HANG set (to
// more seconds than the soak), a page that stops answering is stopped where it is and the functions it is in are
// printed. See docs/error-reports.md.
const seed = +(new URLSearchParams(location.search).get('seed') ?? 1);
let r = seed * 7919; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
g.teleport(-161.2, 0, 6.8);
g.manual = false;
const t0 = performance.now(); let frames = 0, worst = 0, last = t0; const long = [];
let on = true; const count = (now) => { frames++; const gap = now - last; last = now; if (gap > worst) worst = gap; if (gap > 1000) long.push(`${(gap / 1000).toFixed(1)} s gap at ${((now - t0) / 1000).toFixed(0)} s, hero ${[g.body.x, g.body.z].map((v) => v.toFixed(1))}`); if (on) requestAnimationFrame(count); };
requestAnimationFrame(count);
const SECONDS = +(new URLSearchParams(location.search).get('soak') ?? 120);
while (performance.now() - t0 < SECONDS * 1000) {
  if (Math.hypot(g.body.x + 161, g.body.z - 5) > 8) g.teleport(-161 + (rnd() - 0.5) * 3, 0, 5 + (rnd() - 0.5) * 6);
  const held = [['KeyW', 'KeyA', 'KeyS', 'KeyD'][Math.floor(rnd() * 4)], rnd() < 0.4 ? 'ShiftLeft' : null].filter(Boolean);
  held.forEach((c) => key(c, true));
  if (rnd() < 0.2) { key('KeyE', true); await new Promise((r) => setTimeout(r, 50)); key('KeyE', false); }
  g.setCamera(rnd() * 6.28, 0.2 + rnd() * 0.4);
  await new Promise((r) => setTimeout(r, 400 + rnd() * 1200));
  held.forEach((c) => key(c, false));
}
on = false; g.manual = true;
const m = g.renderer.info.memory;
return [`seed ${seed}: ran ${SECONDS} s, ${frames} frames (${(frames / SECONDS).toFixed(0)} a second), longest gap ${worst.toFixed(0)} ms; geometries ${m.geometries}, textures ${m.textures}, page memory ${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)} MB`, ...long];
