// npm run play -- "?fair&blind" run=scripts/runs/size-round3.js size=160x100
// What the second review of the gift left, mended in round 3 (docs/size-gift.md, "Round 3"), each asked for a number:
//   count   COUNT 2 with two things held: the room and then the house are folded up, and neither is let go of.
//   solid   Asked past his reach (REACH 5), the house shudders with its walls still in the level: the blockers are
//           counted through it, and he is walked at the back wall meanwhile.
//   room    A room folded up and his REACH then lowered: it goes back where it stood by itself. And a room set down:
//           its places are kept while the pieces come down (he is put on one, and must be off it when they stand).
//   tree    An oak cut three blows of four, made big and felled in the middle of the pop: it takes the size it was
//           going to (big), and gives 7 logs, not 16. One felled on its way back: its planted size. One made big
//           after one blow of four: 13 logs.
//   turn    The house, every repair done, with a stool built small and grown in it: folded, carried, and set down by
//           one who faces west, east and south: its door toward him each time, its walls, its doorway, the stool
//           indoors and turned with it, the low growth cleared under it and back where it stood. Then home, as built.
//   toys    How large the folded house and room ride, and their light; `&pics` (size=960x540) takes
//           scratch/shots/pocket_toys.jpg from the game's own camera and pocket_house_turned.jpg.
// `&only=count,solid` runs some. It ends with `faults` and `notANumber`, which must both be `none`. The animals are
// held still. What was kept in this browser is put back at the end.
g.features.journey?.quiet();
const Q = new URLSearchParams(location.search);
const ONLY = (Q.get('only') ?? '').split(',').filter(Boolean);
const want = (name) => !ONLY.length || ONLY.includes(name);
const THREE = await import('/scripts/runs/three.js');
const { HOUSE, HOUSE_AT, inHouse, turnedBy } = await import('/src/game/world/level.ts');
const { PLOT, PLACE_KEY } = await import('/src/game/home/house.ts');
const G = g.features.sizeGift, H = g.features.houseGift, R = g.features.roomGift, B = g.features.smallBuild, L = g.features.landGift;
const gift = g.features.gift.gift, S = g.features.gift.sizeables;
const level = g.level, house = g.house;
const r = (n, p = 2) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : n);
const KEYS = ['spire.gift.v1', 'spire.journey.v1', PLACE_KEY, 'spire.builds.v1', 'spire.house.v2', 'spire.smallbuilds.v1', 'spire.reader.v1'];
const kept = KEYS.map((k) => localStorage.getItem(k));
const out = {}, faults = [], bad = [];
const must = (ok, what) => { if (!ok) faults.push(what); return !!ok; };
const send = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const pass = (seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) g.step(1 / 60, false); };
const keys = (code, seconds) => { send(code, true); pass(seconds); send(code, false); };
const tap = (code) => { send(code, true); g.step(1 / 60, false); send(code, false); };
const bones = [];
g.heroModel.traverse((o) => { if (o.isBone) bones.push(o); });
const sound = (where) => {
  if (bones.some((b) => !Number.isFinite(b.quaternion.x + b.position.x + b.scale.x))) bad.push(`${where}: a bone of his`);
  if (!Number.isFinite(g.body.x + g.body.y + g.body.z + HOUSE_AT.x + HOUSE_AT.z + HOUSE_AT.turn)) bad.push(`${where}: where he or the house stands`);
  if (!Number.isFinite(house.model.position.x + house.model.rotation.y + house.model.scale.x)) bad.push(`${where}: the house's model`);
  for (const t of G.things) if (!Number.isFinite(t.scale + t.x + t.z + t.mass)) bad.push(`${where}: ${t.id}`);
  for (const p of R.state().pieces) if (!Number.isFinite(p.x + p.y + p.z + p.scale)) bad.push(`${where}: a piece of the room`);
  for (const b of level.blockers) if (!Number.isFinite(b.x0 + b.x1 + b.z0 + b.z1 + b.y0 + b.y1)) bad.push(`${where}: a blocker`);
  for (const t of B.things) if (!Number.isFinite(t.x + t.z + t.foot + t.drawn + t.yaw)) bad.push(`${where}: ${t.id}`);
};
while (!house.loaded) go(0.2);
go(0.5);
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};

// ----- Walking as a player does: W, with the camera turned so that W goes the way wanted -----
const wayAt = (yaw) => {
  g.teleport(level.spawn.x, 0, level.spawn.z + 9); g.setCamera(yaw, 0.3); pass(0.3);
  const a = { x: g.body.x, z: g.body.z };
  keys('KeyW', 0.5); pass(0.4);
  return Math.atan2(g.body.x - a.x, g.body.z - a.z);
};
const [a0, a1] = [wayAt(0), wayAt(0.5)];
const turnsWith = Math.sign(Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0))) || 1;
const yawFor = (angle) => turnsWith * (angle - a0);
const walkTo = (x, z, { near = 0.25, most = 6 } = {}) => {
  let t = 0;
  while (t < most && Math.hypot(x - g.body.x, z - g.body.z) > near) {
    g.setCamera(yawFor(Math.atan2(x - g.body.x, z - g.body.z)), 0.3);
    keys('KeyW', Math.min(0.25, Math.max(0.05, Math.hypot(x - g.body.x, z - g.body.z) / 4)));
    t += 0.25;
  }
  pass(0.3);
};
const face = (dx, dz) => {
  const far = Math.hypot(dx, dz) || 1;
  for (let i = 0; i < 10; i++) {
    const f = H.state().facing;
    if ((f.x * dx + f.z * dz) / far > 0.985) break;
    g.setCamera(yawFor(Math.atan2(dx, dz)), 0.3); keys('KeyW', 0.1); pass(0.25);
  }
};
const standBy = (id, gap = 0.8) => {
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
    const t = G.things.find((o) => o.id === id);
    if (!t) return false;
    const far = t.radius + g.body.radius + gap;
    g.teleport(t.x + dx * far, 0, t.z + dz * far); pass(0.1);
    face(t.x - g.body.x, t.z - g.body.z);
    if (G.aimed?.id === id) return true;
  }
  return false;
};
const buildStool = (x, z) => {
  const had = B.things.map((t) => t.id);
  B.layPlan('stool', x, z);
  g.teleport(x, 0, z + 1.0); pass(0.1); face(0, -1);
  tap('KeyC');
  let t = 0;
  while (t < 8 && (B.state().building || !B.things.some((o) => !had.includes(o.id)))) { g.step(1 / 60, false); t += 1 / 60; }
  pass(0.3);
  const id = B.things.find((o) => !had.includes(o.id))?.id;
  if (id && standBy(id, 0.7)) { tap('KeyX'); pass(0.6); }
  return id;
};
const made = (id) => B.things.find((o) => o.id === id);
const picture = async (name, eye, look) => { if (!Q.has('pics')) return; if (eye) window.view = [...eye, ...look]; await shot(name); window.view = undefined; };
/** The house stood beside so that it is what he aims at, from its south (as built), east, north or west. */
const byTheHouse = () => {
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    g.teleport(HOUSE_AT.x + dx * (HOUSE.halfX + 1.4), 0, HOUSE_AT.z + dz * (HOUSE.halfZ + 1.4) + (dz ? 0 : 0.3)); pass(0.15);
    face(-dx, -dz);
    if (G.aimed?.id === 'house') return true;
  }
  return false;
};

gift.forget(); gift.clear();
const start = { blockers: level.blockers.length, usables: level.usables.length, at: { x: HOUSE_AT.x, z: HOUSE_AT.z, turn: HOUSE_AT.turn } };
out.start = start;
const yard = { x: level.spawn.x + 1, z: level.spawn.z + 12 };

// ===== count: the house and a room take no place among the things he holds =====
let stools = [];
if (want('count') || want('room') || want('toys')) {
  gift.train({ reach: 6, hold: 10, count: 2 });
  stools = [buildStool(yard.x, yard.z), buildStool(yard.x + 1.7, yard.z)];
  must(stools.every((id) => made(id)?.set), `two stools were not grown: ${JSON.stringify(stools.map(made))}`);
}
if (want('count')) {
  const o = {};
  gift.train({ reach: 6, hold: 10, count: 2 });
  const two = [G.things.find((t) => t.klass === 'pebble'), G.things.find((t) => t.id.startsWith('turnip'))];
  o.asked = two.map((t) => `${t.id}: ${S.ask(t.id, 'big')?.kind}`);
  pass(0.6);
  o.heldBefore = gift.held.map((c) => c.id);
  o.countBefore = r(gift.training.count, 3);
  // The room, then the house.
  g.teleport(yard.x + 0.85, 0, yard.z + 1.3); pass(0.1); face(0, -1); pass(0.4);
  o.room = { aimed: G.aimed?.id };
  tap('KeyZ'); pass(0.05);
  Object.assign(o.room, { answer: G.last?.kind, letGoOf: G.last?.dropped, staggered: G.last?.stagger });
  pass(1.2);
  o.room.state = R.state().state;
  o.heldAfterTheRoom = gift.held.map((c) => c.id);
  o.house = { aimed: byTheHouse() };
  tap('KeyZ'); pass(0.05);
  Object.assign(o.house, { answer: G.last?.kind, letGoOf: G.last?.dropped, staggered: G.last?.stagger });
  pass(1.6);
  o.house.state = H.state().state;
  o.heldAfterTheHouse = gift.held.map((c) => c.id);
  o.countAfter = r(gift.training.count, 3);
  must(o.room.answer === 'done' && o.room.state === 'folded', `the room was not folded: ${JSON.stringify(o.room)}`);
  must(o.house.answer === 'done' && o.house.state === 'folded', `the house was not folded: ${JSON.stringify(o.house)}`);
  must(o.heldAfterTheHouse.length === 2 && o.heldBefore.every((id) => o.heldAfterTheHouse.includes(id)), `a held thing was let go of for the house or the room: ${JSON.stringify(o)}`);
  must(o.countAfter === o.countBefore, `COUNT was trained by the house or the room: ${o.countBefore} to ${o.countAfter}`);
  out.count = o;
  if (Q.has('pics')) {
    // The two toys at his shoulders, from the game's own camera, at its own distance.
    g.teleport(level.spawn.x + 3, 0, level.spawn.z + 6); pass(0.2); face(0, 1); pass(0.6);
    g.setCamera(yawFor(0), 0.25); pass(0.3);
    await picture('pocket_toys');
    g.setCamera(yawFor(Math.PI), 0.25); pass(0.3);
    await picture('pocket_toys_front');
  }
  out.toys = { house: H.state().toy, houseScale: r(H.state().scale, 3), room: { glow: R.state().glow && r(R.state().glow.across), pieces: R.state().pieces.map((p) => r(p.scale, 3)), stoolTall: r(0.433 * (R.state().pieces[0]?.scale ?? 0), 3) } };
  must(out.toys.house.across >= 0.35 && out.toys.house.glow > 0.4, `the house's toy is small or has no light: ${JSON.stringify(out.toys.house)}`);
  must(out.toys.room.pieces.every((s) => s >= 0.25) && out.toys.room.glow > 0.3, `the room's toys are small or have no light: ${JSON.stringify(out.toys.room)}`);
  // Set down again where they were.
  g.teleport(HOUSE.x - 0.35, 0, HOUSE.z + 4.0); pass(0.2); face(0, -1); pass(0.3);
  tap('KeyX'); pass(1.8);
  must(H.state().state === 'standing' && Math.abs(HOUSE_AT.x - HOUSE.x) + Math.abs(HOUSE_AT.z - HOUSE.z) < 1e-6, `the house did not go home: ${JSON.stringify(H.state().at)} ${G.last?.kind}`);
  g.teleport(yard.x + 0.85, 0, yard.z + 3.2); pass(0.2); face(0, -1); pass(0.3);
  tap('KeyX'); pass(1.4);
  must(R.state().state === 'standing', `the room was not set down: ${R.state().state}`);
  gift.release(); pass(0.6);
  sound('count');
}

// ===== solid: past his reach the house shudders with its walls in the level =====
if (want('solid')) {
  const o = {};
  gift.train({ reach: 5, hold: 5, count: 2 }); gift.clear();
  const before = level.blockers.length;
  // From the north, at the back wall.
  g.teleport(HOUSE_AT.x + 0.6, 0, HOUSE_AT.z - HOUSE.halfZ - 1.2); pass(0.2); face(0, 1); pass(0.3);
  o.aimed = G.aimed?.id;
  tap('KeyZ');
  o.answer = G.last?.kind;
  let least = Infinity, t = 0, smallest = 1, deepest = -Infinity;
  send('KeyW', true); g.setCamera(yawFor(0), 0.3);
  while (t < 6 && (H.state().state !== 'standing' || t < 0.2)) {
    g.step(1 / 60, false); t += 1 / 60;
    least = Math.min(least, level.blockers.length);
    smallest = Math.min(smallest, H.state().scale);
    deepest = Math.max(deepest, g.body.z - (HOUSE_AT.z - HOUSE.halfZ));
  }
  send('KeyW', false); pass(0.3);
  Object.assign(o, { shudderedFor: r(t), smallestOnTheWay: r(smallest, 3), blockersBefore: before, fewestBlockersMeanwhile: least, blockersAfter: level.blockers.length, hePushedAtTheWallAndCameWithinItBy: r(deepest), stateAfter: H.state().state, inHouseNow: inHouse(g.body.x, g.body.z).map((n) => r(n)) });
  must(o.answer === 'overreach' && smallest < 0.6, `the house did not shrink for a moment: ${JSON.stringify(o)}`);
  must(least === before && level.blockers.length === before, `walls left the level while it shuddered: ${JSON.stringify(o)}`);
  must(deepest < 0, `he came into the back wall while it shuddered: ${deepest}`);
  out.solid = o;
  sound('solid');
}

// ===== room: never lost, and its places kept while it comes down =====
if (want('room')) {
  const o = {};
  gift.train({ reach: 6, hold: 5, count: 2 }); gift.clear();
  const was = stools.map((id) => ({ x: made(id).x, z: made(id).z }));
  const seats = house.builds.seats().length;
  g.teleport(yard.x + 0.85, 0, yard.z + 1.3); pass(0.1); face(0, -1); pass(0.4);
  tap('KeyZ'); pass(1.2);
  o.folded = R.state().state;
  g.teleport(yard.x + 8, 0, yard.z + 4); pass(0.3);
  // What he trained is lost: he could never set it down.
  gift.train({ reach: 3 });
  let t = 0;
  while (t < 3 && R.state().state !== 'standing') { g.step(1 / 60, false); t += 1 / 60; }
  pass(0.2);
  o.afterHisReachFellTo3 = { state: R.state().state, cameHome: R.state().cameHome, seconds: r(t), stoolsFromWhereTheyStood: stools.map((id, i) => r(Math.hypot(made(id).x - was[i].x, made(id).z - was[i].z), 3)), away: stools.map((id) => made(id).away), seats: house.builds.seats().length - seats };
  must(o.afterHisReachFellTo3.state === 'standing' && o.afterHisReachFellTo3.stoolsFromWhereTheyStood.every((d) => d < 0.01) && o.afterHisReachFellTo3.seats === 0, `a folded room was lost with the training: ${JSON.stringify(o)}`);

  // Set down with him put where a piece is to stand.
  gift.train({ reach: 6 });
  g.teleport(yard.x + 0.85, 0, yard.z + 1.3); pass(0.1); face(0, -1); pass(0.4);
  tap('KeyZ'); pass(1.2);
  // (Somewhere near where both fit before him.)
  let ahead = null;
  for (const [dx, dz, fx, fz] of [[0.85, 5.5, 0, 1], [4, 3, 1, 0], [-3, 3, -1, 0], [0.85, 7, 0, 1], [6, 6, 1, 0], [-5, 6, -1, 0], [0.85, 9, 0, 1]]) {
    g.teleport(yard.x + dx, 0, yard.z + dz); pass(0.2); face(fx, fz); pass(0.3);
    ahead = R.state().ahead;
    if (ahead?.ok) break;
  }
  tap('KeyX'); pass(0.1);
  o.setDown = { answer: G.last?.kind, fits: ahead?.ok, placesKept: R.state().keptPlaces };
  // (He is put on the first piece's place a tenth of a second after X, and walks on the spot.)
  const first = R.state().pieces[0];
  const spot = { x: ahead.x + (was[0].x - (was[0].x + was[1].x) / 2), z: ahead.z };
  g.teleport(spot.x, 0, spot.z);
  t = 0;
  send('KeyW', true);
  while (t < 2 && R.state().state !== 'standing') { g.step(1 / 60, false); t += 1 / 60; }
  send('KeyW', false); pass(0.3);
  const near = stools.map((id) => made(id)).map((m) => r(Math.hypot(m.x - g.body.x, m.z - g.body.z), 2));
  Object.assign(o.setDown, { state: R.state().state, placesKeptAfter: R.state().keptPlaces, heIsFromEachStool: near, stoolsApart: r(Math.hypot(made(stools[0]).x - made(stools[1]).x, made(stools[0]).z - made(stools[1]).z), 3) });
  must(o.setDown.answer === 'done' && o.setDown.placesKept === 2 && o.setDown.placesKeptAfter === 0, `the room's places were not kept, or were left in the level: ${JSON.stringify(o.setDown)}`);
  must(near.every((d) => d > 0.25), `he stands in a stool that came down on him: ${near}`);
  out.room = o;
  sound('room');
}

// ===== tree: felled in a pop, and wood by the share still uncut =====
if (want('tree')) {
  const o = {};
  gift.train({ reach: 6, hold: 0, count: 6 }); gift.clear();
  const dir = new THREE.Vector2(1, 0);
  const logsNow = () => level.usables.filter((u) => u.kind === 'carry' && !u.material).length;
  const oaks = L.things.filter((t) => t.kind === 'tree' && !t.felled && L.of(t.id).kind === 'tree_oak_a').sort((a, b) => Math.hypot(a.x - level.spawn.x, a.z - level.spawn.z) - Math.hypot(b.x - level.spawn.x, b.z - level.spawn.z));
  const blow = (t) => g.wood.strike(g.wood.find(t.x - t.radius - 0.7, t.z, dir, 'axe'), 'axe', dir);
  const middle = (w) => new THREE.Vector3((w.a.x + w.b.x) / 2, w.height, (w.a.y + w.b.y) / 2);
  /** The trunk broken and its timbers split: how many timbers and logs came of it. */
  const cutUp = (t) => {
    const logs0 = logsNow();
    pass(7);
    const trunk = g.wood.targets.find((w) => w.kind === 'trunk' && w.tree === t);
    if (!trunk) return { fault: 'no trunk lies there' };
    const had = new Set(g.wood.targets);
    const res = { trunkLong: r(trunk.a.distanceTo(trunk.b)), gives: r(trunk.gives, 3) };
    for (let i = 0; i < 40; i++) if (g.wood.strike({ target: trunk, point: middle(trunk) }, 'axe', dir)) break;
    pass(0.5);
    const timbers = g.wood.targets.filter((w) => w.kind === 'timber' && !had.has(w));
    res.timbers = timbers.length;
    res.logsOfEach = timbers.map((w) => w.gives);
    for (const w of timbers) for (let i = 0; i < 40; i++) if (g.wood.strike({ target: w, point: middle(w) }, 'axe', dir)) break;
    pass(0.5);
    res.logs = logsNow() - logs0;
    return res;
  };
  // (a) Three blows of four at its own size, then made big, and felled a tenth of a second into the pop.
  {
    const id = oaks[0].id, t = L.of(id);
    const planted = t.scale;
    for (let i = 0; i < 3; i++) { blow(t); pass(0.3); }
    const left = g.wood.targets.find((w) => w.tree === t).hp;
    const answer = S.ask(id, 'big')?.kind;
    pass(0.1);
    const mid = r(L.thing(id).scale, 3);
    let strokes = 0;
    while (strokes < 12) { strokes++; if (blow(t)) break; }
    const now = L.thing(id);
    pass(1);
    o.cutThreeOfFourThenFelledInThePopToBig = { answer, blowsLeftWhenMadeBig: r(left, 3), scaleWhenStruck: mid, strokesInThatMoment: strokes, took: L.state().settled.at(-1), scaleItFellAt: r(now.scale, 3), itsSizeToTheWood: r(t.sized, 3), scaleASecondLater: r(L.thing(id).scale, 3), heldByTheGift: !!gift.changeOf(id), ...cutUp(t) };
    const c = o.cutThreeOfFourThenFelledInThePopToBig;
    must(mid > 1.05 && mid !== 2.2 && c.scaleItFellAt === 2.2 && c.scaleASecondLater === 2.2 && Math.abs(t.scale - planted * 2.2) < 1e-6, `felled in the pop it did not take the size it was going to: ${JSON.stringify(c)}`);
    must(c.logs === 7, `cut three blows of four and then made big, it gave ${c.logs} logs (7 by the share still uncut; 16 for a tree big from the first blow)`);
  }
  // (b) Made big, its hold run out, and felled on its way back.
  {
    const id = oaks[1].id, t = L.of(id);
    const planted = t.scale;
    for (let i = 0; i < 3; i++) { blow(t); pass(0.3); }
    S.ask(id, 'big');
    let n = 0;
    while (n < 600 && gift.changeOf(id)?.phase !== 'back') { g.step(1 / 60, false); n++; }
    pass(0.08);
    const mid = r(L.thing(id).scale, 3);
    let strokes = 0;
    while (strokes < 12) { strokes++; if (blow(t)) break; }
    pass(1);
    o.felledOnItsWayBack = { heldFor: r(n / 60), scaleWhenStruck: mid, strokesInThatMoment: strokes, took: L.state().settled.at(-1), scaleItFellAt: r(L.thing(id).scale, 3), itsSizeToTheWood: t.sized ?? 'as planted', ...cutUp(t) };
    const c = o.felledOnItsWayBack;
    must(mid !== 1 && c.scaleItFellAt === 1 && Math.abs(t.scale - planted) < 1e-9 && t.sized === undefined, `felled on its way back it did not take its own size: ${JSON.stringify(c)}`);
    must(c.logs === 4 || c.logs === 5, `felled on its way back it gave ${c.logs} logs (4, or 5 with the last blow struck while still a little big)`);
  }
  // (c) One blow of four, then big to the end.
  {
    const id = oaks[2].id, t = L.of(id);
    gift.train({ hold: 10 });
    blow(t); pass(0.3);
    S.ask(id, 'big'); pass(0.6);
    let strokes = 0;
    while (strokes < 40) { strokes++; if (blow(t)) break; pass(0.05); }
    o.oneBlowOfFourThenBig = { strokesBig: strokes, ...cutUp(t) };
    must(o.oneBlowOfFourThenBig.logs === 13, `one blow of four and then big gave ${o.oneBlowOfFourThenBig.logs} logs (13: a quarter of 4 and three quarters of 16)`);
  }
  gift.release(); pass(0.6);
  out.tree = o;
  sound('tree');
}

// ===== turn: the house set down facing him, with what stands in it, and the ground cleared under it =====
if (want('turn')) {
  const o = {};
  gift.train({ reach: 6, hold: 10, count: 6 }); gift.clear();
  // Not yet whole: it is not turned.
  o.beforeItsRepairsAreDone = { turns: house.turns };
  // Every repair done, by the house's own `place` (as the hands do it), each left to go home.
  for (const step of ['wall', 'door', 'bench', 'ladder', 'roof', 'fire', 'bed']) {
    for (const slot of house.slots.filter((s) => s.step === step && !s.species)) { house.place(slot, 1, 'oak'); pass(0.9); }
    if (step === 'bench') { house.made(); pass(0.2); }
  }
  pass(0.5);
  o.repaired = { turns: house.turns, steps: ['wall', 'door', 'bench', 'ladder', 'roof', 'fire', 'bed'].map((s) => `${s}: ${house.done(s)}`) };
  must(house.turns, `the house was not made whole by the script: ${JSON.stringify(o.repaired)}`);
  // A stool built small and grown, in the room.
  const stool = buildStool(HOUSE_AT.x + 0.9, HOUSE_AT.z + 0.3);
  const st0 = made(stool);
  o.stool = { grown: st0?.set, inTheHouse: inHouse(st0.x, st0.z).map((n) => r(n)), yaw: r(st0.yaw, 3) };
  must(st0?.set, 'the stool in the room was not grown');
  const whole = { blockers: level.blockers.length, usables: level.usables.length, seats: house.builds.seats().length };
  const stoolIn = inHouse(st0.x, st0.z);

  /** Its walls and doorway asked where it stands, whichever way it is turned: in its own space. */
  const asked = () => {
    const w = {};
    const at = (lx, lz) => { const [x, z] = turnedBy(HOUSE_AT.turn, lx, lz); return [HOUSE_AT.x + x, HOUSE_AT.z + z]; };
    const local = () => inHouse(g.body.x, g.body.z);
    // At the back wall, from behind it.
    g.teleport(...[at(0.6, -HOUSE.halfZ - 1.4)[0], 0, at(0.6, -HOUSE.halfZ - 1.4)[1]]); pass(0.2);
    walkTo(...at(0.6, 0), { most: 2.5 });
    w.stoppedAtTheBackWall = local()[1] < -HOUSE.halfZ;
    // In by the door.
    g.teleport(...[at(0, HOUSE.halfZ + 1.4)[0], 0, at(0, HOUSE.halfZ + 1.4)[1]]); pass(0.2);
    walkTo(...at(0, 0.3), { most: 4 });
    w.cameInByTheDoor = Math.abs(local()[0]) < HOUSE.halfX && Math.abs(local()[1]) < HOUSE.halfZ - 0.2;
    w.warmthIndoors = r(house.warmth(g.body.x, g.body.z), 2);
    // Beside the doorway, at the front wall.
    g.teleport(...[at(1.4, HOUSE.halfZ + 1.4)[0], 0, at(1.4, HOUSE.halfZ + 1.4)[1]]); pass(0.2);
    walkTo(...at(1.4, 0), { most: 2.5 });
    w.stoppedAtTheFrontWall = local()[1] > HOUSE.halfZ;
    w.booksByTheBed = level.usables.filter((u) => u.kind === 'book' && Math.abs(inHouse(u.x, u.z)[0] + 2.0) < 0.4 && Math.abs(inHouse(u.x, u.z)[1] + 0.75) < 0.5).length;
    const s = made(stool);
    w.stoolInTheHouse = inHouse(s.x, s.z).map((n) => r(n, 3));
    w.stoolMovedInTheHouseBy = r(Math.hypot(inHouse(s.x, s.z)[0] - stoolIn[0], inHouse(s.x, s.z)[1] - stoolIn[1]), 3);
    w.stoolTurnedWithIt = r(Math.atan2(Math.sin(s.yaw - st0.yaw - HOUSE_AT.turn * Math.PI / 2), Math.cos(s.yaw - st0.yaw - HOUSE_AT.turn * Math.PI / 2)), 3);
    w.stoolStops = level.blockers.some((b) => b.round === undefined && s.x > b.x0 && s.x < b.x1 && s.z > b.z0 && s.z < b.z1 && Math.abs(b.y1 - b.y0 - 0.433) < 0.02);
    w.counts = { blockers: level.blockers.length - whole.blockers, usables: level.usables.length - whole.usables, seats: house.builds.seats().length - whole.seats };
    return w;
  };
  o.asBuilt = asked();
  const fine = (w) => w.stoppedAtTheBackWall && w.cameInByTheDoor && w.stoppedAtTheFrontWall && w.booksByTheBed === 3 && w.stoolMovedInTheHouseBy < 0.01 && Math.abs(w.stoolTurnedWithIt) < 0.01 && w.stoolStops && w.counts.blockers === 0 && w.counts.usables === 0 && w.counts.seats === 0;
  must(fine(o.asBuilt), `the whole house as built does not answer as a house: ${JSON.stringify(o.asBuilt)}`);

  const fold = () => {
    const aimed = byTheHouse();
    tap('KeyZ'); pass(1.6);
    return { aimed, answer: G.last?.kind, state: H.state().state, left: H.state().lastFold, grownBack: H.state().cleared.back };
  };
  /** A place where it fits turned `q`, at least `far` from where it stands, for one who faces (fx, fz). */
  const placeFor = (q, far) => {
    let best = null, bestWay = Infinity;
    for (let x = HOUSE.x - 40; x <= HOUSE.x + 40; x += 1) for (let z = HOUSE.z - 40; z <= HOUSE.z + 40; z += 1) {
      const way = Math.hypot(x - HOUSE.x, z - HOUSE.z);
      // (With half a metre to spare each way: he is stood there by a short walk, not to the centimetre.)
      if (way < far || way >= bestWay || ![[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].every(([dx, dz]) => H.fits(x + dx, z + dz, q).ok)) continue;
      [best, bestWay] = [{ x, z }, way];
    }
    return best;
  };
  const FACES = { 1: [-1, 0, 'west'], 3: [1, 0, 'east'], 2: [0, 1, 'south'], 0: [0, -1, 'north'] };
  const release = (q, far) => {
    const p = placeFor(q, far);
    if (!p) return { fault: `no place for it turned ${q}` };
    const [fx, fz, name] = FACES[q];
    const rel = { heFaces: name };
    // He stands so that its ground's near edge is a metre before him, and turns that way.
    const plot = (() => { const [ax, az] = turnedBy(q, PLOT.x0, PLOT.z0), [bx, bz] = turnedBy(q, PLOT.x1, PLOT.z1); return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) }; })();
    const mid = { x: (plot.x0 + plot.x1) / 2, z: (plot.z0 + plot.z1) / 2 };
    const half = Math.abs(fx) * (plot.x1 - plot.x0) / 2 + Math.abs(fz) * (plot.z1 - plot.z0) / 2;
    g.teleport(p.x + mid.x - fx * (half + 1 + g.body.radius), 0, p.z + mid.z - fz * (half + 1 + g.body.radius)); pass(0.2);
    face(fx, fz); pass(0.5);
    const a = H.ahead();
    rel.aheadOfHim = { q: a.q, ok: a.ok, why: a.why, outline: H.state().outline && { q: H.state().outline.q, pale: H.state().outline.colour === 0xf4f1e4 } };
    const him = { x: g.body.x, z: g.body.z };
    tap('KeyX'); pass(1.8);
    const s = H.state();
    const [dx, dz] = turnedBy(HOUSE_AT.turn, 0, 1);
    Object.assign(rel, {
      answer: G.last?.kind, state: s.state, turn: HOUSE_AT.turn, modelTurnedDegrees: r((house.model.rotation.y * 180) / Math.PI, 1),
      movedFromHome: r(Math.hypot(HOUSE_AT.x - HOUSE.x, HOUSE_AT.z - HOUSE.z)),
      itsDoorLooks: [dx, dz], doorTowardHim: r(dx * (him.x - HOUSE_AT.x) + dz * (him.z - HOUSE_AT.z)) > 0 && Math.abs(dx * -fx + dz * -fz - 1) < 1e-9,
      rejoined: s.lastRelease, lowGrowthClearedUnderIt: s.cleared.cleared, kept: localStorage.getItem(PLACE_KEY), ...asked(),
    });
    return rel;
  };

  o.turns = [];
  let far = 16;
  for (const q of [1, 3, 2]) {
    const f = fold();
    must(f.answer === 'done' && f.state === 'folded' && f.left?.grown === 1, `it was not folded with the stool in it: ${JSON.stringify(f)}`);
    const rel = release(q, far);
    far += 3;
    o.turns.push({ folded: f, released: rel });
    must(rel.answer === 'done' && rel.state === 'standing' && rel.turn === q && rel.doorTowardHim, `facing ${rel.heFaces} it was not set down with its door toward him: ${JSON.stringify(rel)}`);
    must(fine(rel), `turned ${q} it does not answer as a house: ${JSON.stringify(rel)}`);
    must(rel.lowGrowthClearedUnderIt > 0, `nothing was cleared under it turned ${q}`);
    must(JSON.parse(rel.kept ?? '{}').turn === q, `its turn was not kept: ${rel.kept}`);
    if (q === 1) await picture('pocket_house_turned', [HOUSE_AT.x + 9, 4.5, HOUSE_AT.z + 5], [HOUSE_AT.x, 1, HOUSE_AT.z]);
    sound(`turned ${q}`);
  }
  must(o.turns[1].folded.grownBack === o.turns[0].released.lowGrowthClearedUnderIt, `what was cleared did not all come back: ${o.turns[1].folded.grownBack} of ${o.turns[0].released.lowGrowthClearedUnderIt}`);
  // Home again, as built.
  const f = fold();
  g.teleport(HOUSE.x - 0.35, 0, HOUSE.z + 4.0); pass(0.2); face(0, -1); pass(0.4);
  tap('KeyX'); pass(1.8);
  o.homeAgain = { folded: f.answer, answer: G.last?.kind, at: { x: HOUSE_AT.x, z: HOUSE_AT.z, turn: HOUSE_AT.turn }, modelTurned: r(house.model.rotation.y, 4), cleared: H.state().cleared, ...asked() };
  must(HOUSE_AT.turn === 0 && Math.abs(HOUSE_AT.x - HOUSE.x) + Math.abs(HOUSE_AT.z - HOUSE.z) < 1e-9 && fine(o.homeAgain), `home again it is not as it was built: ${JSON.stringify(o.homeAgain)}`);
  out.turn = o;
  sound('turn');
}

B.forget?.();
gift.clear();
KEYS.forEach((k, i) => (kept[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, kept[i])));
out.faults = faults.length ? faults : 'none';
out.notANumber = bad.length ? bad : 'none';
return out;
