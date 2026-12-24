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
/** With an animal within 5 m he keeps still. */
const alone = () => { for (const h of [g.boars, g.rabbits, g.slimes]) for (const o of h?.list ?? []) o.object.visible = false; };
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
const axe = async () => {
  const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
  if (!g.equipment.carried.includes('axe')) { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); }
};
const inHand = async () => { await axe(); if (g.equipment.held !== 'axe') { send('KeyQ', true); skip(0.05); send('KeyQ', false); skip(3); } };
/** An angry boar, its mind stopped, so far ahead of him and so far round (radians). */
const boarNear = (far, round = 0) => {
  const b = g.boars.list[0], yaw = g.controller.yaw + round;
  b.placeAt(g.body.x + Math.sin(yaw) * far, g.body.z + Math.cos(yaw) * far, yaw + Math.PI);
  b.object.visible = true;
  b.mood = 'angry';
};
const thing = (label) => g.level.usables.find((u) => u.label === label);
/** Standing a step from a thing of `?trials`. */
const beside = (label, x = 0, z = -1.1) => { still(); const t = thing(label); g.teleport(t.x + x, 0, t.z + z); g.setCamera(Math.PI, 0.2); skip(1); };
// ----- The gift of size (docs/size-gift.md): each scene trains him by the script, and stands him by a thing -----
const GIFT = () => g.features.gift.gift;
/** Trained to a REACH, with every card of the journey already shown (`cards` false) or none (`cards` true). */
const trained = (reach, cards = false) => {
  still();
  const J = g.features.journey;
  localStorage.setItem('spire.journey.v1', JSON.stringify({ done: cards ? [] : [0, 1, 2, 3, 4, 5, 6] }));
  if (cards) J.forget(); else J.reread();
  GIFT().train({ reach, hold: 2, count: 2 }); GIFT().clear();
  skip(0.2);
};
/** Standing south of a place and facing it (north), so that what is there is what he aims at. */
const southOf = (x, z, gap) => { g.teleport(x, 0, z + gap); g.setCamera(0, 0.25, 4); send('KeyW', true); skip(0.08); send('KeyW', false); skip(0.6); };
const giftThing = (test) => g.features.sizeGift.things.find(test);
/** A fixed camera: from a place, looking at a place. */
const fixed = (eye, at) => () => { g.camera.position.set(...eye); g.camera.lookAt(...at); };
let giftCam = () => {};
// Each: how long (s), the camera, what to do first, and keys at their moments.
const SCENES = {
  // The gift (with=fair): a pebble grown for the first time, with its card; a slime grown and snapping back; a stool
  // built small and grown; the house folded up and released.
  gift_pebble: {
    long: 5.6, cam: () => giftCam(), keys: [...tap('KeyX', 0.5), ...tap('KeyZ', 4.4)],
    ready: () => { trained(0, true); const p = giftThing((t) => t.id === 'pebble 4'); southOf(p.x, p.z, 1.1); giftCam = fixed([p.x + 1.5, 0.75, p.z + 1.7], [p.x, 0.3, p.z + 0.5]); },
  },
  gift_slime: {
    long: 4.6, cam: () => giftCam(), keys: tap('KeyX', 0.5),
    ready: () => {
      trained(3);
      const s = g.slimes.list[0];
      // (Clear of the pebbles laid at home, which would take the aim; and it is driven by its own update alone, with no mind.)
      const [x, z] = [g.level.spawn.x + 4, g.level.spawn.z + 14];
      Object.assign(s.body, { x, z, vx: 0, vz: 0 });
      southOf(x, z, 1.5);
      Object.assign(s.body, { x, z, vx: 0, vz: 0 });
      const step = g.step;
      g.step = (dt, draw) => { step(dt, draw); s.update(dt, g.level); Object.assign(s.body, { x, z }); };
      giftCam = fixed([x + 2.6, 1.2, z + 2.4], [x, 0.6, z + 0.6]);
    },
  },
  gift_stool: {
    long: 6.4, cam: () => giftCam(), keys: [...tap('KeyC', 0.4), ...tap('KeyX', 4.9)],
    ready: () => {
      trained(2);
      const [x, z] = [g.level.spawn.x + 4, g.level.spawn.z + 14];
      g.features.smallBuild.forget();
      g.features.smallBuild.layPlan('stool', x, z);
      southOf(x, z, 1.0);
      giftCam = fixed([x + 1.9, 1.0, z + 1.6], [x, 0.3, z + 0.3]);
    },
  },
  gift_house: {
    long: 5.6, cam: () => giftCam(), keys: [...tap('KeyZ', 0.5), ...tap('KeyX', 3.2)],
    ready: async () => {
      trained(6);
      const { HOUSE } = await import('/src/game/world/level.ts');
      while (!g.house.loaded) skip(0.2);
      southOf(HOUSE.x, HOUSE.z, HOUSE.halfZ + 1.7);
      giftCam = fixed([HOUSE.x + 5.5, 2.6, HOUSE.z + 8.5], [HOUSE.x + 0.3, 1.3, HOUSE.z + 0.6]);
    },
  },
  stop: { long: 3.6, cam: side(2.6, 0.7, 0.75), ready: open, keys: [[0.2, down('KeyW')], [0.9, down('ShiftLeft')], [2.1, up('KeyW')], [2.1, up('ShiftLeft')]] },
  feet: { long: 2.6, cam: side(1.35, 0.3, 0.25), ready: open, keys: [[0.2, down('KeyW')], [1.8, up('KeyW')]] },
  turn: { long: 1.2, cam: side(1.6, 0.55, 0.42, 0.5), ready: open, keys: [[0.3, down('KeyS')], [0.5, up('KeyS')]] }, // (best with rate=60 slow=0.2)
  breath: { long: 4, cam: side(1.7, 1.4, 1.2, -0.6), ready: () => { open(); send('ShiftLeft', true); send('KeyW', true); skip(6); send('KeyW', false); send('ShiftLeft', false); skip(0.6); }, keys: [] },
  struck: { long: 2, cam: side(2.4, 1.1, 0.95), ready: open, keys: [[0.3, () => g.combat.hurt(1, false, Math.PI / 2)]] },
  thrown: { long: 4.2, cam: side(3.2, 1.1, 0.6), ready: open, keys: [[0.3, () => g.combat.hurt(1, true, Math.PI / 2)]] },
  roll: { long: 2.6, cam: play, ready: open, keys: [[0.2, down('KeyW')], ...tap('Space', 0.8), [2, up('KeyW')]] },
  strike: { long: 2.2, cam: side(2.5, 0.9, 0.6, Math.PI / 2), ready: () => { skip(3); slimeBefore(1.3); }, keys: [...tap('KeyJ', 0.1), ...tap('KeyJ', 0.7)] },
  rollout: { long: 1.7, cam: side(2.7, 1.2, 0.8, Math.PI / 2), ready: async () => { await inHand(); slimeBefore(1.1); }, keys: [...tap('KeyJ', 0.1), [0.58, down('KeyD')], ...tap('Space', 0.62), [0.8, up('KeyD')]] },
  tool: { long: 1.8, cam: side(1.7, 1.1, 0.85), ready: async () => { await inHand(); open(); send('ShiftLeft', true); send('KeyW', true); skip(1.35); }, keys: tap('KeyQ', 0.2) },
  ready: { long: 3.4, cam: side(2.9, 1.2, 0.9, 0.5), ready: open, keys: [[0.5, () => boarNear(3.2, 0.9)]] },
  aside: { long: 1.9, cam: side(5.2, 2.6, 0.4, 0.3), ready: () => { open(); boarNear(3, 0); skip(1.5); }, keys: tap('Space', 0.3) },
  hurt: { long: 4, cam: side(1.9, 1.15, 0.95, -Math.PI / 4), ready: open, keys: [[0.6, () => (g.combat.health = 12)]] },
  // (with=trials)
  pick: { long: 3, cam: side(2.2, 1, 0.55, -Math.PI / 2), ready: () => beside('mushroom'), keys: tap('KeyE', 0.2) },
  log: { long: 5, cam: side(2.6, 1.1, 0.6, -Math.PI / 2 + 0.5), ready: () => beside('log', 0.25, -1.4), keys: tap('KeyE', 0.2) },
  // What he does left alone, asked for at once (with='trials&restless&act=think', quoted; the stretch if none is named; `&long=8.4` seconds for a longer one).
  idle: {
    long: +(q.get('long') || 7.2), cam: side(3, 1.2, 1.05, Math.PI + 0.6), ready: () => { open(); alone(); skip(0.5); }, keys: [[0.3, () => ask()]],
  },
  blink: { long: 4, cam: face, ready: open, keys: [[2.4, () => g.combat.hurt(1, false, 0)]] },
};
let ask = () => {};
if (name === 'idle') {
  // (An older version has no such thing: he stands.)
  const own = await import('/src/game/hero/restless.ts').catch(() => null);
  if (own) { let act = null; own.Restless.prototype.update = () => { const a = act; act = null; return a; }; ask = () => (act = q.get('act') ?? 'stretch'); }
}
const s = SCENES[name];
if (!s) throw new Error(`no scene called "${name}": ${Object.keys(SCENES).join(', ')}`);
skip(1);
await s.ready();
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
  // (`&label`: which version it is, written here where ffmpeg cannot.)
  let from = g.renderer.domElement;
  if (name.startsWith('gift_')) {
    // What the page draws over the game is part of these scenes: the impact words, and the journey's card.
    const c = Object.assign(document.createElement('canvas'), { width: from.width, height: from.height }), x = c.getContext('2d');
    x.drawImage(from, 0, 0);
    for (const over of document.querySelectorAll('body > canvas')) if (over.style.zIndex === '5' && over.width) x.drawImage(over, 0, 0, c.width, c.height);
    const card = document.querySelector('#journey-card canvas');
    if (card) {
      const k = +(/scale\(([\d.]+)\)/.exec(card.style.transform)?.[1] ?? 1), w = c.width * 0.9 * k, h = (w * card.height) / card.width;
      x.globalAlpha = +card.style.opacity || 0;
      x.drawImage(card, (c.width - w) / 2, (c.height - h) / 2, w, h);
      x.globalAlpha = 1;
    }
    from = c;
  }
  if (q.has('label')) {
    const c = Object.assign(document.createElement('canvas'), { width: from.width, height: from.height }), x = c.getContext('2d');
    x.drawImage(from, 0, 0);
    x.font = `bold ${Math.round(c.height / 14)}px sans-serif`;
    const text = q.get('as').toUpperCase(), p = c.height / 40;
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(p, p, x.measureText(text).width + 2 * p, c.height / 10);
    x.fillStyle = '#fff'; x.fillText(text, 2 * p, p + c.height / 13.5);
    from = c;
  }
  shots[`film_${q.get('as')}_${name}_${String(Math.round(i / every)).padStart(4, '0')}`] = from.toDataURL('image/jpeg', 0.92);
}
