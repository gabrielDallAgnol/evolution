// npm run play -- "?fair&blind" run=scripts/runs/size-house.js size=160x100
// The house in his pocket (docs/size-gift.md, src/game/gift/houseGift.ts, src/game/home/house.ts). A stool is made in
// the house first, so that something made and something to sit on go with it. Then: the house is not offered to one
// untrained; at REACH 4 it shudders and refuses, at 5 it shrinks a moment and snaps back; at 6 the key (Z) folds it up.
// It prints the time of the fold, what left the level, that he walks over where it stood, the 25 m walked with it at
// his shoulder, the outline's colour where it fits and where it does not, the release (X), what rejoined the level,
// that its walls stop him there and its door lets him in, that he sits on the stool inside, that a log has its place in
// the wall there, and what the browser kept. `&pics` (use size=640x400) takes three pictures: scratch/shots/house_gone.jpg,
// house_toy.jpg and house_moved.jpg.
// `&houseat=-125,-2` (the game's own switch) starts with the house standing there, as a reload does after a move: the
// run then only asks whether the walls, the door and the places of its steps are there. `&houseat=-150,-6,away` starts
// with it folded up, as a reload does while he carries it: the run sets it down at -125, -2 and asks the same.
// `&animals` lets the animals move (they are held still otherwise: see below).
// It ends with `notANumber`, which must be `none`. What was kept in this browser is put back at the end.
g.features.journey?.quiet(); // (no card of the journey: it holds the picture still for over a second, and these are timed)
const Q = new URLSearchParams(location.search);
const THREE = await import('/scripts/runs/three.js');
const { HOUSE, HOUSE_AT } = await import('/src/game/world/level.ts');
const { PLOT, LADDER, PLACE_KEY, readHousePlace } = await import('/src/game/home/house.ts');
const { PLANS } = await import('/src/game/home/builds.ts');
const G = g.features.sizeGift, H = g.features.houseGift, gift = g.features.gift?.gift;
if (!G || !H || !gift) throw new Error('the gift or the house gift is not in this game');
const house = g.house, level = g.level;
const r = (n, p = 2) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : n);
const send = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { send(code, true); g.step(1 / 60, false); send(code, false); };
const KEYS = ['spire.gift.v1', PLACE_KEY, 'spire.builds.v1', 'spire.house.v2', 'spire.smallbuilds.v1'];
const kept = KEYS.map((k) => localStorage.getItem(k));
const out = {}, bad = [];
const bones = [];
g.heroModel.traverse((o) => { if (o.isBone) bones.push(o); });
const sound = (where) => {
  house.model.updateMatrixWorld(true);
  house.model.traverse((c) => { if (c.matrixWorld.elements.some((e) => !Number.isFinite(e))) bad.push(`${where}: a part of the house is drawn nowhere`); });
  for (const b of level.blockers) if (!Number.isFinite(b.x0 + b.x1 + b.z0 + b.z1 + b.y0 + b.y1)) bad.push(`${where}: a blocker`);
  for (const u of level.usables) if (!Number.isFinite(u.x + u.z + u.height)) bad.push(`${where}: ${u.label}`);
  for (const s of house.slots) if (!Number.isFinite(s.at.x + s.at.z + s.home.x + s.home.z)) bad.push(`${where}: a place of a step`);
  if (bones.some((b) => !Number.isFinite(b.quaternion.x + b.position.x + b.scale.x))) bad.push(`${where}: a bone of his`);
  if (!Number.isFinite(g.body.x + g.body.y + g.body.z + LADDER.x + LADDER.z + HOUSE_AT.x + HOUSE_AT.z)) bad.push(`${where}: where he or the house stands`);
};
while (!house.loaded) go(0.2);
go(0.5);
// The animals are kept where they are, unless `&animals`: a boar lives 8 m from where the house is set down. Left to
// itself it takes the aim from the house, or charges him and turns him to face it, in about one run in three.
if (!Q.has('animals')) for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};

// ----- Walking as a player does: W, with the camera turned so that W goes the way wanted -----
const PITCH = 0.3;
const wayAt = (yaw) => {
  g.teleport(level.spawn.x, 0, level.spawn.z + 9); g.setCamera(yaw, PITCH); go(0.3);
  const a = { x: g.body.x, z: g.body.z };
  hold('KeyW', 0.5); go(0.4);
  return Math.atan2(g.body.x - a.x, g.body.z - a.z);
};
const [a0, a1] = [wayAt(0), wayAt(0.5)];
const turnsWith = Math.sign(Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0))) || 1;
const yawFor = (angle) => turnsWith * (angle - a0);
/** Walk to a place by W, re-aimed four times a second. Returns the metres walked and whether he came there. */
const walkTo = (x, z, { near = 0.25, most = 30, each = null, keys = 'KeyW' } = {}) => {
  let [walked, t] = [0, 0];
  while (t < most && Math.hypot(x - g.body.x, z - g.body.z) > near) {
    g.setCamera(yawFor(Math.atan2(x - g.body.x, z - g.body.z)), PITCH);
    const was = { x: g.body.x, z: g.body.z };
    hold(keys, Math.min(0.25, Math.max(0.05, Math.hypot(x - g.body.x, z - g.body.z) / 4)));
    walked += Math.hypot(g.body.x - was.x, g.body.z - was.z);
    t += 0.25;
    each?.();
  }
  go(0.3);
  return { walked: r(walked), came: Math.hypot(x - g.body.x, z - g.body.z) <= near + 0.15 };
};
/** Turn him to face a way, by a short step that way. */
/** Turn him to face a way, by short steps that way, until he does (he turns as he goes; near an animal he is slower to). */
const face = (dx, dz) => {
  for (let i = 0; i < 8; i++) {
    const f = H.state().facing;
    if (f.x * dx + f.z * dz > 0.985) break;
    g.setCamera(yawFor(Math.atan2(dx, dz)), PITCH); hold('KeyW', 0.12); go(0.3);
  }
};
const picture = async (name, eye, look) => { window.view = [...eye, ...look]; await shot(name); window.view = undefined; };

// ----- Its walls, its door, its steps: asked of any place it stands -----
const wallsAndDoor = (p) => {
  const w = {};
  // From the north, at the back wall.
  g.teleport(p.x + 0.6, 0, p.z - HOUSE.halfZ - 1.4); go(0.2);
  walkTo(p.x + 0.6, p.z, { most: 2.5 });
  w.stoppedAtBackWall = g.body.z < p.z - HOUSE.halfZ;
  w.metresFromItsMiddleThere = r(Math.abs(g.body.z - p.z));
  // From the south, through the doorway.
  g.teleport(p.x, 0, p.z + HOUSE.halfZ + 1.4); go(0.2);
  walkTo(p.x, p.z + 0.3, { most: 4 });
  w.cameInByTheDoor = Math.abs(g.body.x - p.x) < HOUSE.halfX && Math.abs(g.body.z - p.z) < HOUSE.halfZ - 0.2;
  // Beside the doorway, at the front wall.
  g.teleport(p.x + 1.4, 0, p.z + HOUSE.halfZ + 1.4); go(0.2);
  walkTo(p.x + 1.4, p.z, { most: 2.5 });
  w.stoppedAtFrontWall = g.body.z > p.z + HOUSE.halfZ;
  // The places of its steps: a log for the broken wall, from outside it.
  const site = house.siteFor(p.x + HOUSE.halfX + 0.7, p.z, 'log');
  w.aLogHasItsPlaceInTheWall = !!site && r(Math.hypot(site.slot.home.x - p.x, site.slot.home.z - p.z));
  w.booksToTake = level.usables.filter((u) => u.kind === 'book' && Math.hypot(u.x - p.x, u.z - p.z) < 3).length;
  w.ladderFromItsMiddle = [r(LADDER.x - p.x), r(LADDER.z - p.z)];
  return w;
};
const here = () => ({ x: HOUSE_AT.x, z: HOUSE_AT.z });
const counts = () => ({ surfaces: level.surfaces.length, blockers: level.blockers.length, usables: level.usables.length });

if (Q.has('houseat')) {
  // Started with the house elsewhere, as a reload starts after a move.
  if (Q.get('houseat').endsWith('away')) {
    // Started with it folded up: it is with him, out of the level, and is set down as any other time.
    gift.train({ reach: 6 }); gift.clear();
    const s = H.state();
    out.startedFoldedUp = { state: s.state, takenFrom: s.from, scale: s.scale, toyFromHim: r(Math.hypot(s.model.x - g.body.x, s.model.z - g.body.z)), ...counts(), left: s.lastFold, patches: s.patches };
    const p = { x: -125, z: -2 };
    g.teleport(p.x + (PLOT.x0 + PLOT.x1) / 2, 0, p.z + PLOT.z1 + 1 + g.body.radius + 0.4); go(0.2); face(0, -1); go(0.4);
    out.startedFoldedUp.ahead = H.ahead();
    tap('KeyX'); go(2);
    out.startedFoldedUp.released = { answer: G.last?.kind, state: H.state().state, ...counts(), rejoined: H.state().lastRelease };
    gift.forget();
  }
  out.standsAt = { ...here(), away: HOUSE_AT.away, model: [r(house.model.position.x), r(house.model.position.z)] };
  out.there = wallsAndDoor(here());
  out.atItsFirstPlace = { aLogHasItsPlace: !!house.siteFor(HOUSE.x + HOUSE.halfX + 0.7, HOUSE.z, 'log'), walkedThroughIt: (() => { g.teleport(HOUSE.x + 0.6, 0, HOUSE.z - HOUSE.halfZ - 1.4); go(0.2); return walkTo(HOUSE.x + 0.6, HOUSE.z + 0.5, { most: 4 }).came; })() };
  out.kept = localStorage.getItem(PLACE_KEY);
  sound('started elsewhere');
  out.notANumber = bad.length ? bad : 'none';
  return out;
}

gift.forget(); gift.clear();
const first = here();
out.start = { standsAt: first, ...counts(), state: H.state().state };

// ----- 0. A stool made in the house, the old way: something made, and a seat, to go with it -----
{
  const builds = house.builds;
  builds.startAiming('stool');
  const fits = builds.aim(first.x + 0.9, first.z + 0.6, 0, -1);
  builds.mark();
  let steps = 0;
  for (const part of PLANS.stool.parts) {
    const site = builds.siteFor(first.x + 0.9, first.z + 0.1, part.material);
    if (!site) break;
    builds.place(site.slot, 1, 'oak');
    steps++;
    go(0.4);
  }
  const seat = builds.seats()[0];
  out.stool = { fitsInTheRoom: fits, steps, seats: builds.seats().length, fromTheHousesMiddle: seat && [r(seat.x - first.x), r(seat.z - first.z)] };
}
const whole = counts();
out.withTheStool = whole;
out.asItStands = wallsAndDoor(first);

// ----- 1. Before he has the REACH -----
const before = { x: first.x, z: first.z + HOUSE.halfZ + 1.3 };
const standBefore = () => { g.teleport(before.x, 0, before.z + 0.4); go(0.2); face(0, -1); go(0.2); };
const ask = (reach, key) => {
  gift.train({ reach }); gift.clear();
  standBefore();
  const a = { reach, offered: H.state().offered, aimed: G.aimed?.id ?? null, past: G.aimed?.past, ring: G.state().ring && { radius: r(G.state().ring.radius), colour: G.state().ring.colour.toString(16) } };
  const h0 = g.combat.health;
  tap(key);
  a.answer = G.last?.id === 'house' ? G.last.kind : null;
  a.staggers = r(G.state().lost);
  let [low, t, gone] = [1, 0, 0];
  const c0 = whole;
  while (t < 6 && (t < 0.2 || H.state().state !== 'standing')) {
    g.step(1 / 60, false); t += 1 / 60;
    low = Math.min(low, H.state().scale);
    gone = Math.max(gone, c0.blockers - level.blockers.length);
    sound(`asked at reach ${reach}`);
  }
  Object.assign(a, { smallestDrawn: r(low, 3), secondsUntilItStoodAgain: r(t), blockersGoneMeanwhile: gone, healthLost: r(h0 - g.combat.health), state: H.state().state, standsAt: here(), levelAsBefore: JSON.stringify(counts()) === JSON.stringify(whole) });
  go(1.2);
  // (Can he still walk: away from the door and back.)
  const w = walkTo(before.x, before.z + 2, { most: 3 });
  a.walksAfter = w.came;
  return a;
};
out.untrained = ask(0, 'KeyZ');
out.reach3 = ask(3, 'KeyZ');
out.reach4 = ask(4, 'KeyZ');
out.reach5 = ask(5, 'KeyZ');
out.biggerAsked = (() => { gift.train({ reach: 6 }); gift.clear(); standBefore(); tap('KeyX'); go(0.5); return { answer: G.last?.kind, state: H.state().state, scale: H.state().scale }; })();
go(1);

// ----- 2. With the REACH: folded up -----
gift.train({ reach: 6 }); gift.clear();
standBefore();
{
  const f = { aimed: G.aimed?.id ?? null, past: G.aimed?.past, ring: G.state().ring && { radius: r(G.state().ring.radius), colour: G.state().ring.colour.toString(16) } };
  const told = G.state().told.length;
  tap('KeyZ');
  f.answer = G.last?.kind;
  f.levelAtOnce = counts();
  let t = 1 / 60;
  const sizes = [];
  while (t < 4 && H.state().state !== 'folded') { g.step(1 / 60, false); t += 1 / 60; sizes.push(H.state().scale); sound('folding'); }
  f.seconds = r(t);
  f.saidSeconds = r(H.state().foldSeconds);
  f.smallestOnTheWay = r(Math.min(...sizes), 4);
  f.toy = { scale: r(H.state().scale, 3), acrossCm: r(2 * (HOUSE.halfX + 0.12) * H.state().scale * 100, 1), fromHimM: r(Math.hypot(H.state().model.x - g.body.x, H.state().model.z - g.body.z)), highM: r(H.state().model.y - g.body.y) };
  f.left = H.state().lastFold;
  f.levelAfter = counts();
  f.gone = { surfaces: whole.surfaces - level.surfaces.length, blockers: whole.blockers - level.blockers.length, usables: whole.usables - level.usables.length };
  f.wordAndSound = G.state().told.slice(told).map((w) => `${w.word}/${w.sound}`);
  f.patches = H.state().patches;
  f.kept = localStorage.getItem(PLACE_KEY);
  f.seatsLeftInTheLevel = house.builds.seats().length;
  f.aLogStillHasAPlaceThere = !!house.siteFor(first.x + HOUSE.halfX + 0.7, first.z, 'log');
  f.trainingKept = localStorage.getItem('spire.gift.v1');
  out.fold = f;
}
// He walks over where it stood: in at the front, out at the back, through where two walls were.
{
  g.teleport(first.x + 1.4, 0, first.z + HOUSE.halfZ + 1.4); go(0.2);
  const w = walkTo(first.x + 1.4, first.z - HOUSE.halfZ - 1.2, { most: 6 });
  out.whereItStood = { walkedThroughBothWalls: w.came, metres: w.walked, zAtTheEnd: r(g.body.z), backWallWasAt: r(first.z - HOUSE.halfZ) };
  // The old fence is the yard's: it stays.
  out.whereItStood.fenceStillStops = level.blockers.some((b) => Math.abs((b.x0 + b.x1) / 2 - (HOUSE.x - 5.6)) < 0.2 && b.y1 > 0.5);
}
if (Q.has('pics')) await picture('house_gone', [first.x + 7.5, 4.6, first.z + 8.5], [first.x - 0.3, 0.2, first.z + 0.3]);

// ----- 3. Carried 25 m to a clearing -----
const place = [[-125, -2], [-124, -2], [-126, -1.5]].map(([x, z]) => ({ x, z })).find((p) => H.fits(p.x, p.z).ok) ?? H.find(25);
if (!place) throw new Error('no place 25 m off where the house fits');
const stand = { x: place.x + (PLOT.x0 + PLOT.x1) / 2, z: place.z + PLOT.z1 + 1 + g.body.radius };
{
  const c = { place, metresFromWhereItStood: r(Math.hypot(place.x - first.x, place.z - first.z)) };
  g.teleport(before.x, 0, before.z + 1); go(0.3);
  let [farthest, lowest, highest] = [0, 9, 0];
  const each = () => { const m = H.state().model; farthest = Math.max(farthest, Math.hypot(m.x - g.body.x, m.z - g.body.z)); lowest = Math.min(lowest, m.y - g.body.y); highest = Math.max(highest, m.y - g.body.y); sound('carried'); };
  let walked = 0;
  for (const [x, z] of [[level.spawn.x, level.spawn.z + 0.6], [stand.x - 4, stand.z + 0.4], [stand.x, stand.z + 0.5]]) {
    const w = walkTo(x, z, { most: 40, each, near: 0.3 });
    walked += w.walked;
    c.came = w.came;
  }
  Object.assign(c, { walked: r(walked), toyFarthestFromHim: r(farthest), toyHigh: [r(lowest), r(highest)], carriedInHisArms: !!g.carried, state: H.state().state });
  // Facing a way it does not fit (east, along the track, into the trees?) and the way it does (north).
  const seen = (dx, dz) => { face(dx, dz); go(0.4); const s = H.state(); const a = H.ahead(); return { aimed: G.aimed?.id ?? null, fits: a.ok, why: a.why, outline: s.outline && { colour: s.outline.colour.toString(16), at: [r(s.outline.x), r(s.outline.z)] } }; };
  c.facingSouth = seen(0, 1);
  walkTo(stand.x, stand.z + 0.3, { most: 3, near: 0.12 });
  c.facingNorth = seen(0, -1);
  c.faces = [r(H.state().facing.x), r(H.state().facing.z)];
  c.standsAt = [r(g.body.x), r(g.body.z)];
  out.carried = c;
}

if (Q.has('pics')) await picture('house_toy', [g.body.x + 0.25, 1.55, g.body.z + 1.5], [g.body.x + 0.2, 1.25, g.body.z]);

// ----- 4. Released -----
{
  const rel = {};
  const a = H.ahead();
  const told = G.state().told.length;
  tap('KeyX');
  rel.answer = G.last?.kind;
  rel.levelAtOnce = counts();
  let t = 1 / 60;
  const sizes = [];
  while (t < 4 && H.state().state !== 'standing') { g.step(1 / 60, false); t += 1 / 60; sizes.push(H.state().scale); sound('growing'); }
  go(0.3);
  rel.seconds = r(t);
  rel.biggestOnTheWay = r(Math.max(...sizes), 3);
  rel.scale = H.state().scale;
  rel.standsAt = here();
  rel.asAimed = [r(a.x), r(a.z)];
  rel.metresFromWhereItStood = r(Math.hypot(HOUSE_AT.x - first.x, HOUSE_AT.z - first.z));
  rel.rejoined = H.state().lastRelease;
  rel.levelAfter = counts();
  rel.levelAsBefore = JSON.stringify(counts()) === JSON.stringify(whole);
  rel.wordAndSound = G.state().told.slice(told).map((w) => `${w.word}/${w.sound}`);
  rel.model = [r(house.model.position.x, 4), r(house.model.position.y, 4), r(house.model.position.z, 4), house.model.scale.x, house.model.rotation.y];
  rel.patches = H.state().patches;
  rel.heIsOutsideIt = Math.abs(g.body.z - HOUSE_AT.z) > HOUSE.halfZ;
  rel.doorFacesHim = g.body.z > HOUSE_AT.z;
  out.release = rel;
  sound('released');
}
const now = here();
out.whereItIsNow = wallsAndDoor(now);
// In by the door, and onto the stool.
{
  const seat = house.builds.seats()[0];
  const s = { seats: house.builds.seats().length, seatFromTheHousesMiddle: seat && [r(seat.x - now.x), r(seat.z - now.z)] };
  g.teleport(now.x, 0, now.z + HOUSE.halfZ + 1.4); go(0.2);
  walkTo(now.x, now.z + 0.5, { most: 4 });
  s.cameIn = Math.abs(g.body.z - now.z) < HOUSE.halfZ;
  if (seat) {
    walkTo(seat.x - 0.1, seat.z + 0.95, { most: 3, near: 0.15 });
    face(0, -1);
    const hips = bones.find((o) => /Hips$/.test(o.name));
    const p = new THREE.Vector3();
    hips.getWorldPosition(p); s.hipsHighStanding = r(p.y - g.body.y);
    tap('KeyG'); go(7);
    hips.getWorldPosition(p); s.hipsHighSeated = r(p.y - g.body.y); s.hipsFromTheSeatsMiddle = r(Math.hypot(p.x - seat.x, p.z - seat.z));
    sound('seated');
    tap('KeyG'); go(5);
    hips.getWorldPosition(p); s.hipsHighUpAgain = r(p.y - g.body.y);
  }
  out.inside = s;
}
out.whereItFirstStood = { aLogHasAPlaceThere: !!house.siteFor(first.x + HOUSE.halfX + 0.7, first.z, 'log'), ...(() => { g.teleport(first.x + 1.4, 0, first.z + HOUSE.halfZ + 1.4); go(0.2); const w = walkTo(first.x + 1.4, first.z - HOUSE.halfZ - 1.2, { most: 6 }); return { stillWalkedThrough: w.came }; })() };
if (Q.has('pics')) await picture('house_moved', [now.x + 7.5, 4.6, now.z + 8.5], [now.x - 0.3, 0.8, now.z + 0.3]);

// ----- 5. Kept: what a reload would read -----
{
  const k = { stored: localStorage.getItem(PLACE_KEY), read: readHousePlace(localStorage) };
  k.readIsWhereItStands = !!k.read && k.read.x === HOUSE_AT.x && k.read.z === HOUSE_AT.z && k.read.away === false;
  k.rubbish = [ '{"x":"a","z":1}', '{"x":null,"z":null}', 'not json', '{"x":900,"z":0}' ].map((text) => readHousePlace({ getItem: () => text }));
  const builds = JSON.parse(localStorage.getItem('spire.builds.v1') ?? 'null');
  k.stoolKeptAt = builds?.sites?.map((s) => [r(s.x - HOUSE_AT.x), r(s.z - HOUSE_AT.z)]);
  out.kept = k;
}

// ----- 6. Folded and set down a second time, back where it first stood -----
{
  const b = {};
  g.teleport(now.x, 0, now.z + HOUSE.halfZ + 1.7); go(0.2); face(0, -1); go(0.2);
  // (A boar lives by the track, and the aim takes the nearest thing ahead: wait for it to move off.)
  b.waitedForAnAnimal = 0;
  while (G.aimed?.id !== 'house' && b.waitedForAnAnimal < 30) { b.aimedFirst ??= G.aimed?.id ?? null; go(1.5); b.waitedForAnAnimal += 1.5; g.teleport(now.x, 0, now.z + HOUSE.halfZ + 1.7); go(0.2); face(0, -1); go(0.2); }
  b.aimed = G.aimed?.id ?? null; b.offered = H.state().offered; b.busy = house.busy; b.heIsAt = [r(g.body.x - now.x), r(g.body.y), r(g.body.z - now.z)]; b.lost = G.state().lost;
  tap('KeyZ'); b.answer = G.last?.kind; go(HOUSE_SECONDS_AND_MORE());
  b.folded = H.state().state;
  g.teleport(first.x + (PLOT.x0 + PLOT.x1) / 2, 0, first.z + PLOT.z1 + 1 + g.body.radius + 0.4); go(0.2); face(0, -1); go(0.4);
  b.fitsAtHome = H.ahead();
  tap('KeyX'); go(HOUSE_SECONDS_AND_MORE());
  b.state = H.state().state;
  b.metresFromItsFirstPlace = r(Math.hypot(HOUSE_AT.x - first.x, HOUSE_AT.z - first.z), 3);
  b.levelAsBefore = JSON.stringify(counts()) === JSON.stringify(whole);
  b.patches = H.state().patches;
  b.there = wallsAndDoor(here());
  out.homeAgain = b;
  sound('home again');
}
function HOUSE_SECONDS_AND_MORE() { return 2; }

KEYS.forEach((key, i) => (kept[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, kept[i])));
out.notANumber = bad.length ? bad : 'none';
return out;
