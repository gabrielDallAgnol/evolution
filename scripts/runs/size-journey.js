// npm run play -- "?fair&blind" run=scripts/runs/size-journey.js size=160x100
// The whole journey of the gift, from an untrained hero to the house released in a new place (docs/size-gift.md, "The
// journey, shown"; src/game/gift/journey.ts, roomGift.ts). For each of the seven steps it prints how his REACH was
// raised (by honest uses through the keys where that takes under a minute of game time, and by the script otherwise:
// it says which), the uses and the game time it took, the card drawn for it and when, and one honest use of the new
// class: a pebble grown, a log grown, a stool built small and grown, a slime grown and snapping back, a boulder made
// big, two stools folded up as a room and set down, the house folded, carried and released with the room set down in it.
// Then: each card shown once and never again, what the browser keeps, the page opened by its key and closed by Esc, and
// `notANumber`, which must be `none`. `faults` must be `none` too.
// It always saves scratch/shots/journey_card_sheet.jpg (the seven cards) and journey_page.jpg (the page at three moments).
// `&pics` (use size=480x300) also takes pictures of the game at each step, as four sheets: scratch/shots/journey_a_pebble_sheet.jpg,
// journey_b_slime_sheet.jpg, journey_c_stool_sheet.jpg, journey_d_house_sheet.jpg.
// The animals are held still. What was kept in this browser is put back at the end.
const Q = new URLSearchParams(location.search);
const { HOUSE, HOUSE_AT } = await import('/src/game/world/level.ts');
const { PLOT, PLACE_KEY } = await import('/src/game/home/house.ts');
const G = g.features.sizeGift, H = g.features.houseGift, R = g.features.roomGift, J = g.features.journey, B = g.features.smallBuild, L = g.features.landGift;
const gift = g.features.gift?.gift;
if (!G || !H || !R || !J || !B || !gift) throw new Error('the gift, the room, the house gift or the journey is not in this game');
const level = g.level, house = g.house;
const r = (n, p = 2) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : n);
const send = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const KEYS = ['spire.gift.v1', 'spire.journey.v1', PLACE_KEY, 'spire.builds.v1', 'spire.house.v2', 'spire.smallbuilds.v1', 'spire.reader.v1'];
const kept = KEYS.map((k) => localStorage.getItem(k));
const out = {}, bad = [], faults = [];
const must = (ok, what) => { if (!ok) faults.push(what); return ok; };
const bones = [];
g.heroModel.traverse((o) => { if (o.isBone) bones.push(o); });
const sound = (where) => {
  if (bones.some((b) => !Number.isFinite(b.quaternion.x + b.position.x + b.scale.x))) bad.push(`${where}: a bone of his`);
  if (!Number.isFinite(g.body.x + g.body.y + g.body.z + HOUSE_AT.x + HOUSE_AT.z)) bad.push(`${where}: where he or the house stands`);
  for (const t of G.things) if (!Number.isFinite(t.scale + t.x + t.z + t.mass)) bad.push(`${where}: ${t.id}`);
  for (const p of R.state().pieces) if (!Number.isFinite(p.x + p.y + p.z + p.scale)) bad.push(`${where}: a piece of the room`);
  for (const b of level.blockers) if (!Number.isFinite(b.x0 + b.x1 + b.z0 + b.z1 + b.y0 + b.y1)) bad.push(`${where}: a blocker`);
  for (const t of B.things) if (!Number.isFinite(t.x + t.z + t.foot + t.drawn)) bad.push(`${where}: ${t.id}`);
};

// ----- Game time, counted: every second that goes by in this run goes through these -----
let T = 0;
const cards = [];
let cardWas = null;
/** One frame; a card that comes up is noted with the moment. */
let driven = null;
const frame = () => {
  g.step(1 / 60, false); T += 1 / 60;
  // (The animals are held still; the one being sized is moved on by its own update alone, with no mind, so that it is drawn at its size.)
  driven?.update(1 / 60, level);
  const c = J.state().card;
  if (c !== null && c !== cardWas) cards.push({ step: c, at: r(T, 1), heldStill: null });
  cardWas = c;
};
const pass = (seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) frame(); };
const keys = (codes, seconds) => { for (const c of codes.split('+')) send(c, true); pass(seconds); for (const c of codes.split('+')) send(c, false); };
const tap = (code) => { send(code, true); frame(); send(code, false); };

while (!house.loaded) go(0.2);
go(0.5);
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};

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
const walkTo = (x, z, { near = 0.25, most = 40 } = {}) => {
  let [walked, t] = [0, 0];
  while (t < most && Math.hypot(x - g.body.x, z - g.body.z) > near) {
    g.setCamera(yawFor(Math.atan2(x - g.body.x, z - g.body.z)), PITCH);
    const was = { x: g.body.x, z: g.body.z };
    keys('KeyW', Math.min(0.25, Math.max(0.05, Math.hypot(x - g.body.x, z - g.body.z) / 4)));
    walked += Math.hypot(g.body.x - was.x, g.body.z - was.z);
    t += 0.25;
  }
  pass(0.3);
  return r(walked);
};
const face = (dx, dz) => {
  const far = Math.hypot(dx, dz) || 1;
  for (let i = 0; i < 8; i++) {
    const f = H.state().facing;
    if ((f.x * dx + f.z * dz) / far > 0.985) break;
    g.setCamera(yawFor(Math.atan2(dx, dz)), PITCH); keys('KeyW', 0.1); pass(0.25);
  }
};
/** He is stood by a thing (by the script) so that it is what he aims at: tried from four sides. Returns whether it is. */
const standBy = (id, gap = 1.0) => {
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
    const t = G.things.find((o) => o.id === id);
    if (!t) return false;
    const far = t.radius + g.body.radius + gap + 0.3;
    g.teleport(t.x + dx * far, 0, t.z + dz * far); pass(0.1);
    face(t.x - g.body.x, t.z - g.body.z);
    if (G.aimed?.id === id) return true;
  }
  return false;
};
const picture = async (name, eye, look) => { if (!Q.has('pics')) return; window.view = [...eye, ...look]; await shot(name); window.view = undefined; };
/** From beside him, looking at a place: the view of every picture here. */
const look = async (name, at, far = 2.6, high = 1.3, round = 0.6) => {
  const f = H.state().facing;
  const [sx, sz] = [f.x * Math.cos(round) - f.z * Math.sin(round), f.x * Math.sin(round) + f.z * Math.cos(round)];
  await picture(name, [at.x - sx * far, high, at.z - sz * far], [at.x, at.y ?? 0.5, at.z]);
};
const thingOf = (id) => G.things.find((o) => o.id === id);
const training = () => ({ reach: r(gift.training.reach, 3), hold: r(gift.training.hold, 3), count: r(gift.training.count, 3) });
/** Raised by the script: the honest uses it stands for, by the rules (sizing.ts `reachNeeds`). */
const NEEDS = [6, 150, 240, 384, 614, 983];
const byScript = (to) => { gift.train({ reach: to }); pass(0.1); };
/** Waits for the card of a step, and says when it came and how long the picture stood still under it. */
const awaitCard = (step) => {
  let t = 0;
  while (t < 4 && !cards.some((c) => c.step === step)) { frame(); t += 1 / 60; }
  const card = cards.find((c) => c.step === step);
  if (!must(!!card, `no card for step ${step}`)) return null;
  // (Held still: his body and a pebble's pop do not move while the hit-stop lasts.)
  let still = 0;
  const b0 = { x: g.body.x, z: g.body.z };
  send('KeyW', true);
  while (J.state().card === step) { frame(); if (Math.hypot(g.body.x - b0.x, g.body.z - b0.z) < 1e-4) still += 1 / 60; }
  send('KeyW', false);
  card.heldStill = r(still);
  pass(0.3);
  return card;
};

// ===== The start: untrained, no card ever shown =====
gift.forget(); gift.clear(); J.forget(); B.forget();
pass(0.5);
out.start = { training: training(), journey: J.state().done, next: J.state().next, offered: G.things.length };
must(J.state().done.length === 0 && J.state().card === null, 'a card or a step before anything was done');
const steps = [];
const stepDone = (name, how, uses, t0, more) => {
  const s = { step: steps.length, name, raised: how, uses, gameSeconds: r(T - t0, 1), reach: training().reach, ...more };
  steps.push(s);
  sound(name);
  return s;
};

// ===== 1. A pebble: the first use of the gift at all =====
{
  const t0 = T;
  must(standBy('pebble 1'), 'pebble 1 not aimed at');
  const p = thingOf('pebble 1');
  await look('journey_a_pebble_1_before', { x: p.x, y: 0.1, z: p.z }, 1.5, 0.7);
  tap('KeyX');
  const answer = G.last?.kind;
  pass(0.4);
  await look('journey_a_pebble_2_big', { x: p.x, y: 0.1, z: p.z }, 1.5, 0.7);
  const card = awaitCard(0);
  stepDone('a pebble', 'honest: the first press of X at a pebble', 1, t0, { answer, scale: r(thingOf('pebble 1').scale), card });
}

// ===== 2. Things for the hand: six honest uses at his edge, on the five pebbles in turn =====
{
  const t0 = T;
  let uses = 1; // (the first pebble, above)
  let presses = 0;
  for (let i = 0; i < 12 && gift.training.reach + 1e-9 < 1; i++) {
    const id = `pebble ${(i + 1) % 5 + 1}`;
    if (!standBy(id)) continue;
    if (!gift.teaches(id)) { pass(1); i--; if (T - t0 > 55) break; continue; }
    tap(thingOf(id).scale > 1.5 ? 'KeyZ' : 'KeyX'); presses++;
    if (G.last?.kind === 'done') uses++;
    pass(0.5);
  }
  must(gift.training.reach + 1e-9 >= 1, `six honest uses did not reach the hand: ${JSON.stringify(training())}`);
  const card = awaitCard(1);
  // One honest use of the new class: the log of the level, if one lies about; else a turnip.
  gift.release(); pass(0.6);
  const id = G.things.find((o) => o.klass === 'hand' && /turnip/.test(o.id))?.id;
  const ok = id && standBy(id);
  tap('KeyX'); pass(0.5);
  stepDone('things for the hand', `honest: ${presses} presses on five pebbles in turn, each when it would teach again`, uses, t0, { card, thenSized: ok && { id, answer: G.last?.kind, scale: r(thingOf(id).scale) } });
}

// ===== 3. Furniture: by the script (150 honest uses: some 42 minutes of nothing else). Then a stool, built small and grown. =====
const site = { x: level.spawn.x + 1, z: level.spawn.z + 12 };
const buildStool = (x, z) => {
  const had = B.things.map((t) => t.id);
  B.layPlan('stool', x, z);
  g.teleport(x, 0, z + 1.0); pass(0.1); face(0, -1);
  tap('KeyC');
  let t = 0;
  while (t < 8 && (B.state().building || !B.things.some((o) => !had.includes(o.id)))) { frame(); t += 1 / 60; }
  pass(0.3);
  return { id: B.things.find((o) => !had.includes(o.id))?.id, seconds: r(t) };
};
const grow = (id) => {
  if (!standBy(id, 0.7)) return 'not aimed at';
  tap('KeyX'); pass(0.6);
  return G.last?.kind;
};
let stoolA = null;
{
  gift.release(); pass(0.6);
  const t0 = T;
  byScript(2);
  const card = awaitCard(2);
  const built = buildStool(site.x, site.z);
  stoolA = built.id;
  const toy = B.things.find((o) => o.id === stoolA);
  await look('journey_c_stool_1_small', { x: toy.x, y: 0.15, z: toy.z }, 1.3, 0.6);
  const answer = grow(stoolA);
  const now = B.things.find((o) => o.id === stoolA);
  await look('journey_c_stool_2_grown', { x: now.x, y: 0.3, z: now.z }, 2.2, 1.1);
  must(now?.set && Math.abs(now.drawn - 1) < 1e-6, 'the stool did not grow into the thing itself');
  stepDone('furniture', `by the script (${NEEDS[1]} honest uses by the rules)`, 0, t0, { card, built: { ...built, toyTall: r(toy.height), grown: answer, set: now?.set, tall: r(now?.height), seat: B.things.find((o) => o.id === stoolA)?.boxed } });
}

// ===== 4. Living things: by the script. Then a slime grown, held, and snapping back. =====
{
  const t0 = T;
  byScript(3);
  const card = awaitCard(3);
  // (The slime with the most room round it: a pebble nearer would take the aim.)
  const slimes = G.things.filter((o) => /^slime/.test(o.id));
  const others = G.things.filter((o) => !/^slime/.test(o.id) && o.klass !== 'land' && o.klass !== 'house' && o.klass !== 'room');
  slimes.sort((a, b) => Math.min(...others.map((o) => Math.hypot(o.x - b.x, o.z - b.z))) - Math.min(...others.map((o) => Math.hypot(o.x - a.x, o.z - a.z))));
  const id = slimes[0]?.id;
  const ok = id && standBy(id, 0.8);
  const s0 = thingOf(id);
  await look('journey_b_slime_1_before', { x: s0.x, y: 0.3, z: s0.z }, 2.4, 1.0);
  const told = G.state().told.length;
  driven = g.slimes.list.slice().sort((a, b) => Math.hypot(a.body.x - s0.x, a.body.z - s0.z) - Math.hypot(b.body.x - s0.x, b.body.z - s0.z))[0];
  const stays = { x: driven.body.x, z: driven.body.z };
  tap('KeyX');
  const answer = G.last?.kind, holds = G.last?.holds;
  pass(0.5);
  const big = { scale: r(thingOf(id).scale), radius: r(thingOf(id).radius), kg: r(thingOf(id).mass, 0) };
  await look('journey_b_slime_2_big', { x: s0.x, y: 0.5, z: s0.z }, 2.4, 1.0);
  let t = 0.5;
  while (t < 40 && thingOf(id).scale !== 1) { frame(); t += 1 / 60; }
  await look('journey_b_slime_3_back', { x: s0.x, y: 0.3, z: s0.z }, 2.4, 1.0);
  const hopped = r(Math.hypot(driven.body.x - stays.x, driven.body.z - stays.z));
  driven = null;
  stepDone('living things', `by the script (${NEEDS[2]} honest uses by the rules)`, 0, t0, { card, slime: { aimed: ok, hoppedMeanwhile: hopped, answer, saidToHold: r(holds), big, normalAgainAfter: r(t), told: G.state().told.slice(told).map((w) => w.word) } });
  must(answer === 'done' && big.scale > 2.1 && thingOf(id).scale === 1, 'the slime did not grow and snap back');
}

// ===== 5. The land: by the script. Then a boulder made big. =====
{
  const t0 = T;
  byScript(4);
  const card = awaitCard(4);
  const boulders = G.things.filter((o) => /boulder/.test(o.id)).sort((a, b) => Math.hypot(a.x - g.body.x, a.z - g.body.z) - Math.hypot(b.x - g.body.x, b.z - g.body.z));
  let did = null;
  for (const b of boulders.slice(0, 6)) {
    if (!standBy(b.id, 0.8)) continue;
    tap('KeyX'); pass(0.5);
    did = { id: b.id, answer: G.last?.kind, holds: r(G.last?.holds), across: [r(b.radius * 2), r(thingOf(b.id).radius * 2)] };
    break;
  }
  must(did?.answer === 'done', `no boulder made big: ${JSON.stringify(did)}`);
  stepDone('the land', `by the script (${NEEDS[3]} honest uses by the rules)`, 0, t0, { card, boulder: did });
  gift.release(); pass(0.6);
}

// ===== 6. A room: by the script. A second stool; the two folded up together, carried, and set down. =====
let stoolB = null;
const between = () => {
  const [a, b] = [stoolA, stoolB].map((id) => B.things.find((o) => o.id === id));
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, apart: Math.hypot(a.x - b.x, a.z - b.z) };
};
const foldRoom = () => {
  const m = between();
  g.teleport(m.x, 0, m.z + 1.2); pass(0.1); face(0, -1);
  walkTo(m.x, m.z + 0.25, { near: 0.12, most: 3 });
  const f = { aimed: G.aimed?.id ?? null, past: G.aimed?.past, marks: R.state().marks, near: R.state().near.length };
  tap('KeyZ');
  f.answer = G.last?.id === 'room' ? G.last.kind : `${G.last?.id}: ${G.last?.kind}`;
  let t = 1 / 60;
  while (t < 3 && R.state().state !== 'folded' && R.state().state !== 'standing') { frame(); t += 1 / 60; sound('folding the room'); }
  f.seconds = r(t);
  f.state = R.state().state;
  return f;
};
{
  const t0 = T;
  const a = B.things.find((o) => o.id === stoolA);
  const built = buildStool(a.x + 1.7, a.z);
  stoolB = built.id;
  const grown = grow(stoolB);
  // Short of the reach, the room is as every overreach: at REACH 4 it shrinks a moment and snaps back.
  const short = foldRoom();
  pass(2.5);
  const shortAfter = { state: R.state().state, stools: B.things.filter((o) => o.set && !o.away && Math.abs(o.drawn - 1) < 1e-6).length };
  byScript(5);
  const card = awaitCard(5);
  const counts0 = { blockers: level.blockers.length, seats: house.builds.seats().length, made: house.builds.made('stool') };
  const was = between();
  const fold = foldRoom();
  const p = R.state().pieces;
  fold.pieces = p.map((o) => ({ scale: r(o.scale, 3), fromHim: r(Math.hypot(o.x - g.body.x, o.z - g.body.z)), up: r(o.y) }));
  fold.left = { blockers: counts0.blockers - level.blockers.length, seats: counts0.seats - house.builds.seats().length };
  await look('journey_c_stool_3_room_folded', { x: p[0].x, y: p[0].y - 0.1, z: p[0].z }, 0.9, 1.45, 2.4);
  // Carried to the nearest place 5 m or more off where both fit, and set down there, facing east.
  let to = null;
  for (let far = 5; far <= 12 && !to; far += 0.5) for (let i = 0; i < 16 && !to; i++) { const [x, z] = [was.x + Math.sin(i * Math.PI / 8) * far, was.z + Math.cos(i * Math.PI / 8) * far]; if (R.fits(x, z) && R.fits(x + 0.3, z) && R.fits(x - 0.3, z) && R.fits(x, z + 0.3) && R.fits(x, z - 0.3)) to = { x, z }; }
  const reachOut = R.state().spread + 0.9 + g.body.radius;
  const walked = walkTo(to.x - reachOut - 0.15, to.z, { near: 0.12 });
  face(1, 0);
  const ahead = R.state().ahead;
  const marks = R.state().marks;
  tap('KeyX');
  const answer = G.last?.id === 'room' ? G.last.kind : `${G.last?.id}: ${G.last?.kind}`;
  let t = 1 / 60;
  while (t < 3 && R.state().state !== 'standing') { frame(); t += 1 / 60; sound('setting the room down'); }
  pass(0.3);
  const now = between();
  await look('journey_c_stool_4_room_set_down', { x: now.x, y: 0.3, z: now.z }, 2.6, 1.3);
  const release = { answer, ahead: ahead && { x: r(ahead.x), z: r(ahead.z), ok: ahead.ok }, spots: marks.spots, seconds: r(t), movedBy: r(Math.hypot(now.x - was.x, now.z - was.z)), apartBefore: r(was.apart, 3), apartNow: r(now.apart, 3), back: { blockers: level.blockers.length - counts0.blockers, seats: house.builds.seats().length - counts0.seats, made: house.builds.made('stool') - counts0.made } };
  must(fold.answer === 'done' && fold.state === 'folded' && fold.left.blockers === 2, `the room did not fold: ${JSON.stringify(fold)}`);
  must(answer === 'done' && Math.abs(now.apart - was.apart) < 1e-6 && release.back.blockers === 0 && release.back.seats === 0, `the room was not set down as it stood: ${JSON.stringify(release)}`);
  must(short.answer === 'overreach' && shortAfter.state === 'standing' && shortAfter.stools === 2, `short of the reach the room did not snap back: ${JSON.stringify([short, shortAfter])}`);
  stepDone('a room', `by the script (${NEEDS[4]} honest uses by the rules)`, 0, t0, { card, secondStool: { ...built, grown }, atReach4: { ...short, after: shortAfter }, fold, carried: walked, release });
}

// ===== 7. The house: by the script. The room folded, the house folded, both carried to a new place and released. =====
{
  const t0 = T;
  byScript(6);
  const card = awaitCard(6);
  const room = foldRoom();
  const first = { x: HOUSE_AT.x, z: HOUSE_AT.z };
  g.teleport(first.x, 0, first.z + HOUSE.halfZ + 1.7); pass(0.2); face(0, -1); pass(0.2);
  await look('journey_d_house_1_standing', { x: first.x, y: 1.2, z: first.z }, 9, 3.2, 0.5);
  const fold = { aimed: G.aimed?.id ?? null };
  tap('KeyZ');
  fold.answer = G.last?.kind;
  let t = 1 / 60;
  while (t < 4 && H.state().state !== 'folded') {
    frame(); t += 1 / 60; sound('folding the house');
    if (Math.abs(t - 0.6) < 0.009) await look('journey_d_house_2_folding', { x: first.x, y: 1.2, z: first.z }, 9, 3.2, 0.5);
  }
  fold.seconds = r(t);
  fold.state = H.state().state;
  fold.toyAcross = r(H.state().scale * 2 * (HOUSE.halfX + 0.14), 3);
  await look('journey_d_house_3_in_his_pocket', { x: H.state().model.x, y: 1.3, z: H.state().model.z }, 1.2, 1.55, 3.6);
  // To the nearest place it fits at least 20 m off.
  const place = [[-125, -2], [-124, -2], [-126, -1.5]].map(([x, z]) => ({ x, z })).find((q) => H.fits(q.x, q.z).ok) ?? H.find(20);
  const stand = { x: place.x + (PLOT.x0 + PLOT.x1) / 2, z: place.z + PLOT.z1 + 1 + g.body.radius };
  let walked = walkTo(stand.x - 3, stand.z + 0.6, { near: 0.4, most: 60 });
  walked += walkTo(stand.x, stand.z + 0.3, { near: 0.12, most: 8 });
  face(0, -1); pass(0.3);
  // (A step to one side or back if it does not quite fit where he came to stand.)
  for (const [dx, dz] of [[0.4, 0.3], [-0.4, 0.3], [0, 0.8], [0.8, 0.3], [-0.8, 0.3]]) { if (H.ahead().ok) break; walkTo(stand.x + dx, stand.z + dz + 0.3, { near: 0.12, most: 4 }); face(0, -1); pass(0.3); }
  const ahead = H.ahead();
  // (The house is the further of the two ahead of him: it is what he aims at first.)
  const aimedFirst = G.aimed?.id ?? null;
  tap('KeyX');
  const answer = G.last?.id === 'house' ? G.last.kind : `${G.last?.id}: ${G.last?.kind}`;
  t = 1 / 60;
  while (t < 4 && H.state().state !== 'standing') {
    frame(); t += 1 / 60; sound('releasing the house');
    if (Math.abs(t - 0.7) < 0.009) await look('journey_d_house_4_released', { x: HOUSE_AT.x, y: 1.2, z: HOUSE_AT.z }, 9, 3.2, 0.5);
  }
  pass(0.5);
  await look('journey_d_house_5_in_a_new_place', { x: HOUSE_AT.x, y: 1.2, z: HOUSE_AT.z }, 9, 3.2, 0.5);
  const release = { aimedFirst, ahead: { x: r(ahead.x), z: r(ahead.z), ok: ahead.ok, why: ahead.why }, answer, seconds: r(t), state: H.state().state, at: { x: r(HOUSE_AT.x), z: r(HOUSE_AT.z) }, fromWhereItStood: r(Math.hypot(HOUSE_AT.x - first.x, HOUSE_AT.z - first.z)) };
  // In by the door, and the room set down inside.
  walkTo(HOUSE_AT.x, HOUSE_AT.z + HOUSE.halfZ + 0.6, { near: 0.25, most: 8 });
  walkTo(HOUSE_AT.x, HOUSE_AT.z + 0.7, { near: 0.2, most: 6 });
  walkTo(HOUSE_AT.x - 1.7, HOUSE_AT.z + 0.7, { near: 0.2, most: 6 });
  const inside = Math.abs(g.body.x - HOUSE_AT.x) < HOUSE.halfX && Math.abs(g.body.z - HOUSE_AT.z) < HOUSE.halfZ;
  let set = null;
  // (He turns until the two stools fit before him: the room is narrow.)
  for (const [dx, dz] of [[1, 0], [1, -0.4], [1, 0.4], [0.6, -1], [0, -1]]) {
    face(dx, dz);
    if (R.state().ahead?.ok) { tap('KeyX'); set = { facing: [dx, dz], answer: G.last?.id === 'room' ? G.last.kind : `${G.last?.id}: ${G.last?.kind}` }; break; }
  }
  t = 0;
  while (t < 3 && R.state().state !== 'standing') { frame(); t += 1 / 60; sound('setting the room down indoors'); }
  pass(0.4);
  const stools = [stoolA, stoolB].map((id) => B.things.find((o) => o.id === id));
  const indoors = stools.filter((o) => o && !o.away && Math.abs(o.x - HOUSE_AT.x) < HOUSE.halfX && Math.abs(o.z - HOUSE_AT.z) < HOUSE.halfZ).length;
  await picture('journey_d_house_6_the_room_indoors', [HOUSE_AT.x + 0.2, 4.6, HOUSE_AT.z + 3.4], [HOUSE_AT.x, 0.3, HOUSE_AT.z]);
  must(fold.answer === 'done' && fold.state === 'folded', `the house did not fold: ${JSON.stringify(fold)}`);
  must(release.answer === 'done' && release.state === 'standing' && release.fromWhereItStood > 19, `the house was not released in a new place: ${JSON.stringify(release)}`);
  must(inside && set?.answer === 'done' && indoors === 2, `the room was not set down in the house: ${JSON.stringify({ inside, set, indoors, room: R.state() })}`);
  stepDone('the house', `by the script (${NEEDS[5]} honest uses by the rules)`, 0, t0, { card, roomFoldedFirst: { answer: room.answer, state: room.state }, fold, carried: walked, release, cameInByTheDoor: inside, roomSetDownIndoors: set, stoolsIndoors: indoors, seats: house.builds.seats().length });
}
out.steps = steps;
out.wholeJourney = { gameSeconds: r(T, 1), honestUses: steps.reduce((n, s) => n + s.uses, 0), usesStoodForByTheScript: NEEDS.slice(1).reduce((n, u) => n + u, 0) };

// ===== Each card once, and never again =====
{
  const shown = J.state().cards;
  out.cards = { shownTimes: shown, at: cards.map((c) => `${c.step} at ${c.at} s, held still ${c.heldStill} s`), told: J.state().told, done: J.state().done, next: J.state().next };
  must(shown.every((n) => n === 1), `a card was not shown exactly once: ${shown}`);
  // Trained down and up again, and read again from the store as a reload reads it: no card.
  gift.train({ reach: 0 }); pass(0.5); gift.train({ reach: 6 }); pass(2);
  const again = J.state().cards.reduce((n, c) => n + c, 0) - 7;
  const reread = J.reread();
  out.cards.afterTrainingAgain = { more: again, keptInTheBrowser: localStorage.getItem('spire.journey.v1'), readAgain: reread };
  // The reader heard each step (features.ts `happenings`): its experience for a first, once each.
  out.cards.readerHeard = Object.keys(g.features.reader?.state.done ?? {}).filter((k) => k.startsWith('first:The gift reaches')).length;
  must(out.cards.readerHeard === 7, 'the reader did not hear the seven steps');
  must(again === 0 && reread.length === 7, 'a card came again, or the browser did not keep the seven');
  // Rubbish in the store is read as nothing shown.
  const good = localStorage.getItem('spire.journey.v1');
  out.cards.rubbish = ['{', 'null', '7', '{"done":"all"}', '{"done":[9,-1,"a",2.5,3]}'].map((text) => { localStorage.setItem('spire.journey.v1', text); return J.reread().join() || 'none'; });
  localStorage.setItem('spire.journey.v1', good); J.reread();
}

// ===== The page: one key opens it, it holds the controls, Esc closes it =====
{
  g.teleport(level.spawn.x + 3, 0, level.spawn.z + 9); pass(0.3);
  const p = {};
  tap('KeyV'); pass(0.1);
  const tiles = [...document.querySelectorAll('#journey-page canvas')];
  p.openedByV = J.state().open;
  p.tiles = tiles.map((t) => t.dataset.kind).join(' ');
  const b0 = { x: g.body.x, z: g.body.z };
  keys('KeyW', 0.6);
  p.movedWhileOpen = r(Math.hypot(g.body.x - b0.x, g.body.z - b0.z), 3);
  tap('KeyX'); p.giftAskedWhileOpen = G.aimed !== null;
  tap('Escape'); pass(0.1);
  p.closedByEsc = !J.state().open;
  p.pausedByThatEsc = g.screen === 'paused';
  keys('KeyW', 0.6);
  p.movesAfter = r(Math.hypot(g.body.x - b0.x, g.body.z - b0.z), 2);
  tap('KeyV'); pass(0.1); const again = J.state().open; tap('KeyV'); pass(0.1);
  p.vOpensAndVCloses = again && !J.state().open;
  // A touch on the page closes it; the touch button is there on a touch screen.
  J.open(); document.getElementById('journey-page').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); p.closedByATouch = !J.state().open;
  p.touchButton = document.querySelector('#touch-keys [data-code="KeyV"]') ? 'there' : 'not on this screen (no ?touch)';
  out.page = p;
  must(p.openedByV && p.movedWhileOpen < 0.01 && p.closedByEsc && p.movesAfter > 0.3 && p.vOpensAndVCloses && p.closedByATouch, `the page: ${JSON.stringify(p)}`);
}

// ===== The pictures: the seven cards on one sheet, and the page at three moments =====
await document.fonts.load('80px ImpactBangers').catch(() => {});
for (let i = 0; i < 7; i++) { const c = J.picture(i, 'card'); window.shots[`journey_card${i}`] = window.taken[`journey_card${i}`] = c.toDataURL('image/jpeg', 0.9); }
await sheet('journey_card', 4, 1);
{
  const canvas = Object.assign(document.createElement('canvas'), { width: 7 * 210 + 30, height: 3 * 220 + 20 });
  const c = canvas.getContext('2d');
  c.fillStyle = '#18130d'; c.fillRect(0, 0, canvas.width, canvas.height);
  [1, 4, 7].forEach((reached, row) => {
    for (let i = 0; i < 7; i++) c.drawImage(J.picture(i, i < reached ? 'done' : i === reached ? 'next' : 'later'), 20 + i * 210, 15 + row * 220, 200, 200);
  });
  window.shots.journey_page = canvas.toDataURL('image/jpeg', 0.9);
}
out.pictures = ['scratch/shots/journey_card_sheet.jpg', 'scratch/shots/journey_page.jpg'];
if (Q.has('pics')) {
  for (const group of ['journey_a_pebble', 'journey_b_slime', 'journey_c_stool', 'journey_d_house']) { await sheet(group, 3, 1); out.pictures.push(`scratch/shots/${group}_sheet.jpg`); }
}

// ===== Put back: the house home, what was made taken away, and what the browser kept =====
sound('the end');
B.forget();
KEYS.forEach((k, i) => (kept[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, kept[i])));
out.faults = faults.length ? faults : 'none';
out.notANumber = bad.length ? [...new Set(bad)] : 'none';
return out;
