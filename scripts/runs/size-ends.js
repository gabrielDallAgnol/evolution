// npm run play -- "?fair&trials&blind" run=scripts/runs/size-ends.js size=160x100
// The loose ends of the gift's first night, each asked for a number (docs/size-gift.md, "The loose ends"):
// 1. words     a drawn word and a sound of its own for bigger, smaller, snapping back and refused; the stagger of an
//              overreach draws no WHAM, flashes no red and takes no health, where a real blow does both.
// 2. controls  with the reader open, the book open, a text box chosen or the game paused, Z, X and C do nothing.
// 3. training  one thing pressed back and forth trains once; COUNT only with two held; and how many honest uses and
//              how many seconds each step of REACH takes a patient player (one thing) and a busy one (four things).
// 4. flight    a page left while the parts fly: read again from the store, the toy is there whole.
// 5. bench     a toy on the workbench grown within his reach hops down beside it; with no room it is refused.
// 6. pace      what he walks and runs at with a small log, a normal one and a toy in his arms, and how his feet slide.
// 7. resize    each creature's own `resize(k)`: its scale, body and drawing at 2.2, 0.4 and 1, and sizes that are none.
// `&only=words,controls,...` runs some; `&only=picture` with `screen=gift_words size=960x540` after the run saves a
// picture of the four words (scratch/shots/gift_words.jpg). It ends with `faults` and `notANumber`, which must be `none`.
// What was kept in this browser (training, things built small) is put back at the end.
g.features.journey?.quiet(); // (no card of the journey: it holds the picture still for over a second, and these are timed)
const Q = new URLSearchParams(location.search);
const only = Q.get('only')?.split(',');
const does = (part) => !only || only.includes(part);
const { Gift, reachNeeds, holdNeeds, countNeeds, CLASSES, holdSeconds } = await import('/src/game/gift/sizing.ts');
const { landHeight } = await import('/src/game/world/land.ts');
const { BENCH } = await import('/src/game/home/house.ts');
const { HOUSE, blocked } = await import('/src/game/world/level.ts');
const { carryPace } = await import('/src/game/hero/interaction.ts');
const G = g.features.sizeGift, H = g.features.gift, B = g.features.smallBuild, W = g.features.impactWords, R = g.features.reader;
if (!G || !H || !B || !W) throw new Error('the gift, the small build or the impact words are not in this game');
const gift = H.gift;
const r = (n, p = 3) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : n);
const tr = () => ({ reach: r(gift.training.reach), hold: r(gift.training.hold), count: r(gift.training.count) });
const send = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { send(code, true); g.step(1 / 60, false); send(code, false); };
const KEYS = ['spire.gift.v1', 'spire.smallbuilds.v1', 'spire.builds.v1'];
const kept = KEYS.map((k) => localStorage.getItem(k));
const out = {}, faults = [], bad = [];
const must = (fine, what) => { if (!fine) faults.push(what); return fine; };
const bones = [];
g.heroModel.traverse((o) => { if (o.isBone) bones.push(o); });
const sound = (where) => {
  for (const t of G.things) if (!Number.isFinite(t.scale + t.x + t.z + t.mass + t.radius + t.height)) bad.push(`${where}: ${t.id}`);
  for (const s of H.sizeables.list) { s.object.updateMatrixWorld(true); if (s.object.matrixWorld.elements.some((e) => !Number.isFinite(e))) bad.push(`${where}: ${s.id} is drawn nowhere`); }
  for (const t of B.things) if (!Number.isFinite(t.scale + t.drawn + t.x + t.z + t.foot + t.yaw + t.mass)) bad.push(`${where}: ${t.id}`);
  if (bones.some((b) => !Number.isFinite(b.quaternion.x + b.position.x + b.scale.x))) bad.push(`${where}: a bone of his`);
  if (!Number.isFinite(g.body.x + g.body.y + g.body.z + gift.training.reach + gift.training.hold + gift.training.count)) bad.push(`${where}: him or his training`);
};

// Which way W takes him with the camera as it is set here: found by walking.
const CAM = [0.6, 0.3];
const home = g.level.spawn;
g.teleport(home.x, 0, home.z + 8); g.setCamera(...CAM); go(0.3);
const from = { x: g.body.x, z: g.body.z };
hold('KeyW', 0.5);
const way = { x: g.body.x - from.x, z: g.body.z - from.z };
{ const len = Math.hypot(way.x, way.z); way.x /= len; way.z /= len; }
go(0.5);
const walkUpTo = (x, z, far = 1.3) => {
  g.teleport(x - way.x * (far + 0.35), 0, z - way.z * (far + 0.35));
  g.setCamera(...CAM); g.step(1 / 60, false);
  hold('KeyW', 0.22); go(0.25);
};
const thing = (id) => G.things.find((t) => t.id === id);
const nearest = (prefix) => G.things.filter((t) => t.id.startsWith(prefix)).sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z))[0];
/** The one of a kind with the most room round it, so that nothing else is aimed at on the way to it. */
const loneliest = (prefix) => G.things.filter((t) => t.id.startsWith(prefix)).map((t) => ({ t, room: Math.min(...G.things.filter((o) => o !== t).map((o) => Math.hypot(o.x - t.x, o.z - t.z))) })).sort((a, b) => b.room - a.room)[0]?.t;
const told = () => G.state().told.map((t) => `${t.word} (${t.sound})`);
const toldSince = (n) => told().slice(n);
const words = () => W.shown.map((w) => `${w.text} [${w.kind}]`);
const redEdge = [...document.body.children].find((e) => e.style?.background?.includes('radial-gradient'));
const red = () => r(Number(redEdge?.style.opacity ?? NaN), 3);
const fresh = (training) => { gift.clear(); gift.train(training); go(0.4); W.clear(); };
const untilTaken = (want, most = 9) => { let t = 0; while (t < most && !!g.carried !== want) { go(1 / 60); t += 1 / 60; } return r(t, 2); };

// ----- 1. Words and sounds; the stagger that is not a hurt -----
if (does('words')) {
  const w = {};
  fresh({ reach: 0, hold: 0, count: 1 });
  const pebble = loneliest('pebble');
  walkUpTo(pebble.x, pebble.z);
  w.aimed = G.aimed?.id === pebble.id ? 'the pebble' : `not the pebble: ${G.aimed?.id}`;
  let n = told().length;
  tap('KeyX'); go(0.1);
  w.bigger = { answer: G.last?.kind, told: toldSince(n), drawn: words() };
  must(w.bigger.told.join() === 'grow (sizeGrow)' && W.shown.some((x) => x.kind === 'grow'), 'bigger: no word or sound of its own');
  n = told().length; go(7.2);
  w.itsHoldRanOut = { told: toldSince(n), scale: r(thing(pebble.id).scale) };
  must(w.itsHoldRanOut.told.join() === 'snap (sizeSnap)', 'a hold ran out with no snap');
  W.clear(); n = told().length;
  tap('KeyZ'); go(0.1);
  w.smaller = { answer: G.last?.kind, told: toldSince(n), drawn: words() };
  must(w.smaller.told.join() === 'shrink (sizeShrink)' && W.shown.some((x) => x.kind === 'shrink'), 'smaller: no word or sound of its own');
  go(0.6); W.clear(); n = told().length;
  tap('KeyX'); go(0.6);
  w.letGoByHim = { answer: G.last?.kind, told: toldSince(n), note: 'back to normal by his own key: the word of the way he pressed, and no snap' };

  // A real blow, to set beside: the game's own answer to being struck.
  go(1.5); W.clear();
  const health0 = g.combat.health;
  const landedLoud = g.combat.hurt(0, false, 0); g.step(1 / 60, false);
  w.aRealBlowOfNoHarm = { landed: landedLoud, drawn: words(), redAtTheEdges: red() };
  go(2.5); W.clear();

  // One class past his reach: a turnip, untrained. It goes, he reels, and it snaps back.
  const turnip = loneliest('turnip');
  walkUpTo(turnip.x, turnip.z);
  const aimedTurnip = G.aimed?.id === turnip.id;
  n = told().length;
  const blows0 = G.state().blows;
  tap('KeyX');
  let redMost = red(), strikeWord = false;
  for (let i = 0; i < 30; i++) { g.step(1 / 60, false); redMost = Math.max(redMost, red()); strikeWord ||= W.shown.some((x) => x.kind === 'strike' || x.kind === 'heavy' || x.kind === 'crit'); }
  w.overreach = { aimed: aimedTurnip ? 'the turnip' : `not the turnip: ${G.aimed?.id}`, answer: G.last?.kind, heReeled: G.state().blows - blows0 === 1, healthLost: r(health0 - g.combat.health), drawn: words(), aBlowsWord: strikeWord, redAtTheEdgesMost: redMost };
  must(G.last?.kind === 'overreach' && w.overreach.heReeled, 'the overreach did not stagger him');
  must(!strikeWord && redMost === 0 && w.overreach.healthLost === 0, 'the stagger of an overreach looked like a hurt');
  go(2);
  w.overreach.told = toldSince(n);
  must(w.overreach.told.join() === 'grow (sizeGrow),snap (sizeSnap)', 'overreach: not a grow and then a snap');
  sound('words');
  out.words = w;
}

// ----- 2. The controls held by another, or the game paused -----
if (does('controls')) {
  const c = {};
  fresh({ reach: 0, hold: 0, count: 1 });
  const pebble = loneliest('pebble');
  walkUpTo(pebble.x, pebble.z);
  c.aimedInPlay = G.aimed?.id ?? null;
  const tryKeys = () => {
    const before = { told: told().length, last: JSON.stringify(G.last), size: thing(pebble.id).size, building: !!B.state().building };
    for (const code of ['KeyX', 'KeyZ', 'KeyC']) { tap(code); g.step(1 / 60, false); }
    go(0.2);
    return { aimed: G.aimed?.id ?? null, ring: !!G.state().ring && G.state().ring.radius > 0 ? 'fading or shown' : 'none', asked: JSON.stringify(G.last) !== before.last || told().length !== before.told, size: thing(pebble.id).size, building: !!B.state().building };
  };
  const nothing = (x, where) => must(x.aimed === null && !x.asked && x.size === 'normal' && !x.building, `${where}: a key of the gift was heard`);
  if (R) {
    R.open(); go(0.3);
    c.readerOpen = { open: R.isOpen, ...tryKeys() };
    nothing(c.readerOpen, 'the reader open');
    R.close(); go(0.3);
  } else c.readerOpen = 'no reader in this game';
  // (The book is opened from a thing in the house: here its page is shown as the book itself shows it.)
  const book = document.getElementById('book');
  if (book) {
    book.classList.remove('hidden'); go(0.2);
    c.bookOpen = tryKeys();
    nothing(c.bookOpen, 'the book open');
    book.classList.add('hidden'); go(0.2);
  } else c.bookOpen = 'no book in this page';
  const box = document.createElement('input');
  document.body.appendChild(box); box.focus(); go(0.1);
  c.typing = tryKeys();
  must(!c.typing.asked && c.typing.size === 'normal', 'typing: a key of the gift was heard');
  box.remove(); go(0.1);
  g.setScreen('paused'); go(0.1);
  c.paused = { screen: g.screen, ...tryKeys() };
  must(!c.paused.asked && c.paused.size === 'normal' && !c.paused.building, 'paused: a key of the gift was heard');
  g.setScreen('playing'); go(0.3);
  // And in play again they are his.
  tap('KeyX'); go(0.6);
  c.inPlayAgain = { aimed: G.aimed?.id ?? null, answer: G.last?.kind, size: thing(pebble.id).size };
  must(c.inPlayAgain.size === 'big', 'in play again the key did nothing');
  sound('controls');
  out.controls = c;
}

// ----- 3. Training: what teaches, and how long the journey is -----
if (does('training')) {
  const t = {};
  // In the game, by the keys: one pebble pressed bigger and back, six times over.
  fresh({ reach: 0, hold: 0, count: 1 });
  const pebble = loneliest('pebble');
  walkUpTo(pebble.x, pebble.z);
  for (let i = 0; i < 6; i++) { tap('KeyX'); go(0.5); tap('KeyZ'); go(0.5); }
  t.onePebbleBackAndForthSixTimes = tr();
  must(Math.abs(gift.training.reach - 1 / 6) < 1e-6, `back and forth on one pebble trained REACH to ${gift.training.reach}, not one use`);
  must(gift.training.count === 1, 'COUNT grew with nothing held beside another');
  go(7);
  tap('KeyX'); go(0.5);
  t.againOnceItsHoldWouldHaveRunOut = tr();
  must(Math.abs(gift.training.reach - 2 / 6) < 1e-6, 'a rested thing did not teach');

  // The rules alone (sizing.ts), with their own clock.
  const tick = (gf, seconds) => { for (let i = 0; i < Math.round(seconds * 20); i++) gf.update(0.05); };
  {
    const gf = new Gift({ training: { reach: 0, hold: 0, count: 1 } });
    for (let i = 0; i < 6; i++) { gf.ask('a', 'pebble', 'big'); tick(gf, 1); gf.ask('b', 'pebble', 'big'); tick(gf, 1); }
    t.twoPebblesInTurnTwelvePressesInTwelveSeconds = { reach: r(gf.training.reach), count: r(gf.training.count), note: 'each teaches when the hold it had is over (6 s): 2 uses each in 12 s; COUNT from the pebble dropped to make room' };
    const one = new Gift({ training: { reach: 0, hold: 0, count: 1 } });
    for (let i = 0; i < 40; i++) { one.ask('a', 'pebble', 'big'); tick(one, 8); }
    t.oneThingFortyHoldsCount = r(one.training.count);
    must(one.training.count === 1, 'COUNT grew from one thing alone');
    const two = new Gift({ training: { reach: 0, hold: 0, count: 2 } });
    let pairs = 0;
    while (two.training.count < 3 && pairs < 200) { two.ask(`a${pairs}`, 'pebble', 'big'); tick(two, 1); two.ask(`b${pairs}`, 'pebble', 'big'); tick(two, 12); pairs++; }
    t.pairsHeldSideBySideToCount3 = pairs;
  }
  t.needs = {
    reach: CLASSES.slice(0, -1).map((c, i) => `${c} to ${CLASSES[i + 1]}: ${r(reachNeeds(i), 0)} uses`),
    hold: [0, 1, 2, 3].map((i) => `${i} to ${i + 1}: ${r(holdNeeds(i), 1)} whole holds of ${r(holdSeconds(i), 1)} s`),
    count: [1, 2, 3, 4, 5].map((i) => `${i} to ${i + 1}: ${r(countNeeds(i), 0)} changes with another held`),
  };
  // The journey: a player who uses the gift at his edge and nothing else. `things`: how many of that class he has
  // about him; `gap`: seconds between one press and the next. A living thing is a slime (strength 1).
  const journey = (things, gap) => {
    const gf = new Gift({ training: { reach: 0, hold: 0, count: 1 } });
    const rows = [];
    let [clock, uses, level, lastClock, lastUses] = [0, 0, 0, 0, 0];
    const step = (s) => { tick(gf, s); clock += s; };
    while (level < 6 && clock < 4e6) {
      const klass = CLASSES[level];
      let pressed = false;
      for (let i = 0; i < things && !pressed; i++) {
        const id = `${klass} ${i}`;
        if (!gf.teaches(id) || gf.changeOf(id)) continue;
        gf.ask(id, klass, 'big', klass === 'creature', klass === 'creature' ? 1 : 0);
        uses++; pressed = true;
      }
      // (A thing that would hold for ever is let go of after half a minute, to be used again.)
      for (const c of gf.held) if (!Number.isFinite(c.holds) && c.time > 30) gf.release(c.id);
      step(pressed ? gap : 0.5);
      if (Math.floor(gf.training.reach + 1e-9) > level) {
        rows.push(`${CLASSES[level]} to ${CLASSES[level + 1]}: ${uses - lastUses} uses, ${r((clock - lastClock) / 60, 1)} min (HOLD ${r(gf.training.hold, 1)}, COUNT ${r(gf.training.count, 1)} by then)`);
        level++; [lastClock, lastUses] = [clock, uses];
      }
    }
    rows.push(`all of it: ${uses} uses, ${r(clock / 3600, 1)} hours of nothing but the gift`);
    return rows;
  };
  t.journey = { 'patient: one thing, each hold waited out': journey(1, 2.5), 'busy: four things in turn, a press every 2.5 s': journey(4, 2.5) };
  t.note = 'every number of the journey is a guess; none was played by a person';
  sound('training');
  out.training = t;
}

// ----- 4. The page left while the parts fly -----
if (does('flight')) {
  const f = {};
  B.forget(); fresh({ reach: 0, hold: 0, count: 1 });
  const at = { x: home.x + 9, z: home.z + 9 };
  g.teleport(at.x, 0, at.z); g.setCamera(...CAM); go(0.3);
  B.layPlan('stool', g.body.x + way.x * 0.9, g.body.z + way.z * 0.9); go(0.2);
  const loose = () => g.level.usables.filter((u) => ['half_log', 'rail', 'short_rail'].includes(u.material) || (u.material === 'stick' && Math.hypot(u.x - at.x, u.z - at.z) < 4)).length;
  f.partsLaid = loose(); f.ready = B.state().ready;
  tap('KeyC'); go(1.0);
  const b = B.state().building;
  f.afterOneSecond = { piecesIn: b?.placed, of: b?.of, looseParts: loose(), stored: localStorage.getItem('spire.smallbuilds.v1') };
  must(b && b.placed < b.of, 'the build was not caught in flight');
  // The page is left: every thing made is taken away and made again from what the browser kept, as a reload does.
  const back = B.reread(); go(0.3);
  const toy = B.things[0];
  f.readAgain = { cameBack: back, toy: toy && { plan: toy.plan, grown: toy.set, pieces: toy.pieces, drawn: toy.drawn, footOverTheLand: r(toy.foot - landHeight(toy.x, toy.z), 3), liftable: g.level.usables.some((u) => u.object === B.object(toy.id)) }, looseParts: loose(), building: !!B.state().building };
  must(back === 1 && toy?.pieces === 7 && !toy.set && f.readAgain.toy.liftable, 'the parts were lost: no whole toy came back');
  sound('flight');
  out.flight = f;
  B.forget();
}

// ----- 5. A toy on the workbench, grown where it stands -----
if (does('bench')) {
  const w = {};
  B.forget(); fresh({ reach: 1, hold: 0, count: 1 });
  const bench = { x: HOUSE.x + BENCH.x, z: HOUSE.z + BENCH.z };
  const buildOnBench = () => {
    g.teleport(bench.x - 1.25, 0, bench.z); g.setCamera(CAM[0] - Math.atan2(way.x, way.z) + Math.PI / 2, CAM[1]); g.step(1 / 60, false);
    hold('KeyW', 0.2); go(0.3);
    const before = B.things.length;
    B.layPlan('stool', g.body.x - 0.5, g.body.z + 0.2); go(0.2);
    tap('KeyC');
    let frames = 0;
    while (B.state().building && frames < 900) { g.step(1 / 60, false); frames++; }
    go(0.3);
    return B.things[before];
  };
  const see = (id) => { const t = B.things.find((x) => x.id === id); return t && { grown: t.set, drawn: r(t.drawn), raised: t.raised, footOverTheLand: r(t.foot - landHeight(t.x, t.z), 3), fromBenchMiddle: [r(t.x - bench.x, 2), r(t.z - bench.z, 2)] }; };
  let toy = buildOnBench();
  w.built = { on: B.state().on, ...see(toy.id) };
  w.aimedOnTheBench = G.press('grow') ? G.last?.id === toy.id : false;
  // REACH 1, one class short: it swells where it stands and snaps back. It stays a toy on the bench.
  w.reach1 = { answer: G.last?.kind };
  go(2.5);
  w.reach1.after = see(toy.id);
  must(w.aimedOnTheBench && G.last?.kind === 'overreach' && w.reach1.after.raised && !w.reach1.after.grown, 'past his reach a toy on the bench did not stay a toy on the bench');
  // REACH 2 and no room: the ground all round is taken (a box put over it for the asking).
  fresh({ reach: 2, hold: 0, count: 1 });
  const wall = { x0: bench.x - 5, x1: bench.x + 5, z0: bench.z - 5, z1: bench.z + 5, y0: -9, y1: 9 };
  g.level.blockers.push(wall);
  let n = told().length;
  const trained0 = JSON.stringify(tr());
  const no = G.press('grow');
  g.level.blockers.splice(g.level.blockers.indexOf(wall), 1);
  go(0.6);
  w.noRoom = { answer: no?.kind, staggers: no?.stagger, told: toldSince(n), drawn: words(), trainedNothing: JSON.stringify(tr()) === trained0, after: see(toy.id) };
  must(no?.kind === 'refused' && w.noRoom.told.join() === 'refuse (sizeRefuse)' && w.noRoom.after.raised && !w.noRoom.after.grown && w.noRoom.trainedNothing, 'with no room the toy was not refused with the word');
  // REACH 2 and room: it hops down and is the thing itself.
  W.clear(); n = told().length;
  const yes = G.press('grow');
  let [top, t] = [-Infinity, 0];
  const track = [];
  for (let i = 0; i < 36; i++) { g.step(1 / 60, false); t += 1 / 60; const o = B.object(toy.id); top = Math.max(top, o.position.y); if (i % 4 === 0) track.push(`${r(t, 2)}s ${r(o.position.y - landHeight(o.position.x, o.position.z), 2)}m up, drawn ${r(B.things.find((x) => x.id === toy.id).drawn, 2)}`); }
  go(0.6);
  const down = see(toy.id);
  const d = B.things.find((x) => x.id === toy.id);
  w.room = { answer: yes?.kind, told: toldSince(n), onItsWay: track, after: down, metresFromWhereItStood: r(Math.hypot(d.x - (bench.x + 0.04), d.z - bench.z), 2), fromHim: r(Math.hypot(d.x - g.body.x, d.z - g.body.z), 2), boxed: d.boxed, heldByTheGift: !!gift.changeOf(toy.id) };
  must(yes?.kind === 'done' && down.grown && !down.raised && Math.abs(down.footOverTheLand) < 0.002 && down.drawn === 1 && d.boxed, 'with room the toy did not hop down and grow');
  // The same eight seconds later, and the bench is free again for another.
  go(8);
  w.room.eightSecondsLater = see(toy.id);
  toy = buildOnBench();
  w.another = { on: B.state().on, ...see(toy.id) };
  must(w.another.raised, 'the bench was not free for another');
  sound('bench');
  out.bench = w;
  B.forget();
}

// ----- 6. His pace with a light thing and a heavy one in his arms -----
if (does('pace')) {
  const p = {};
  fresh({ reach: 6, hold: 10, count: 6 });
  p.rule = [0.5, 0.63, 2.7, 8, 12.8, 32, 60].map((kg) => `${kg} kg: ${carryPace({ mass: kg })}`).concat(`a thing that says no mass of its own: ${carryPace({})}`);
  const usable = g.level.usables.find((u) => u.label === 'log' && u.object);
  const logId = G.things.find((x) => x.id.startsWith('log '))?.id;
  const bone = (name) => bones.find((b) => b.name.replace(/^mixamorig:?/, '') === name);
  const feet = ['LeftToeBase', 'RightToeBase'].map(bone);
  const V = feet[0].position.constructor;
  /** Metres a second over the last second of two of walking or running (as size-does.js asks it), and how far the toes slid along the ground while low (cm a second down). */
  const pace = (run) => {
    send('KeyW', true); if (run) send('ShiftLeft', true);
    go(1);
    const a = { x: g.body.x, z: g.body.z };
    const last = feet.map((f) => f.getWorldPosition(new V()));
    let [slid, down] = [0, 0];
    for (let i = 0; i < 60; i++) {
      g.step(1 / 60, false);
      feet.forEach((f, k) => {
        const now = f.getWorldPosition(new V());
        if (now.y - landHeight(now.x, now.z) < 0.045 && last[k].y - landHeight(last[k].x, last[k].z) < 0.045) { slid += Math.hypot(now.x - last[k].x, now.z - last[k].z); down += 1 / 60; }
        last[k].copy(now);
      });
    }
    const v = Math.hypot(g.body.x - a.x, g.body.z - a.z);
    send('KeyW', false); if (run) send('ShiftLeft', false);
    go(0.7);
    return { metresASecond: r(v, 2), toesSlideCmASecondWhileDown: down > 0.2 ? r((slid / down) * 100, 1) : 'never low' };
  };
  if (!usable || !logId) p.log = 'no log lies here: run with ?trials';
  else {
    const spot = { x: usable.x, z: usable.z };
    for (const size of ['normal', 'small']) {
      gift.clear(); go(0.4);
      g.useThings('log')[0].place(spot.x, spot.z, 0); go(0.1);
      g.teleport(spot.x - 0.25, 0, spot.z - 1.5); go(0.4);
      if (size !== 'normal') { H.sizeables.ask(logId, size); go(0.6); }
      tap('KeyE'); untilTaken(true);
      { let time = 0; while (g.task && time < 8) { go(1 / 60); time += 1 / 60; } }
      go(0.5);
      p[`${size} log`] = g.carried ? { kg: r(thing(logId).mass, 2), paceByTheRule: carryPace(g.carried), walk: pace(false), run: pace(true) } : 'not taken';
      if (g.carried) { tap('KeyE'); untilTaken(false); go(1.2); }
    }
    if (p['normal log'].walk && p['small log'].walk) {
      p.smallBesideNormal = { walk: r(p['small log'].walk.metresASecond / p['normal log'].walk.metresASecond, 3), run: r(p['small log'].run.metresASecond / p['normal log'].run.metresASecond, 3) };
      must(p.smallBesideNormal.walk > 1.04 && p.smallBesideNormal.run > 1.04, 'he is no faster with a small log');
      must(p['normal log'].paceByTheRule === 1, 'a normal log is not carried as before');
    }
  }
  sound('pace');
  out.pace = p;
}

// ----- 7. Each creature's own resize -----
if (does('resize')) {
  const c = {};
  gift.clear(); go(0.3);
  const seen = new Set();
  for (const s of H.sizeables.list) {
    const one = s.critter;
    if (!one || seen.has(one.object.name)) continue;
    seen.add(one.object.name);
    const [made, radius, height] = [one.scale, one.body.radius, one.body.height];
    const at = (k) => { one.resize(k); return { sized: one.sized, scale: r(one.scale, 4), bodyRadius: r(one.body.radius, 4), bodyHeight: r(one.body.height, 4), objectDrawnAt: r(one.object.scale.x, 3) }; };
    const row = { has: typeof one.resize === 'function', made: r(made, 3), big: at(2.2), small: at(0.4) };
    one.resize(0); one.resize(-2); one.resize(NaN); one.resize(Infinity);
    row.afterSizesThatAreNone = { sized: one.sized, scale: r(one.scale, 4) };
    const back = at(1);
    row.normalAgain = one.scale === made && one.body.radius === radius && one.body.height === height && one.sized === 1 && one.object.scale.x === 1;
    let wrote = 'refused';
    try { one.sized = 3; if (one.sized === 3) wrote = 'WRITTEN'; } catch { wrote = 'refused (it throws)'; }
    row.sizedWrittenFromOutside = wrote;
    one.resize(1);
    must(row.has && row.normalAgain && Math.abs(row.big.scale - made * 2.2) < 1e-3 && row.afterSizesThatAreNone.sized === 0.4 && wrote !== 'WRITTEN' && back.sized === 1, `${one.object.name}: resize`);
    c[one.object.name] = row;
  }
  // And through the gift, as the keys do it.
  gift.train({ reach: 6, hold: 3, count: 6 });
  c.throughTheGift = [...seen].map((name) => {
    const s = H.sizeables.list.find((x) => x.critter?.object.name === name);
    H.sizeables.ask(s.id, 'big'); go(0.6);
    const big = { sized: s.critter.sized, gift: r(s.scale, 3), body: r(s.radius, 3) };
    gift.release(s.id); go(0.5);
    return `${name}: big ${big.sized} (${big.gift}), body ${big.body} m; let go: ${s.critter.sized}`;
  });
  sound('resize');
  out.resize = c;
}

// ----- A picture of the four words, only when asked: `&only=picture` with `screen=gift_words` after the run -----
if (only?.includes('picture')) {
  g.teleport(home.x, 0, home.z + 8); g.setCamera(...CAM); go(0.3);
  const side = { x: way.z, z: -way.x };
  W.clear();
  ['grow', 'shrink', 'snap', 'refuse'].forEach((kind, i) => {
    const [ahead, across] = [1.5 + (i % 2) * 1.6, (i - 1.5) * 1.5];
    W.show(null, { x: g.body.x + way.x * ahead + side.x * across, y: g.body.y + 1.2 + (i % 2) * 0.5, z: g.body.z + way.z * ahead + side.z * across }, kind);
  });
  go(0.25);
  out.picture = { drawn: words(), next: 'screen=gift_words saves scratch/shots/gift_words.jpg' };
}

B.forget(); gift.clear(); go(0.3);
KEYS.forEach((k, i) => (kept[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, kept[i])));
sound('end');
out.faults = faults.length ? faults : 'none';
out.notANumber = bad.length ? bad : 'none';
return out;
