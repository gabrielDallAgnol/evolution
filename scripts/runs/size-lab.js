// npm run play -- "?size&blind" run=scripts/runs/size-lab.js size=960x540
// The hero's gift in the size lab (docs/size-gift.md): every thing grown and shrunk, a hold waited out, asking past
// his reach and past his count, what use trains, saving, and what size does to a creature that sets its own pose
// every frame. Prints numbers; says at the end whether any was no number. Two pictures: scratch/shots/size_big.jpg
// and size_small.jpg. `&pics=0` leaves the pictures out.
for (let i = 0; i < 900 && !window.__SIZE__?.ready; i++) await new Promise((r) => setTimeout(r, 100));
const S = window.__SIZE__;
if (!S) throw new Error('the size lab did not come');
S.manual = true;
const F = 1 / 60;
const r = (n, p = 3) => (Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : n);
const out = {};
const bad = [];
/** Every number in a thing said, and every scale and place drawn, must be a number. */
const sound = (where) => {
  const walk = (v, path) => {
    if (typeof v === 'number') { if (Number.isNaN(v)) bad.push(`${where}: ${path}`); }
    else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], `${path}.${k}`);
  };
  walk(S.state(), 'state');
  for (const n of S.names) {
    S.things[n].object.updateMatrixWorld(true);
    S.things[n].object.traverse((o) => { if (o.matrixWorld.elements.some((e) => !Number.isFinite(e))) bad.push(`${where}: ${n}/${o.name || o.type} is drawn nowhere`); });
  }
};

// ----- 1. Each thing big, held, back; then small, held, back. All of REACH and COUNT, no HOLD (6 s; less for the living). -----
S.forget();
S.train({ reach: 6, hold: 0, count: 6 });
out.sizes = S.sizes;
out.each = {};
for (const name of S.names) {
  const row = {};
  for (const [size, ask] of [['big', S.grow], ['small', S.shrink]]) {
    S.reset();
    S.train({ hold: 0 }); // (each hold trains HOLD a little: every thing is tried from the same)
    const before = S.state().things[name];
    const answer = ask(name);
    const want = S.sizes[size];
    let [peak, reached, popped, heldFor, backAt, normalAt, t] = [1, null, null, null, null, null, 0];
    let at = null;
    for (let i = 0; i < 60 * 30 && normalAt === null; i++) {
      const s = S.step(F).things[name];
      t += F;
      // (Furthest from normal, as a share of the size asked for: over 1 is the overshoot.)
      const far = Math.log(s.scale) / Math.log(want);
      if (s.phase === 'out' || (s.phase === 'held' && s.left > 0.7)) peak = Math.max(peak, far);
      if (reached === null && far >= 1) reached = t;
      if (popped === null && s.phase === 'held') { popped = t; at = s; }
      if (backAt === null && s.phase === 'back') backAt = t;
      if (backAt !== null && s.phase === 'normal') normalAt = t;
    }
    heldFor = backAt - popped;
    const after = S.state().things[name];
    sound(`${name} ${size}`);
    row[size] = {
      answer: answer.kind, scale: at.scale, drawn: at.drawn[1], overshoot: r(peak, 3), firstThere: r(reached), popSeconds: r(popped),
      holds: r(answer.holds), heldSeconds: r(heldFor), backSeconds: r(normalAt - backAt), snappedBack: after.scale === 1 && after.phase === 'normal',
      mass: at.mass, radius: at.radius, height: at.height, y: at.y, pace: at.pace, normalRadius: before.radius, normalMass: before.mass,
    };
  }
  out.each[name] = row;
}

// ----- 2. A creature sets its own pose every frame: does the size stay, and where are its feet? -----
S.train({ reach: 6, hold: 10, count: 6 });
out.creatures = {};
for (const [name, act] of [['slime', 'hop'], ['boar', 'walk']]) {
  if (!S.names.includes(name)) continue;
  const row = {};
  for (const size of ['normal', 'small', 'big']) {
    S.reset();
    if (size !== 'normal') S.ask(name, size);
    S.step(3); // (a boar steps its feet out under its new body one at a time: some 2 s)
    const stood = S.contacts(name);
    // (How far apart its feet stand, first to last: it should be its size times what it is at normal.)
    const spread = stood.length > 1 ? Math.hypot(stood[0].at[0] - stood.at(-1).at[0], stood[0].at[2] - stood.at(-1).at[2]) : null;
    const feetStill = Math.max(...S.contacts(name).filter((c) => c.down).map((c) => Math.abs(c.at[1])));
    // It gets about for three seconds: how far a foot that is down slides along the ground, how low a foot goes, how far it went.
    const from = [S.creatures.get(name).body.x, S.creatures.get(name).body.z];
    let [slid, downFrames, lowest, highest, last] = [0, 0, Infinity, -Infinity, null];
    for (let i = 0; i < 180; i++) {
      if (S.creatures.get(name).act !== act) S.act(name, act);
      S.step(F);
      const now = S.contacts(name);
      now.forEach((c, k) => {
        lowest = Math.min(lowest, c.at[1]);
        highest = Math.max(highest, c.at[1]);
        if (c.down && last?.[k].down) { slid += Math.hypot(c.at[0] - last[k].at[0], c.at[2] - last[k].at[2]); downFrames++; }
      });
      last = now;
    }
    const body = S.creatures.get(name).body;
    const s = S.state().things[name];
    sound(`${name} ${act} ${size}`);
    row[size] = {
      scaleAfter360Frames: s.scale, itsOwnScale: S.creatures.get(name).scale, drawnTall: r(S.box(name).size[1]), feetSpreadStanding: r(spread), bodyRadius: s.radius, bodyHeight: s.height, feetOffGroundStanding: r(feetStill, 4),
      [`${act}:footSlideCmPerSecondDown`]: r((slid / Math.max(1, downFrames)) * 60 * 100, 2), lowestFoot: r(lowest, 4), highestFoot: r(highest, 4),
      went: r(Math.hypot(body.x - from[0], body.z - from[1])), pace: s.pace,
    };
  }
  out.creatures[name] = row;
}

// ----- 3. Asking past what he has trained -----
S.reset();
S.forget(); // reach 0 (a pebble), hold 0, count 1
const past = {};
{
  const a = S.grow('turnip'); // one class past: it goes, for a moment
  let [peak, back, t] = [1, null, 0];
  for (let i = 0; i < 600 && back === null; i++) { const s = S.step(F).things.turnip; t += F; peak = Math.max(peak, s.scale); if (s.phase === 'back') back = t; }
  S.step(0.5);
  past.oneClassPast = { thing: 'turnip (a hand thing) at reach 0', answer: a.kind, stagger: a.stagger, holds: r(a.holds), peak: r(peak), wentBackAt: r(back), normalAgain: S.state().things.turnip.scale === 1, anUntrainedHoldIs: S.state().holdSeconds };
  const b = S.grow('stool'); // two classes past: refused
  peak = 1; back = null; t = 0;
  for (let i = 0; i < 600 && back === null; i++) { const s = S.step(F).things.stool; t += F; peak = Math.max(peak, s.scale); if (s.phase === 'back') back = t; }
  S.step(0.5);
  past.twoClassesPast = { thing: 'stool (furniture) at reach 0', answer: b.kind, stagger: b.stagger, holds: b.holds, peak: r(peak), wentBackAt: r(back), normalAgain: S.state().things.stool.scale === 1 };
  if (S.names.includes('boar')) {
    const c = S.grow('boar'); // three past
    past.aBoarAtReach0 = { answer: c.kind, stagger: c.stagger };
    S.step(1);
  }
  // One more than he can hold: the oldest goes back.
  S.reset();
  S.train({ reach: 1, hold: 3, count: 2 });
  S.grow('pebble'); S.step(0.5); S.shrink('turnip'); S.step(0.5);
  const d = S.grow('log');
  S.step(0.5);
  past.oneTooMany = { count: 2, askedThird: d.kind, dropped: d.dropped, stagger: d.stagger, heldNow: S.state().held, pebbleScale: S.state().things.pebble.scale };
  // Living things resist: the same HOLD on a log, a slime and a boar.
  S.reset();
  S.train({ reach: 6, hold: 3, count: 6 });
  past.resist = Object.fromEntries(['log', 'slime', 'boar'].filter((n) => S.names.includes(n)).map((n) => [n, r(S.grow(n).holds)]));
  S.train({ hold: 10 });
  S.reset();
  past.resistAtTheTop = Object.fromEntries(['log', 'slime', 'boar'].filter((n) => S.names.includes(n)).map((n) => [n, S.grow(n).holds === Infinity ? 'until let go' : r(S.grow(n).holds)]));
  sound('past');
}
out.past = past;

// ----- 4. What use trains: from nothing, a pebble grown and left to its hold, again and again -----
S.reset();
S.forget();
const trained = [];
for (let use = 1; use <= 8; use++) {
  S.grow('pebble');
  for (let i = 0; i < 60 * 40 && S.state().things.pebble.phase !== 'normal'; i++) S.step(F);
  const t = S.state().training;
  trained.push(`${use}: reach ${r(t.reach)} hold ${r(t.hold)} count ${r(t.count)}`);
}
out.eightPebbles = trained;
// A failure teaches too: untrained, the turnip asked four times.
S.forget();
for (let i = 0; i < 4; i++) { S.grow('turnip'); S.step(8); } // (each once the hold it would have had is over: sooner, it teaches nothing)
out.fourTurnipsPastHisReach = S.state().training;
// Kept, and read again as a new game would read it.
S.train({ reach: 2.5, hold: 4.25, count: 3 });
const { loadTraining, popEase } = await import('/src/game/gift/sizing.ts');
out.saved = { kept: localStorage.getItem('spire.gift.lab.v1'), readAgain: loadTraining(localStorage, 'spire.gift.lab.v1'), playersOwnKeyTouched: localStorage.getItem('spire.gift.v1') !== null };
localStorage.setItem('spire.gift.lab.bad', '{"reach":"x","hold":null,"count":99}');
out.saved.rubbishReadAs = loadTraining(localStorage, 'spire.gift.lab.bad');
localStorage.removeItem('spire.gift.lab.bad');
out.popEase = [0, 0.1, 0.2, 1 / 3, 0.5, 0.7, 0.9, 1].map((u) => `${r(u, 2)}: ${r(popEase(u))}`);

// ----- 5. Two pictures: all six big, all six small -----
if (new URLSearchParams(location.search).get('pics') !== '0') {
  S.train({ reach: 6, hold: 10, count: 6 });
  for (const size of ['big', 'small']) {
    S.reset();
    S.ask('all', size);
    S.step(1);
    S.view('all');
    S.draw();
    await shot(`size_${size}`);
    out[`all ${size}`] = Object.fromEntries(S.names.map((n) => [n, S.state().things[n].scale]));
    sound(`all ${size}`);
  }
}
S.reset();
S.forget();
out.notANumber = bad.length ? bad : 'none';
return out;
