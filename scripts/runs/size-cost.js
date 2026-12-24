// npm run play -- "?fair&blind&cost" run=scripts/runs/size-cost.js size=160x100
// What the gift of size costs the processor each frame (docs/size-gift.md, "The cost of the gift unused"): the time
// spent in the `update` of each of its features (features.ts `featureCost`, counted only under `?cost`), in
// microseconds a frame, over `&frames=` frames (1200) of standing still, in six states:
//   unused        untrained, at home, nothing sized
//   reach6        REACH 6 at home, nothing sized (the land, the room and the house are all aimed at from here on)
//   woods         REACH 6 among the trees, facing one
//   room          REACH 6 beside two stools built small and grown
//   held          REACH 6 with a pebble, a log, a boulder and a tree held big
//   houseCarried  REACH 6 with the house folded up and its outline ahead of him
// and how many things the aim looked at in a frame (`aimLooked`), how many the gift set the size of (`sized`), and
// how often the house was asked whether it fits (`fitsAsked`, a second). A page's clock is coarse, so the same run
// differs by some 2 microseconds from one go to the next. What was kept in this browser is put back at the end.
g.features.journey?.quiet();
const Q = new URLSearchParams(location.search);
if (!Q.has('cost')) throw new Error('add &cost to the switches: the features are timed only then');
const { featureCost } = await import('/src/game/features.ts');
const { PLACE_KEY } = await import('/src/game/home/house.ts');
const G = g.features.sizeGift, H = g.features.houseGift, B = g.features.smallBuild, L = g.features.landGift, R = g.features.roomGift;
const gift = g.features.gift.gift, S = g.features.gift.sizeables;
const KEYS = ['spire.gift.v1', 'spire.journey.v1', PLACE_KEY, 'spire.smallbuilds.v1'];
const kept = KEYS.map((k) => localStorage.getItem(k));
const FRAMES = Number(Q.get('frames')) || 1200;
const MINE = ['gift', 'sizeGift', 'smallBuild', 'landGift', 'houseGift', 'roomGift', 'journey'];
const r = (n, p = 1) => Math.round(n * 10 ** p) / 10 ** p;
const send = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const pass = (seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) g.step(1 / 60, false); };
const keys = (code, seconds) => { send(code, true); pass(seconds); send(code, false); };
const tap = (code) => { send(code, true); g.step(1 / 60, false); send(code, false); };
while (!g.house.loaded) go(0.2);
go(0.5);
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};
const wayAt = (yaw) => {
  g.teleport(g.level.spawn.x, 0, g.level.spawn.z + 9); g.setCamera(yaw, 0.3); pass(0.3);
  const a = { x: g.body.x, z: g.body.z };
  keys('KeyW', 0.5); pass(0.4);
  return Math.atan2(g.body.x - a.x, g.body.z - a.z);
};
const [a0, a1] = [wayAt(0), wayAt(0.5)];
const turnsWith = Math.sign(Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0))) || 1;
const face = (dx, dz) => {
  const far = Math.hypot(dx, dz) || 1;
  for (let i = 0; i < 10; i++) {
    const f = H.state().facing;
    if ((f.x * dx + f.z * dz) / far > 0.985) break;
    g.setCamera(turnsWith * (Math.atan2(dx, dz) - a0), 0.3); keys('KeyW', 0.1); pass(0.25);
  }
};
const standBy = (id, gap = 0.8) => {
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    const t = G.things.find((o) => o.id === id);
    if (!t) return false;
    const far = t.radius + g.body.radius + gap;
    g.teleport(t.x + dx * far, 0, t.z + dz * far); pass(0.1);
    face(t.x - g.body.x, t.z - g.body.z);
    if (G.aimed?.id === id) return true;
  }
  return false;
};

const out = { frames: FRAMES, microsecondsAFrame: {} };
const measure = (name, more = () => ({})) => {
  pass(0.5);
  for (const c of featureCost.values()) c.ms = c.frames = 0;
  const counts0 = { ...(G.counts?.() ?? {}), sized: S.sized ?? 0, fits: H.state().fitsAsked ?? 0 };
  const from = performance.now();
  for (let i = 0; i < FRAMES; i++) g.step(1 / 60, false);
  const whole = performance.now() - from;
  const row = {};
  let sum = 0;
  for (const n of MINE) {
    const c = featureCost.get(n);
    if (!c) continue;
    row[n] = r((c.ms / FRAMES) * 1000);
    sum += c.ms;
  }
  let all = 0;
  for (const c of featureCost.values()) all += c.ms;
  const counts1 = { ...(G.counts?.() ?? {}), sized: S.sized ?? 0, fits: H.state().fitsAsked ?? 0 };
  out.microsecondsAFrame[name] = {
    ...row,
    theGift: r((sum / FRAMES) * 1000),
    everyFeature: r((all / FRAMES) * 1000),
    wholeFrame: r((whole / FRAMES) * 1000),
    offered: G.things.length,
    aimed: G.aimed?.id ?? null,
    aimLookedAFrame: counts1.looked === undefined ? 'not counted' : r((counts1.looked - counts0.looked) / FRAMES),
    sizedAFrame: S.sized === undefined ? 'not counted' : r((counts1.sized - counts0.sized) / FRAMES),
    fitsAskedASecond: H.state().fitsAsked === undefined ? 'not counted' : r(((counts1.fits - counts0.fits) / FRAMES) * 60),
    ...more(),
  };
};

// ----- 1. Unused, untrained, at home -----
gift.forget(); gift.clear();
g.teleport(g.level.spawn.x, 0, g.level.spawn.z); pass(0.3);
measure('unused');

// ----- 2. REACH 6 at home, nothing sized -----
gift.train({ reach: 6, hold: 10, count: 6 });
measure('reach6');

// ----- 3. Among the trees, facing one -----
{
  const tree = L.nearest('tree', g.level.spawn.x + 14, g.level.spawn.z + 14);
  out.treeAimedAt = standBy(tree.id, 0.9);
  measure('woods');
}

// ----- 4. Beside two stools built small and grown -----
{
  const site = { x: g.level.spawn.x + 1, z: g.level.spawn.z + 12 };
  const ids = [];
  for (const dx of [0, 1.7]) {
    const had = B.things.map((t) => t.id);
    B.layPlan('stool', site.x + dx, site.z);
    g.teleport(site.x + dx, 0, site.z + 1.0); pass(0.1); face(0, -1);
    tap('KeyC');
    let t = 0;
    while (t < 8 && (B.state().building || !B.things.some((o) => !had.includes(o.id)))) { g.step(1 / 60, false); t += 1 / 60; }
    pass(0.3);
    const id = B.things.find((o) => !had.includes(o.id))?.id;
    if (id && standBy(id, 0.7)) { tap('KeyX'); pass(0.6); }
    ids.push(id);
  }
  g.teleport(site.x + 0.85, 0, site.z + 1.3); pass(0.1); face(0, -1);
  measure('room', () => ({ stoolsGrown: B.things.filter((o) => o.set).length, room: R.state().near.length }));
}

// ----- 5. Four things held big -----
{
  const want = [G.things.find((o) => o.klass === 'pebble'), G.things.find((o) => o.id.startsWith('log') || o.id.startsWith('stick') || o.id.startsWith('turnip')), L.nearest('boulder', g.body.x, g.body.z), L.nearest('tree', g.body.x, g.body.z)];
  const held = [];
  for (const t of want) {
    if (!t) continue;
    const answer = S.ask(t.id, 'big');
    held.push(`${t.id}: ${answer?.kind}`);
  }
  const b = want[2];
  g.teleport(b.x + 4, 0, b.z + 4); pass(0.6);
  measure('held', () => ({ held, heldNow: gift.held.length }));
  gift.release(); pass(0.6);
}

// ----- 6. The house folded up, its outline ahead -----
{
  const p = { x: g.level.spawn.x, z: g.level.spawn.z };
  out.houseAimedAt = standBy('house', 1.2);
  tap('KeyZ'); pass(1.6);
  const spot = H.find(18);
  if (spot) { g.teleport(spot.x - 0.35, 0, spot.z + 5); pass(0.2); face(0, -1); }
  measure('houseCarried', () => ({ house: H.state().state, outline: !!H.state().outline, fits: H.ahead().ok }));
  // (Set down where it was, so that nothing of the run is left.)
  if (H.state().state === 'folded') {
    g.teleport(p.x, 0, p.z); pass(0.2);
    const home = H.state().from;
    // (Its ground's near edge is laid a metre before him: from here its middle comes within the 0.9 m that snaps it home.)
    g.teleport(home.x - 0.35, 0, home.z + 4.0); pass(0.2); face(0, -1);
    tap('KeyX'); pass(1.8);
    out.houseBack = { state: H.state().state, at: H.state().at };
  }
}

B.forget?.();
KEYS.forEach((k, i) => (kept[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, kept[i])));
return out;
