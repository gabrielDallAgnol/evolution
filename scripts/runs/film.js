// One scene of the real game drawn frame by frame, for `npm run film` (scripts/film.mjs), which makes the video.
//   npm run film -- stop thrown before=main          (scenes below; docs/filming-changes.md)
// Time is stepped, not run: the same keys at the same moments in every version, whatever the machine.
const q = new URLSearchParams(location.search);
const name = q.get('film');
const V = g.camera.position.constructor;
const send = (code, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code, key: code }));
const skip = (s) => { for (let i = 0; i < s * 60; i++) g.step(1 / 60, false); };
const still = () => { for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {}; };
const down = (code) => () => send(code, true);
const up = (code) => () => send(code, false);
const tap = (code, at) => [[at, down(code)], [at + 0.08, up(code)]];
const open = () => { still(); g.teleport(g.level.spawn.x + 6, 0, -1.5); g.setCamera(-Math.PI / 2, 0.2); skip(1); };
/** From his side, following him: far (m), how high the camera and what it looks at, and the way round (0: from +z). */
const side = (far, high, at, round = 0) => () => {
  const { x, y, z } = g.body;
  g.camera.position.set(x + Math.sin(round) * far, y + high, z + Math.cos(round) * far);
  g.camera.lookAt(x, y + at, z);
};
const play = () => {};
let head = null;
g.heroModel.traverse((o) => { if (!head && o.isBone && /Head$/.test(o.name)) head = o; });
const face = () => {
  const h = head.getWorldPosition(new V());
  const yaw = g.controller.yaw ?? g.heroModel.rotation.y;
  const f = new V(0, 0, 1).applyQuaternion(g.heroModel.getWorldQuaternion(g.camera.quaternion.clone())).setY(0).normalize();
  g.camera.position.copy(h).addScaledVector(f, 0.62).add(new V(0, 0.08, 0));
  g.camera.lookAt(h.x, h.y + 0.07, h.z);
};
const slimeBefore = (gap) => {
  const s = g.slimes.list[0];
  g.teleport(s.body.x, g.body.y, s.body.z - s.body.radius - gap);
  g.setCamera(Math.PI, 0.2, 4);
  send('KeyW', true); skip(0.05); send('KeyW', false); skip(0.5);
  // (It has hopped about meanwhile.)
  Object.assign(s.body, { x: g.body.x, z: g.body.z + s.body.radius + gap, vx: 0, vz: 0 });
};
// Each: how long (s), the camera, what to do first, and keys at their moments.
const SCENES = {
  stop: { long: 3.6, cam: side(2.6, 0.7, 0.75), ready: open, keys: [[0.2, down('KeyW')], [0.9, down('ShiftLeft')], [2.1, up('KeyW')], [2.1, up('ShiftLeft')]] },
  feet: { long: 2.6, cam: side(1.35, 0.3, 0.25), ready: open, keys: [[0.2, down('KeyW')], [1.8, up('KeyW')]] },
  turn: { long: 2.6, cam: side(2.6, 0.7, 0.75), ready: open, keys: [[0.4, down('KeyS')], [1.4, up('KeyS')]] },
  breath: { long: 4, cam: side(1.7, 1.4, 1.2, -0.6), ready: () => { open(); send('ShiftLeft', true); send('KeyW', true); skip(6); send('KeyW', false); send('ShiftLeft', false); skip(0.6); }, keys: [] },
  struck: { long: 2, cam: side(2.4, 1.1, 0.95), ready: open, keys: [[0.3, () => g.combat.hurt(1, false, Math.PI / 2)]] },
  thrown: { long: 4.2, cam: side(3.2, 1.1, 0.6), ready: open, keys: [[0.3, () => g.combat.hurt(1, true, Math.PI / 2)]] },
  roll: { long: 2.6, cam: play, ready: open, keys: [[0.2, down('KeyW')], ...tap('Space', 0.8), [2, up('KeyW')]] },
  strike: { long: 2.2, cam: side(2.5, 0.9, 0.6, Math.PI / 2), ready: () => { skip(3); slimeBefore(1.3); }, keys: [...tap('KeyJ', 0.1), ...tap('KeyJ', 0.7)] },
  blink: { long: 4, cam: face, ready: open, keys: [[2.4, () => g.combat.hurt(1, false, 0)]] },
};
const s = SCENES[name];
if (!s) throw new Error(`no scene called "${name}": ${Object.keys(SCENES).join(', ')}`);
skip(1);
s.ready();
const keys = [...s.keys].sort((a, b) => a[0] - b[0]);
const FAR = +(q.get('far') || 30);
const every = 60 / (+q.get('rate') || 30);
for (let i = 0; i < s.long * 60; i++) {
  while (keys.length && i / 60 >= keys[0][0]) keys.shift()[1]();
  g.step(1 / 60, false);
  if (i % every) continue;
  s.cam();
  // (Only what is near is drawn: with no graphics chip the whole view takes twice as long.)
  g.camera.far = FAR;
  g.camera.updateProjectionMatrix();
  g.camera.updateMatrixWorld();
  g.draw();
  shots[`film_${q.get('as')}_${name}_${String(Math.round(i / every)).padStart(4, '0')}`] = g.renderer.domElement.toDataURL('image/jpeg', 0.92);
}
