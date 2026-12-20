// What a whole frame costs the graphics chip at three places, as the page is set up: to set two set-ups side by side
// (`?post=0` against `?smooth=fxaa&grade=storybook`, say). The chip is made to finish each frame before the clock is
// read; the middle of 30, taken twice.   npm run play -- "?fair&quality=low" size=2560x1440 run=scripts/runs/frame-whole.js
const gl = g.renderer.getContext();
const px = new Uint8Array(4);
const cost = (n = 30) => { const t = []; for (let i = 0; i < n; i++) { const a = performance.now(); g.step(0, true); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); } t.sort((a, b) => a - b); return +t[n >> 1].toFixed(1); };
const out = [];
for (const [name, x, z, yaw] of [['cave, looking out', -175, -50, 0], ['woods', -160, 34, 2.4], ['home', -145, 0, 0]]) {
  g.teleport(x, 0, z);
  g.setCamera(yaw, 0.3);
  go(1.5);
  cost(8);
  out.push(`${name} ${cost()} ${cost()}`);
}
return out.join(' | ');
