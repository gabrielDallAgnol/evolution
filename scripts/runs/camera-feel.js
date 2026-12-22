// What the camera does to the hero in the picture, in pixels of 1280x720 (docs/camera.md), through each motion it has:
//   roll      his height, standing and out of a run (it should hardly change: a roll must not pump the picture)
//   down      his hips below the middle of the picture as he is thrown down, lies and gets up
//   blow      how far he, and trees 30 m off, move from where they were, frame by frame after a blow: together, the
//             first frame the most; at a slime, struck, thrown down, and with the system's reduced motion
//   wheel     the distance frame by frame for one notch in and one out
//   steering  the self-turning, degrees a second, one pixel of mouse in the middle of it
//   stick     degrees a second for each push of the right stick, alone and on a shallow diagonal
//   rates     the same at 30 and 120 frames a second: the numbers should agree with those at 60
//   npm run play -- "?fair&blind" run=scripts/runs/camera-feel.js size=160x100
// Run it after any change to followCamera.ts, to what shakes it (triggerShake in game.ts), or to a fall or a roll.
const V = g.camera.position.constructor;
const { FollowCamera } = await import('/src/game/hero/followCamera.ts');
const real = FollowCamera.prototype.update;
let view, hero;
FollowCamera.prototype.update = function (dt, f, h, s) { view = this; hero = h; return real.call(this, dt, f, h, s); };
const key = (code, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code, key: code }));
let fps = 60;
const steps = (n, each) => { for (let i = 0; i < n; i++) { g.step(1 / fps, false); g.camera.updateMatrixWorld(true); each?.(i); } };
const secs = (s, each) => steps(Math.round(s * fps), each);
const tap = (code) => { key(code, true); steps(1); key(code, false); };
const idle = () => { for (let i = 0; i < 1200 && (g.toolSwitch || g.controller.state !== 'idle' || g.combat.down); i++) steps(1); };
const px = (p) => { const q = p.clone().project(g.camera); return [q.x * 640, -q.y * 360]; };
const f = (x, n = 1) => +x.toFixed(n);
const every = (a, s) => a.filter((_, i) => i % Math.round(s * fps) === 0).join(' ');
let hips; g.heroModel.traverse((o) => { if (o.isBone && /Hips$/.test(o.name)) hips ??= o; });
const tall = () => px(new V(g.body.x, hero.drawY, g.body.z))[1] - px(new V(g.body.x, hero.drawY + 1.7, g.body.z))[1];
const X = g.level.spawn.x + 6, Z = -1.5;
const spoiled = []; let label = '';
const place = (yaw = 2.356) => { idle(); if (g.combat.health < 99) spoiled.push(`${label}health ${Math.round(g.combat.health)}`); g.combat.health = 100; for (const h of [g.boars, g.rabbits]) h?.list.forEach((one, i) => one.placeAt(X + 60 + i * 3, Z + 40, 0)); g.slimes.list.forEach((one, i) => one.placeAt(X + 12 + i * 3, Z + 9, 0)); g.teleport(X, 0, Z); g.setCamera(yaw, 0.22); key('KeyW', true); secs(0.05); key('KeyW', false); secs(1); };
const out = {};
const heights = (a) => `${a[0]} to ${Math.min(...a)} px (${f((Math.min(...a) / a[0] - 1) * 100, 0)}%)`;
/** Pixels moved by a point over him and by one far beyond, from just before the shake starts, a value a frame. */
const jolt = (start, seconds = 0.4) => {
  const before = view.shake; let hit = false; view.shake = function (a) { hit = true; before.call(this, a); };
  const him = () => px(new V(view.focus.x, view.focus.y - 0.45, view.focus.z)), far = new V();
  far.copy(view.focus).addScaledVector(view.dir, -30);
  let was = [him(), px(far)]; const a = [], b = []; const look = () => { const now = [him(), px(far)]; if (!hit) was = now; else { a.push(f(Math.hypot(now[0][0] - was[0][0], now[0][1] - was[0][1]))); b.push(f(Math.hypot(now[1][0] - was[1][0], now[1][1] - was[1][1]))); } };
  key(start, true); steps(1, look); key(start, false); for (let i = 0; i < 2 * fps && a.length < seconds * fps; i++) steps(1, look);
  delete view.shake; return `him ${every(a, 1 / 60)} | trees ${every(b, 1 / 60)}`;
};
const blow = () => { place(0); const one = g.slimes.list[0]; one.placeAt(g.body.x, g.body.z - one.body.radius - 0.4, 0); return jolt('KeyJ'); };
const all = (n) => {
  let a = [], v = []; const see = () => { a.push(f(tall(), 0)); v.push(f(g.camera.fov)); };
  place(); see(); tap('Space'); secs(1, see); out[n + 'roll, standing'] = `${heights(a)}; lens to ${Math.max(...v)} deg`;
  place(); key('ShiftLeft', true); key('KeyW', true); secs(1.2); a = []; v = []; see(); tap('Space'); secs(1, see); key('KeyW', false); key('ShiftLeft', false); out[n + 'roll out of a run'] = `${heights(a)}; lens ${Math.min(...v)} to ${Math.max(...v)} deg`;
  place(); a = []; tap('KeyN'); secs(3, () => { hips.updateWorldMatrix(true, false); a.push(f(px(hips.getWorldPosition(new V()))[1], 0)); }); out[n + 'down, hips px below the middle, every 0.2 s'] = every(a, 0.2);
  out[n + 'blow on a slime'] = blow();
  place(); out[n + 'struck (H)'] = jolt('KeyH');
  place(); out[n + 'thrown down (N)'] = jolt('KeyN');
  const wheel = (deltaY) => { g.renderer.domElement.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })); const d = [f(view.dist, 2)]; secs(0.5, () => d.push(f(view.dist, 2))); return every(d, 1 / 30); };
  place(); out[n + 'wheel, one notch in'] = wheel(-120); secs(0.5); out[n + 'wheel, one notch out'] = wheel(120);
};
secs(0.5);
all('');
if (view.calm) { const mm = view.calm; view.calm = { matches: true }; out['reduced motion: blow on a slime'] = blow(); place(); const v = []; tap('Space'); secs(1, () => v.push(g.camera.fov)); out['reduced motion: roll, lens'] = `${f(Math.min(...v))} to ${f(Math.max(...v))} deg`; view.calm = mm; }
// A wall behind the camera must still pull it in at once, whatever the wheel is doing (the solids are stood in for).
{ place(); const own = view.raycaster.intersectObjects; let wall = 9; const rows = [];
  view.raycaster.intersectObjects = () => (view.raycaster.far > wall ? [{ distance: wall }] : []);
  const notch = (deltaY) => g.renderer.domElement.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }));
  for (let i = 0; i < 48; i++) { if (i === 4) wall = 3; if (i === 12) notch(-120); if (i === 24) wall = 9; if (i === 30) notch(120); steps(1); rows.push(f(view.dist, 2)); }
  view.raycaster.intersectObjects = own; out['a wall at 3 m comes (frame 4), a notch in (12), the wall goes (24), a notch out (30)'] = rows.join(' '); }
Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => g.renderer.domElement });
let y;
place(); key('ShiftLeft', true); key('KeyD', true); secs(1.7); y = view.yaw; const rate = [];
steps(75, (i) => { rate.push(f((view.yaw - y) * 60 * 57.3, 0)); y = view.yaw; if (i === 5) window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 1, movementY: 0 })); });
key('KeyD', false); key('ShiftLeft', false); out['steering, 1 px of mouse after the 6th frame'] = rate.slice(0, 20).join(' ') + ' ... then every 6: ' + rate.slice(20).filter((_, i) => i % 6 === 0).join(' ');
place(); secs(1); const pad = { connected: true, mapping: 'standard', buttons: [], axes: [0, 0, 0, 0] }; const pads = navigator.getGamepads; navigator.getGamepads = () => [pad];
const turn = (x, z) => { pad.axes = [0, 0, x, z]; y = view.yaw; const p = view.pitch; view.pitch = 0.4; steps(1); const r = `${f((y - view.yaw) * 60 * 57.3)}${z ? `, up-down ${f((view.pitch - 0.4) * 60 * 57.3)}` : ''}`; view.pitch = p; return r; };
out['stick to deg/s'] = [0.1, 0.17, 0.19, 0.21, 0.3, 0.6, 0.8, 1].map((v) => `${v}: ${turn(v, 0)}`).join(' | ') + ` | 0.6 and 0.15: ${turn(0.6, 0.15)} | a worn stick, 0.12 both ways: ${turn(0.12, 0.12)}`;
pad.axes = [0, 0, 0, 0]; navigator.getGamepads = pads;
// With the view near level, on land and wading: thrown down, the camera must not be pulled in to him.
for (const [name, x, z, pitch] of [['land, view from below', X, Z, -0.18], ['land, view level', X, Z, 0]]) {
  place(); g.teleport(x, 0, z); g.setCamera(2.356, pitch); secs(1); const d = []; tap('KeyN'); secs(3, () => d.push(g.camera.position.distanceTo(view.focus)));
  out[`thrown, ${name}: camera's distance`] = `${f(d[0], 2)} at first, least ${f(Math.min(...d), 2)}`;
}
for (fps of [30, 120]) all(`${fps} a second: `);
FollowCamera.prototype.update = real;
if (spoiled.length) out['health lost between cases (blows asked for, or an animal)'] = spoiled.join('; ');
return out;
