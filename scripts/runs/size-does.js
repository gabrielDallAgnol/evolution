// npm run play -- "?fair&trials&blind" run=scripts/runs/size-does.js size=160x100
// What a thing does about its size (docs/size-gift.md, "What a sized thing does"), each at small, normal and big:
//   log        what it weighs, whether E takes it, how long the taking is, how fast he walks with it, the palms on its ends
//   way        walked straight at a log lying across his way: its blockers in the level, and whether he got past
//   creatures  slime, boar and rabbit driven with no mind (their own update alone): body, metres in 3 s, the fastest it went,
//              feet that slide while down (mean and worst),
//              how far a blow of the axe sends each
//   blows      slime and boar struck and left to come at him, with their minds: what each blow takes, and whether it throws him
//   rabbit     how tall it is, and how many pixels of a 1080-line picture that is from 6 m
//   turnip     what it weighs (nobody eats one yet)
// `&only=log,way,creatures,blows` runs some. `&pics` takes one picture, of the big log in his way (use size=640x400).
// It ends with `normalAgain` (every thing as it was) and `notANumber`, which must be `none`.
// What he had trained in this browser is put back at the end.
g.features.journey?.quiet(); // (no card of the journey: it holds the picture still for over a second, and these are timed)
const Q = new URLSearchParams(location.search);
const ONLY = Q.get('only')?.split(',') ?? null;
const does = (part) => !ONLY || ONLY.includes(part);
const G = g.features.sizeGift, H = g.features.gift;
if (!G || !H) throw new Error('the gift is not in this game');
const gift = H.gift;
const SIZES = ['small', 'normal', 'big'];
const r = (n, p = 2) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : n);
const V = (x = 0, y = 0, z = 0) => new (g.camera.position.constructor)(x, y, z);
const send = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { send(code, true); go(0.03); send(code, false); };
const kept = localStorage.getItem('spire.gift.v1');
const out = {}, bad = [];
const bones = [];
g.heroModel.traverse((o) => { if (o.isBone) bones.push(o); });
const sound = (where) => {
  for (const t of G.things) if (!Number.isFinite(t.scale + t.x + t.z + t.mass + t.radius + t.height)) bad.push(`${where}: ${t.id}`);
  for (const s of H.sizeables.list) { s.object.updateMatrixWorld(true); if (s.object.matrixWorld.elements.some((e) => !Number.isFinite(e))) bad.push(`${where}: ${s.id} is drawn nowhere`); }
  if (bones.some((b) => !Number.isFinite(b.quaternion.x + b.position.x + b.scale.x))) bad.push(`${where}: a bone of his`);
  if (!Number.isFinite(g.body.x + g.body.y + g.body.z)) bad.push(`${where}: where he stands`);
  for (const b of g.level.blockers) if (!Number.isFinite(b.x0 + b.x1 + b.z0 + b.z1 + b.y0 + b.y1 + (b.round ?? 0))) bad.push(`${where}: a blocker`);
};
const blockersAtStart = g.level.blockers.length;

// Everything trained, so that nothing here is refused: a thing holds until let go, a slime 60 s, a boar 24 s.
gift.forget(); gift.clear(); gift.train({ reach: 6, hold: 10, count: 6 });
go(0.3);
const thing = (id) => G.things.find((t) => t.id === id);
/** Make it this size and wait for the pop. Asked again whenever its hold has run out. */
const size = (id, to) => {
  if (gift.sizeOf(id) !== to) { H.sizeables.ask(id, to); go(0.6); }
  return thing(id);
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

const usable = g.level.usables.find((u) => u.label === 'log' && u.object);
const logId = G.things.find((t) => t.id.startsWith('log '))?.id;
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const palm = (s) => bone(`${s}Hand`).getWorldPosition(V()).lerp(bone(`${s}HandMiddle1`).getWorldPosition(V()), 0.6);
const spot = { x: usable?.x, z: usable?.z };
const lay = (yaw) => { g.useThings('log')[0].place(spot.x, spot.z, yaw); go(0.1); };

// ----- 1. The log: its weight, taking it, walking with it -----
if (does('log')) {
  if (!usable || !logId) out.log = 'no log lies here: run with ?trials';
  else {
    out.log = {};
    for (const s of SIZES) {
      gift.clear(); go(0.4);
      lay(0);
      g.teleport(spot.x - 0.25, 0, spot.z - 1.5); go(0.4);
      const t = size(logId, s);
      const mass = t.mass;
      const o = { scale: r(t.scale), kg: r(mass), usableSays: usable.mass === undefined ? 'nothing (its kind: 8)' : r(usable.mass), effort: r(mass / (30 * (mass > 4 ? 1 : 0.55))), hands: mass > 4 ? 2 : 1 };
      tap('KeyE');
      // (E with the log not offered goes to whatever else is near, the notice: that is not the log taken.)
      o.offered = g.task?.usable === usable;
      if (!o.offered) { o.EwentTo = g.task ? `${g.task.usable.label} (${g.task.action})` : 'nothing'; go(4); }
      else {
        o.taking = { clip: g.task.clip ?? 'none (a computed lift)', baked: !!g.task.baked };
        let time = 0;
        while (time < 9 && !g.carried) { go(1 / 60); time += 1 / 60; if (!g.task && time > 0.5) break; }
        o.taken = !!g.carried;
        o.secondsToTaken = g.carried ? r(time) : null;
        while (g.task && time < 12) { go(1 / 60); time += 1 / 60; }
        o.secondsToFree = r(time);
      }
      if (g.carried) {
        go(1);
        // The palms on its ends: each palm's distance from the nearer end face's middle, standing with it.
        const obj = usable.object;
        obj.updateWorldMatrix(true, false);
        const c = obj.getWorldPosition(V());
        const ax = V(1, 0, 0).transformDirection(obj.matrixWorld);
        const half = 0.33 * t.scale;
        o.palmFromEndCm = ['Left', 'Right'].map((side) => { const p = palm(side); return r(Math.min(p.distanceTo(c.clone().addScaledVector(ax, half)), p.distanceTo(c.clone().addScaledVector(ax, -half))) * 100, 1); });
        // Walking, then running, with it: metres a second over the last second of two.
        const pace = (keys) => { send('KeyW', true); if (keys) send('ShiftLeft', true); go(1); const a = { x: g.body.x, z: g.body.z }; go(1); const v = Math.hypot(g.body.x - a.x, g.body.z - a.z); send('KeyW', false); if (keys) send('ShiftLeft', false); go(0.6); return r(v); };
        o.withIt = { W: pace(false), 'W+Shift': pace(true) };
        o.leanAsk = r(0.035 + 0.1 * o.effort, 3);
        tap('KeyE');
        let time = 0;
        while (g.carried && time < 8) { go(1 / 60); time += 1 / 60; }
        o.secondsToSetDown = r(time);
        go(1);
      }
      sound(`log ${s}`);
      out.log[s] = o;
    }
    // A small log in his arms, and its hold let go: it is a log of 8 kg again where it is.
    gift.clear(); go(0.4); lay(0);
    g.teleport(spot.x - 0.25, 0, spot.z - 1.5); go(0.4);
    size(logId, 'small'); tap('KeyE');
    { let time = 0; while (time < 9 && !g.carried) { go(1 / 60); time += 1 / 60; } }
    const inArms = { takenSmall: !!g.carried };
    if (g.carried) {
      go(0.8);
      const hands = ['Left', 'Right'].map((side) => bone(`${side}Hand`));
      let [h1, h2, jolt] = [null, null, 0];
      gift.release(logId);
      for (let f = 0; f < 90; f++) {
        go(1 / 60);
        const h = hands.map((b) => b.getWorldPosition(V()));
        if (h2) h.forEach((p, i) => { jolt = Math.max(jolt, p.clone().add(h2[i]).addScaledVector(h1[i], -2).length() * 100); });
        [h2, h1] = [h1, h];
      }
      Object.assign(inArms, { stillInArms: !!g.carried, scale: r(thing(logId)?.scale ?? usable.object.scale.x), usableSays: usable.mass === undefined ? 'nothing (its kind: 8)' : r(usable.mass), worstHandJoltCm: r(jolt, 1) });
      tap('KeyE'); { let time = 0; while (g.carried && time < 8) { go(1 / 60); time += 1 / 60; } }
      inArms.setDown = !g.carried;
      go(1);
    }
    sound('log in arms');
    out.log.normalAgainInHisArms = inArms;
  }
}

// ----- 2. In the way: a log lying across his way, walked straight at -----
if (does('way')) {
  if (!usable || !logId) out.way = 'no log lies here: run with ?trials';
  else {
    out.way = {};
    // Its own x across the way he walks: turned from how it lies when laid with no turn.
    lay(0);
    const lying = V(1, 0, 0).transformDirection(usable.object.matrixWorld);
    const across = Math.atan2(-way.x, -way.z) - Math.atan2(-lying.z, lying.x);
    for (const s of SIZES) {
      gift.clear(); go(0.4);
      lay(across);
      g.teleport(spot.x - way.x * 2.2, 0, spot.z - way.z * 2.2); g.setCamera(...CAM); go(0.3);
      const t = size(logId, s);
      const before = g.level.blockers.length;
      const parts = g.level.blockers.slice(blockersAtStart);
      const ax = V(1, 0, 0).transformDirection(usable.object.matrixWorld);
      let furthest = -Infinity;
      send('KeyW', true);
      for (let f = 0; f < 60 * 2.5; f++) { go(1 / 60); furthest = Math.max(furthest, (g.body.x - spot.x) * way.x + (g.body.z - spot.z) * way.z); }
      send('KeyW', false); go(0.4);
      out.way[s] = {
        height: r(t.height), blockers: t.blockers, inLevel: before - blockersAtStart,
        each: parts.length ? { round: r(parts[0].round), top: r(parts[0].y1 - parts[0].y0), spanAlongIt: r(Math.hypot(parts[parts.length - 1].x0 - parts[0].x0, parts[parts.length - 1].z0 - parts[0].z0) + 2 * parts[0].round) } : null,
        liesAcross: Math.abs(ax.x * way.x + ax.z * way.z) < 0.2,
        furthestPastItsMiddle: r(furthest),
        gotPast: furthest > 0.5,
      };
      if (s === 'big' && Q.has('pics')) await shot('size_log_in_the_way');
      sound(`way ${s}`);
    }
    gift.clear(); go(0.4); lay(0);
    // A turnip and a pebble made big: which is in the way.
    for (const kind of ['pebble', 'turnip']) {
      const id = G.things.find((t) => t.id.startsWith(kind)).id;
      const t = size(id, 'big');
      out.way[`big ${kind}`] = { height: r(t.height), radius: r(t.radius), blockers: t.blockers };
    }
    gift.clear(); go(0.4);
    out.way.blockersLeftOver = g.level.blockers.length - blockersAtStart;
  }
}

// ----- 3. Creatures with no mind: their own update alone, the game not stepped -----
const herdOf = { slime: g.slimes, boar: g.boars, rabbit: g.rabbits };
const oneOf = (kind) => {
  const list = herdOf[kind]?.list ?? [];
  // (The one made at scale 1, awake.)
  return list.find((c) => Math.abs(c.scale - 1) < 0.001 && c.act !== 'sleep') ?? list[0] ?? null;
};
const idOf = (one) => G.things.filter((t) => t.living).sort((a, b) => Math.hypot(a.x - one.body.x, a.z - one.body.z) - Math.hypot(b.x - one.body.x, b.z - one.body.z))[0]?.id;
const ACT = { slime: 'hop', boar: 'trot', rabbit: 'hop' };
if (does('creatures')) {
  out.creatures = {};
  g.teleport(home.x, 0, home.z + 30); go(0.3); // (he is out of their way)
  for (const kind of ['slime', 'boar', 'rabbit']) {
    const one = oneOf(kind);
    if (!one) { out.creatures[kind] = 'none about'; continue; }
    const id = idOf(one);
    const at = { x: one.body.x, z: one.body.z, yaw: one.yaw };
    const o = {};
    for (const s of SIZES) {
      gift.clear(); go(0.3);
      size(id, s);
      one.placeAt(at.x, at.z, at.yaw); one.play('idle');
      for (let f = 0; f < 60; f++) one.update(1 / 60, g.level); // (it finds its feet)
      const c = { sized: one.sized, ownScale: r(one.scale), bodyRadius: r(one.body.radius), bodyHeight: r(one.body.height), kg: r(thing(id).mass, 1) };
      // Getting about for three seconds.
      // (A foot that is down in two frames running: how far it went between them, as drawn. The mean of all such, and the worst.)
      let [worst, sum, n, went, was, fastest, starts] = [0, 0, 0, 0, null, 0, 0];
      const start = { x: one.body.x, z: one.body.z };
      for (let f = 0; f < 180; f++) {
        if (one.act === 'idle') { one.play(ACT[kind]); starts++; }
        one.heading = at.yaw;
        const [px, pz] = [one.body.x, one.body.z];
        one.update(1 / 60, g.level);
        fastest = Math.max(fastest, Math.hypot(one.body.x - px, one.body.z - pz) * 60);
        const now = one.contacts();
        if (was) now.forEach((p, i) => { if (p.down && was[i]?.down) { const d = Math.hypot(p.at.x - was[i].at.x, p.at.z - was[i].at.z) * 60; worst = Math.max(worst, d); sum += d; n++; } });
        was = now.map((p) => ({ down: p.down, at: p.at.clone() }));
        if (!Number.isFinite(one.body.x + one.body.z + one.air)) bad.push(`${kind} ${s}: getting about`);
      }
      went = Math.hypot(one.body.x - start.x, one.body.z - start.z);
      c[`${ACT[kind]}3s`] = { metres: r(went), bodyLengths: r(went / (2 * one.body.radius), 1), begun: starts, fastestMetresPerS: r(fastest), footSlideCmPerS: { mean: r((sum / Math.max(1, n)) * 100, 1), worst: r(worst * 100, 0) } };
      // Struck with the axe (strength 1.25), from standing: how far it is sent.
      // (From rest: a rabbit struck in a bound goes on along its arc, and is another matter.)
      one.placeAt(at.x, at.z, at.yaw); one.play('idle');
      for (let f = 0, still = 0; f < 240 && still < 20; f++) {
        const [px, pz] = [one.body.x, one.body.z];
        one.update(1 / 60, g.level);
        still = Math.hypot(one.body.x - px, one.body.z - pz) < 1e-5 && one.air < 1e-4 && one.act === 'idle' ? still + 1 : 0;
      }
      const [sx, sz] = [one.body.x, one.body.z];
      one.struck(Math.sin(at.yaw + 2), Math.cos(at.yaw + 2), 1.25);
      let high = 0;
      for (let f = 0; f < 120; f++) { one.update(1 / 60, g.level); high = Math.max(high, one.air); if (!Number.isFinite(one.body.x + one.body.z + one.air)) bad.push(`${kind} ${s}: struck`); }
      c.struck = { sentMetres: r(Math.hypot(one.body.x - sx, one.body.z - sz)), offTheGround: r(high) };
      one.placeAt(at.x, at.z, at.yaw); one.play('idle');
      sound(`${kind} ${s}`);
      o[s] = c;
    }
    out.creatures[kind] = o;
  }
  gift.clear(); go(0.4);
}

// ----- 4. Blows: struck, and he stands: what each blow takes -----
if (does('blows')) {
  out.blows = {};
  const b = g.body;
  const open = (one, x, z) => {
    const [ax, az, dx, dz] = [one.body.x, one.body.z, x - one.body.x, z - one.body.z];
    return g.level.trees.every((t) => { const k = Math.max(0, Math.min(1, ((t.x - ax) * dx + (t.z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(ax + dx * k - t.x, az + dz * k - t.z) > t.radius + 0.7; });
  };
  const place = (one, far) => {
    for (const side of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, Math.PI]) {
      const yaw = one.yaw + side;
      const [x, z] = [one.body.x + Math.sin(yaw) * far, one.body.z + Math.cos(yaw) * far];
      if (!open(one, x, z)) continue;
      g.teleport(x, 0, z);
      one.yaw = one.heading = yaw;
      return;
    }
  };
  for (const kind of ['slime', 'boar']) {
    const one = oneOf(kind);
    const herd = herdOf[kind];
    if (!one) { out.blows[kind] = 'none about'; continue; }
    const id = idOf(one);
    const o = {};
    for (const s of SIZES) {
      gift.clear(); go(0.3);
      g.combat.health = 100;
      { let t = 0; while (g.combat.down && t < 8) { go(1 / 30); t += 1 / 30; } }
      place(one, kind === 'boar' ? 3 : 1.3);
      go(0.2);
      size(id, s);
      const [dx, dz] = [one.body.x - b.x, one.body.z - b.z];
      const far = Math.hypot(dx, dz) || 1;
      herd.strike(one, { x: dx / far, y: dz / far }, 0.01); // (enough to anger it, and not to move it)
      const blows = [];
      let [last, downs, wasDown] = [g.combat.health, 0, false];
      for (let t = 0; t < 16 && blows.length < 2; t += 1 / 30) {
        if (gift.sizeOf(id) !== s) H.sizeables.ask(id, s); // (its hold ran out: it resists)
        g.combat.health = 100; // (each blow on a whole man: he is not to faint here)
        last = 100;
        go(1 / 30);
        if (g.combat.health < last - 0.01) blows.push({ at: r(t, 1), took: r(last - g.combat.health, 1), act: one.act });
        if (g.combat.down && !wasDown) downs++;
        wasDown = g.combat.down;
      }
      o[s] = { sized: one.sized, blows, thrownDown: downs };
      sound(`blows ${kind} ${s}`);
    }
    out.blows[kind] = o;
  }
  gift.clear(); g.combat.health = 100; go(0.4);
  { let t = 0; while (g.combat.down && t < 8) { go(1 / 30); t += 1 / 30; } }
}

// ----- 5. A rabbit made small: how much of it there is to see -----
{
  const one = oneOf('rabbit');
  if (!one) out.rabbit = 'none about';
  else {
    const id = idOf(one);
    const fov = (g.camera.fov * Math.PI) / 180;
    out.rabbit = {};
    for (const s of SIZES) {
      gift.clear(); go(0.3);
      const t = size(id, s);
      out.rabbit[s] = { tallMetres: r(t.height), bodyRadius: r(t.radius), linesOf1080From6m: r((t.height / (2 * 6 * Math.tan(fov / 2))) * 1080, 0), strikeMeetsItWithin: r(0.95 + t.radius) };
    }
    gift.clear(); go(0.3);
  }
}

// ----- 6. A turnip -----
{
  const id = G.things.find((t) => t.id.startsWith('turnip')).id;
  out.turnip = { eaten: 'nobody eats a turnip yet: it is not a thing of the level, only something to size' };
  for (const s of SIZES) { gift.clear(); go(0.3); const t = size(id, s); out.turnip[s] = { kg: r(t.mass, 3), tall: r(t.height) }; }
}

// ----- The end: everything as it was -----
gift.clear(); go(0.5);
out.normalAgain = {
  everyScaleOne: G.things.every((t) => t.scale === 1),
  creaturesSizedOne: ['slime', 'boar', 'rabbit'].flatMap((k) => herdOf[k]?.list ?? []).every((c) => c.sized === 1),
  usablesSayNoMass: g.level.usables.every((u) => u.mass === undefined && u.scale === undefined),
  blockersLeftOver: g.level.blockers.length - blockersAtStart,
};
if (kept === null) localStorage.removeItem('spire.gift.v1'); else localStorage.setItem('spire.gift.v1', kept);
sound('end');
out.notANumber = bad.length ? bad : 'none';
return out;
