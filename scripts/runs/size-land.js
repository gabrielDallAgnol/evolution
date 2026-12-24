// npm run play -- "?fair&blind" run=scripts/runs/size-land.js size=160x100
// Parts of the land under the gift of size (docs/size-gift.md, "Parts of the land"): boulders, standing trees and
// fruit bushes, each at the three sizes, in the real game.
// 1. shown    the land is aimed at only from REACH 3: the ring under a boulder at REACH 0, 3 and 4, and the answers.
// 2. holds    how long a change of the land holds beside a loose thing's, at HOLD 0, 5 and 8.
// 3. boulder  its solid part, whether W held at it gets him past, and how far the camera stands with it between.
// 4. tree     three oaks alike, one small, one as planted, one big: strokes of the axe to fell it, timbers, logs
//             and sticks it gives, what stops a body at it, and what the gift holds after it has fallen.
//             Then a tree cut part of the way big, let go, and finished at its own size.
// 4b. player with the axe in his hand, walked up to a small oak, one as planted and a big one, and the attack key.
// 5. bush     its fruit as planted, big (all ripe at once, once a day) and small (one in three): how many, how
//             high they hang, how big, and how many are within his reach and a rabbit's.
// 6. animals  every bush small for a minute and big for a minute with the animals about: what they ate, no error.
// 7. unused   everything let go: the level's blockers and every thing of the land exactly as before.
// `&only=shown,holds,boulder,tree,player,bush,animals` runs some. `&frame` counts what one frame draws with nothing changed
// and with a tree, a boulder and a bush big in the picture (it draws four frames: slow with no graphics chip).
// `&pics` with `size=640x400` takes pictures (scratch/shots/land_*.jpg). It ends with `faults` and `notANumber`,
// which must both be `none`. What was trained in this browser is put back at the end.
g.features.journey?.quiet(); // (no card of the journey: it holds the picture still for over a second, and these are timed)
const Q = new URLSearchParams(location.search);
const only = Q.get('only')?.split(',');
const does = (part) => !only || only.includes(part);
const THREE = await import('/scripts/runs/three.js');
const { holdSeconds, HOLD_SHARE } = await import('/src/game/gift/sizing.ts');
const { woodOf } = await import('/src/game/home/woodcutting.ts');
const G = g.features.sizeGift, H = g.features.gift, L = g.features.landGift;
if (!G || !H || !L) throw new Error('the gift or its land is not in this game');
const gift = H.gift;
const r = (n, p = 3) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : n);
const kept = localStorage.getItem('spire.gift.v1');
const out = {}, faults = [], bad = [];
const must = (fine, what) => { if (!fine) faults.push(what); return fine; };
const SIZES = ['small', 'normal', 'big'];
const bones = [];
g.heroModel.traverse((o) => { if (o.isBone) bones.push(o); });
const sound = (where) => {
  for (const t of L.things) if (!Number.isFinite(t.scale + t.x + t.z + t.radius + t.stops)) bad.push(`${where}: ${t.id}`);
  for (const b of g.level.blockers) if (!Number.isFinite(b.x0 + b.x1 + b.z0 + b.z1 + b.y0 + b.y1 + (b.round ?? 0))) { bad.push(`${where}: a blocker`); break; }
  for (const f of g.food?.fruits ?? []) if (!Number.isFinite(f.at.x + f.at.y + f.at.z + f.ripe)) { bad.push(`${where}: a fruit`); break; }
  for (const o of g.level.cameraSolids) if (o.matrixWorld.elements.some((e) => !Number.isFinite(e))) { bad.push(`${where}: a camera solid`); break; }
  if (bones.some((b) => !Number.isFinite(b.quaternion.x + b.position.x + b.scale.x))) bad.push(`${where}: a bone of his`);
  if (!Number.isFinite(g.body.x + g.body.y + g.body.z + gift.training.reach + gift.training.hold + gift.training.count)) bad.push(`${where}: him or his training`);
};
/** Ask the gift for a size and let the pop finish. */
const size = (id, s, wait = 0.5) => {
  const asked = s === 'normal' ? (gift.release(id), { kind: 'released' }) : H.sizeables.ask(id, s);
  go(wait);
  return asked;
};
const clear = () => { gift.clear(); go(0.1); for (const s of H.sizeables.list) if (s.scale !== 1 && s.klass === 'land') s.setScale(1); go(0.1); };
/** Every part of the land as it is: its size, its solid part (the level's own blocker for it) and whether it stops the camera. */
const snapshot = () => new Map(L.things.map((t) => [t.id, JSON.stringify([t.scale, t.radius, t.stops, t.camera, L.of(t.id).blocker ?? null, L.of(t.id).scale ?? null])]));
const blockersOf = (things) => JSON.stringify(things.map((t) => L.of(t.id).blocker));
/** Room round a place: metres to the nearest other blocker's middle. */
const room = (x, z, but) => Math.min(...g.level.blockers.filter((b) => b !== but).map((b) => Math.hypot((b.x0 + b.x1) / 2 - x, (b.z0 + b.z1) / 2 - z) - (b.round ?? Math.max(b.x1 - b.x0, b.z1 - b.z0) / 2)));
const home = g.level.spawn;
gift.clear();
go(0.3);
const before = snapshot();

// Which way W takes him with the camera as it is set here: found by walking.
const CAM = [0.6, 0.3];
g.teleport(home.x, 0, home.z + 8); g.setCamera(...CAM); go(0.3);
const from = { x: g.body.x, z: g.body.z };
hold('KeyW', 0.5);
hold('KeyW', 0.6);
const from2 = { x: g.body.x, z: g.body.z };
hold('KeyW', 1.5);
const way = { x: g.body.x - from2.x, z: g.body.z - from2.z };
{ const len = Math.hypot(way.x, way.z); way.x /= len; way.z /= len; }
go(0.5);
void from;

const boulders = L.things.filter((t) => t.kind === 'boulder');
const trees = L.things.filter((t) => t.kind === 'tree');
const bushes = L.things.filter((t) => t.kind === 'bush');
out.offered = { boulders: boulders.length, trees: trees.length, bushes: bushes.length, shownFromReach: L.state().shownFrom };
// A boulder with room round it that is stepped over when small (one that lay under 0.75 m high).
const boulder = boulders.map((b) => ({ ...b, room: room(b.x, b.z, L.of(b.id).blocker) })).filter((b) => b.stops * 0.4 < 0.3 && Math.hypot(b.x - home.x, b.z - home.z) < 45).sort((a, b) => b.room - a.room)[0];

// ----- 1. Shown only from REACH 3 -----
if (does('shown') && boulder) {
  out.shown = {};
  for (const reach of [0, 3, 4]) {
    gift.clear(); gift.train({ reach, hold: 5, count: 3 }); go(0.2);
    g.teleport(boulder.x - way.x * (boulder.radius + 1.6), 0, boulder.z - way.z * (boulder.radius + 1.6));
    g.setCamera(...CAM); g.step(1 / 60, false);
    hold('KeyW', 0.2); go(0.3);
    const aimed = G.aimed;
    const ring = G.state().ring;
    const asked = aimed?.id === boulder.id ? G.press('grow') : null;
    go(0.2);
    out.shown[`reach ${reach}`] = { aimedAt: aimed?.id ?? 'nothing of the land', past: aimed?.past, ring: ring ? `#${ring.colour.toString(16)}, ${r(ring.radius, 2)} m` : 'none', X: asked ? `${asked.kind}, holds ${r(asked.holds, 2)} s, he staggers ${asked.stagger} s` : 'nothing asked' };
    if (reach === 0) must(aimed?.id !== boulder.id && !L.state().shown, 'the land is aimed at with REACH 0');
    if (reach === 3) must(asked?.kind === 'overreach', `a boulder at REACH 3 was ${asked?.kind}, not an overreach`);
    if (reach === 4) must(asked?.kind === 'done', `a boulder at REACH 4 was ${asked?.kind}, not done`);
    go(6);
  }
  out.shown.words = G.state().told.filter((t) => t.id === boulder.id).map((t) => t.word).join(', ');
  sound('shown');
}

// ----- 2. Holds -----
if (does('holds')) {
  out.holds = { share: HOLD_SHARE.land };
  for (const hold of [0, 5, 8, 10]) {
    gift.clear(); gift.train({ reach: 4, hold, count: 3 }); go(0.1);
    const a = H.sizeables.ask(boulders[0].id, 'big');
    out.holds[`HOLD ${hold}`] = { aLooseThing: r(holdSeconds(hold), 1), theLand: r(a.holds, 1) };
    must(hold === 10 ? a.holds === Infinity : Math.abs(a.holds - holdSeconds(hold) / 3) < 1e-6, `the land's hold at HOLD ${hold} is ${a.holds}`);
  }
  clear();
}

// From here on: REACH 4, and a hold that lasts until he lets go, so that nothing snaps back in the middle of a measure.
gift.clear(); gift.train({ reach: 4, hold: 10, count: 6 }); go(0.2);

// ----- 3. A boulder -----
if (does('boulder') && boulder) {
  out.boulder = { id: boulder.id, lay: `${r(boulder.radius * 2, 2)} m across, ${r(boulder.stops, 2)} m high`, roomRound: r(boulder.room, 2) };
  const blocker = L.of(boulder.id).blocker;
  for (const s of SIZES) {
    clear();
    g.teleport(boulder.x - way.x * 5, 0, boulder.z - way.z * 5); g.setCamera(...CAM); go(0.3);
    const asked = size(boulder.id, s);
    const t = L.thing(boulder.id);
    const o = { asked: asked.kind, scale: r(t.scale), across: r(t.radius * 2, 2), stopsABodyTo: r(t.stops, 2), stopsTheCamera: t.camera };
    // W held straight at it for five seconds from 3 m: the nearest he came to its middle, and where he ended along the way (over 0: past it).
    g.teleport(boulder.x - way.x * 3, 0, boulder.z - way.z * 3); g.setCamera(...CAM); go(0.3);
    let nearest = Infinity;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'KeyW' }));
    for (let i = 0; i < 300; i++) { g.step(1 / 60, false); nearest = Math.min(nearest, Math.hypot(g.body.x - boulder.x, g.body.z - boulder.z)); }
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'KeyW' }));
    go(0.3);
    const along = (g.body.x - boulder.x) * way.x + (g.body.z - boulder.z) * way.z;
    o.walkedAtIt = `came within ${r(nearest, 2)} m of its middle, ended ${r(Math.abs(along), 2)} m ${along > 0 ? 'past' : 'short of'} it`;
    o.walkedOverIt = nearest < 0.2;
    o.keptOutTo = r(nearest, 2);
    out.boulder[s] = o;
    sound(`boulder ${s}`);
    if (Q.has('pics') && s !== 'normal') { g.teleport(boulder.x - 3.2, 0, boulder.z); g.setCamera(-Math.PI / 2, 0.2, 5); go(0.3); await shot(`land_boulder_${s}`); }
  }
  must(out.boulder.small.stopsABodyTo === 0 && out.boulder.small.walkedOverIt, 'a small boulder is still in his way');
  must(!out.boulder.normal.walkedOverIt && !out.boulder.big.walkedOverIt, 'he walked through a boulder');
  must(out.boulder.big.keptOutTo > out.boulder.normal.keptOutTo + 0.4, 'a big boulder keeps him out no further than it did');
  clear();
  must(JSON.stringify(blocker) === JSON.stringify(L.of(boulder.id).blocker) && L.thing(boulder.id).scale === 1, 'the boulder is not as it lay');

  // The camera, with a thing between it and him: he stands 0.6 m from its edge, the camera level behind it, 5.2 m off.
  // The largest boulder (one that is over his head when big), and a tree.
  const behind = (thing, yaw, pitch) => {
    const t = L.thing(thing.id);
    const d = t.radius * (thing.kind === 'tree' ? 1.6 : 1) + 0.6 + 0.35;
    g.teleport(thing.x - Math.sin(yaw) * d, 0, thing.z - Math.cos(yaw) * d); g.setCamera(yaw, pitch); go(0.8);
    const head = new THREE.Vector3(g.body.x, g.body.y + 1.35, g.body.z);
    const beyond = (g.camera.position.x - thing.x) * Math.sin(yaw) + (g.camera.position.z - thing.z) * Math.cos(yaw);
    return { stopsTheCamera: t.camera, cameraFromHim: r(g.camera.position.distanceTo(head), 2), camera: `${r(Math.abs(beyond), 2)} m ${beyond > 0 ? 'beyond its middle (it is between them)' : 'on his side of its middle'}`, onHisSide: beyond < 0 };
  };
  const largest = boulders.map((b) => ({ ...b, room: room(b.x, b.z, L.of(b.id).blocker) })).filter((b) => b.room > 2.2).sort((a, b) => b.stops - a.stops)[0];
  const oak = trees.map((t) => ({ ...t, room: room(t.x, t.z, L.of(t.id).blocker), far: Math.hypot(t.x - home.x, t.z - home.z) })).filter((t) => t.room > 3 && t.far < 40).sort((a, b) => b.radius - a.radius)[0];
  out.camera = {};
  for (const thing of [largest, oak]) {
    const o = { id: thing.id, lay: `${r(thing.radius * 2, 2)} m across, stops a body to ${r(thing.stops, 2)} m` };
    for (const s of ['normal', 'big']) {
      clear();
      g.teleport(thing.x - 6, 0, thing.z - 6); go(0.2);
      if (s === 'big') size(thing.id, 'big');
      o[s] = behind(thing, 0.6, 0.05);
      if (s === 'big') o.bigAndLookedAtFromAbove = behind(thing, 0.6, 0.6);
    }
    out.camera[thing.kind] = o;
    must(!o.normal.stopsTheCamera && o.big.stopsTheCamera && o.big.onHisSide && o.big.cameraFromHim < o.normal.cameraFromHim - 1, `the camera passes through a big ${thing.kind}`);
    sound(`camera ${thing.kind}`);
  }
  clear();
}

// ----- 4. Trees -----
const fellWhole = (tree, limit = 60) => {
  // Struck as the axe strikes it: from beside it, facing it, through woodcutting's own `find` and `strike`.
  const t = L.of(tree.id);
  const dir = new THREE.Vector2(1, 0);
  const o = { strokesToFell: 0 };
  const logs = () => g.level.usables.filter((u) => u.kind === 'carry' && !u.material).length;
  const sticks = () => g.level.usables.filter((u) => u.material === 'stick' || u.material === 'branch').length;
  const [logs0, sticks0] = [logs(), sticks()];
  const stand = () => ({ x: t.x - t.radius - 0.7, z: t.z });
  for (; o.strokesToFell < limit; ) {
    const hit = g.wood.find(stand().x, stand().z, dir, 'axe');
    if (!hit || hit.target.tree !== t) { o.fault = 'the axe did not find the tree'; break; }
    o.blowLandsAt = r(hit.target.height, 2);
    o.strokesToFell++;
    if (g.wood.strike(hit, 'axe', dir)) break;
    go(0.4);
  }
  go(7); // it comes down
  const trunk = g.wood.targets.find((w) => w.kind === 'trunk' && w.tree === t);
  if (!trunk) { o.fault = 'no trunk lies there'; return o; }
  o.trunk = `${r(trunk.a.distanceTo(trunk.b), 2)} m long, ${r(trunk.radius * 2, 2)} m thick`;
  const had = new Set(g.wood.targets);
  o.strokesToBreakTheTrunk = 0;
  const middle = (w) => new THREE.Vector3((w.a.x + w.b.x) / 2, w.height, (w.a.y + w.b.y) / 2);
  while (o.strokesToBreakTheTrunk < limit) { o.strokesToBreakTheTrunk++; if (g.wood.strike({ target: trunk, point: middle(trunk) }, 'axe', dir)) break; }
  go(0.5);
  const timbers = g.wood.targets.filter((w) => w.kind === 'timber' && !had.has(w));
  o.timbers = timbers.length;
  o.thickestTimber = r(Math.max(...timbers.map((w) => w.radius * 2)), 2);
  o.strokesToSplitThem = 0;
  for (const w of timbers) while (o.strokesToSplitThem < limit * 4) { o.strokesToSplitThem++; if (g.wood.strike({ target: w, point: middle(w) }, 'axe', dir)) break; }
  go(0.5);
  o.logs = logs() - logs0;
  o.sticksAndBoughs = sticks() - sticks0;
  o.strokesInAll = o.strokesToFell + o.strokesToBreakTheTrunk + o.strokesToSplitThem;
  o.strokesALog = r(o.strokesInAll / o.logs, 2);
  return o;
};
if (does('tree')) {
  // Three oaks of one kind and nearly one size, each with room, away from home.
  const oaks = trees.filter((t) => L.of(t.id).kind === 'tree_oak_a' && Math.hypot(t.x - home.x, t.z - home.z) > 14 && Math.hypot(t.x - home.x, t.z - home.z) < 40)
    .map((t) => ({ ...t, planted: L.of(t.id).scale, room: room(t.x, t.z, L.of(t.id).blocker) })).filter((t) => t.room > 2.6).sort((a, b) => Math.abs(a.planted - 1) - Math.abs(b.planted - 1)).slice(0, 4);
  out.tree = { kind: 'tree_oak_a', byTheRules: Object.fromEntries(SIZES.map((s, i) => [s, woodOf('tree_oak_a', [0.4, 1, 2.2][i])])), pine: Object.fromEntries(SIZES.map((s, i) => [s, woodOf('tree_pine_a', [0.4, 1, 2.2][i])])), birch: Object.fromEntries(SIZES.map((s, i) => [s, woodOf('tree_birch_a', [0.4, 1, 2.2][i])])) };
  if (oaks.length < 4) out.tree.fault = `only ${oaks.length} oaks with room`;
  else {
    for (const [i, s] of SIZES.entries()) {
      const tree = oaks[i];
      g.teleport(tree.x - 4, 0, tree.z - 3); go(0.2);
      const was = L.thing(tree.id);
      const asked = size(tree.id, s);
      const t = L.thing(tree.id);
      const o = { id: tree.id, plantedScale: r(tree.planted), asked: asked.kind, scale: r(t.scale), trunkAcross: r(t.radius * 2, 2), rootsStopABodyAt: r(L.of(tree.id).blocker.round, 2), stopsABodyTo: r(t.stops, 2), stopsTheCamera: t.camera, byTheRules: t.wood };
      must(Math.abs(t.radius - was.radius * [0.4, 1, 2.2][i]) < 1e-6, `a ${s} tree's trunk is ${t.radius}`);
      if (Q.has('pics') && s !== 'normal') { g.teleport(tree.x - 6, 0, tree.z); g.setCamera(-Math.PI / 2, 0.1, 9); go(0.3); await shot(`land_tree_${s}`); }
      Object.assign(o, fellWhole(tree));
      const after = L.thing(tree.id);
      o.afterItFell = { felled: after.felled, stumpStopsABodyTo: r(after.stops, 2), stumpAcross: r(after.radius * 2, 2), heldByTheGift: !!gift.changeOf(tree.id), stopsTheCamera: after.camera };
      must(!o.fault, `the ${s} tree: ${o.fault}`);
      must(o.strokesToFell === t.wood.strokes && o.timbers === t.wood.timbers && o.logs === t.wood.logs, `a ${s} tree gave ${o.strokesToFell} strokes, ${o.timbers} timbers, ${o.logs} logs; the rules say ${JSON.stringify(t.wood)}`);
      must(!gift.changeOf(tree.id), `a felled ${s} tree is still held by the gift`);
      out.tree[s] = o;
      sound(`tree ${s}`);
      go(1);
      // Let go of everything: a felled tree keeps the size it fell at.
      gift.release(); go(0.6);
      o.afterLettingGo = { stumpAcross: r(L.thing(tree.id).radius * 2, 2) };
      must(Math.abs(L.thing(tree.id).radius - after.radius) < 1e-9, `a felled ${s} tree's stump changed size when the gift let go`);
    }
    must(out.tree.small.strokesToFell < out.tree.normal.strokesToFell && out.tree.small.logs < out.tree.normal.logs, 'a small tree is not quicker and poorer');
    must(out.tree.big.logs > out.tree.normal.logs && out.tree.big.strokesToFell > out.tree.normal.strokesToFell, 'a big tree is not slower and richer');
    // Cut part of the way big, then let go: what was cut stays cut.
    const tree = oaks[3];
    const t = L.of(tree.id);
    const dir = new THREE.Vector2(1, 0);
    size(tree.id, 'big');
    const target = g.wood.targets.find((w) => w.tree === t);
    const o = { id: tree.id, blowsLeftAtFirst: target.hp };
    for (let i = 0; i < 5; i++) { g.wood.strike(g.wood.find(t.x - t.radius - 0.7, t.z, dir, 'axe'), 'axe', dir); go(0.3); }
    o.afterFiveStrokesBig = r(target.hp, 3);
    const alone = g.forest.standAlone(t);
    o.drawnAloneAt = r(alone.root.scale.x, 3);
    size(tree.id, 'normal', 0.6);
    o.letGo = { scale: L.thing(tree.id).scale, drawnAloneAt: r(alone.root.scale.x, 3), plantedScale: r(tree.planted, 3), blowsLeft: r(target.hp, 3) };
    must(Math.abs(alone.root.scale.x - tree.planted) < 1e-6, 'a struck tree let go of is not drawn at its planted size');
    let n = 0;
    while (n < 20) { n++; if (g.wood.strike(g.wood.find(t.x - t.radius - 0.7, t.z, dir, 'axe'), 'axe', dir)) break; go(0.3); }
    o.strokesMoreAtItsOwnSize = n;
    must(n === Math.ceil(o.afterFiveStrokesBig - 1e-3), `it took ${n} more strokes with ${o.afterFiveStrokesBig} blows left`);
    go(7);
    out.tree.cutPartWayBigThenLetGo = o;
    sound('tree part way');
  }
  clear();
}

// ----- 4b. As a player: the axe in his hand, walked up to a tree, the attack key -----
if (does('player')) {
  const { PLACEHOLDER_TOOLS } = await import('/src/game/hero/equipment.ts');
  const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
  const tap = (code) => { key(code, true); go(1 / 60); key(code, false); };
  g.teleport(home.x, 0, home.z + 6); go(0.3);
  g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles());
  for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { tap('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
  out.player = { inHisHand: g.equipment.held };
  const free = trees.filter((t) => !L.thing(t.id).felled && L.of(t.id).kind === 'tree_oak_b').map((t) => ({ ...t, room: room(t.x, t.z, L.of(t.id).blocker), far: Math.hypot(t.x - home.x, t.z - home.z) })).filter((t) => t.room > 2.6 && t.far > 12 && t.far < 40).sort((a, b) => a.far - b.far);
  // (An animal near him takes his strokes: each time, the oak with room that is furthest from every animal just then.)
  const animals = () => [g.slimes, g.rabbits, g.boars].flatMap((h) => (h ? [...h.list] : [])).map((c) => c.body);
  const clearOf = (t) => Math.min(99, ...animals().map((b) => Math.hypot(b.x - t.x, b.z - t.z)));
  const used = new Set();
  for (const [i, s] of SIZES.entries()) {
    const tree = free.filter((t) => !used.has(t.id)).sort((a, b) => clearOf(b) - clearOf(a))[0];
    if (!tree) { out.player[s] = 'no oak with room'; continue; }
    used.add(tree.id);
    const t = L.of(tree.id);
    const target = g.wood.targets.find((w) => w.tree === t);
    g.teleport(tree.x - way.x * 6, 0, tree.z - way.z * 6); g.setCamera(...CAM); go(0.3);
    size(tree.id, s);
    // Walked at it until it stops him, then the attack key, a press every 1.6 s, until it falls (12 presses at most).
    hold('KeyW', 6); go(0.4);
    const o = { id: tree.id, stoppedFromItsMiddle: r(Math.hypot(g.body.x - t.x, g.body.z - t.z), 2), rootsAt: r(t.blocker.round, 2), blowsLeftAtFirst: target.hp, byTheRules: woodOf(t.kind, [0.4, 1, 2.2][i]).strokes };
    let presses = 0;
    while (presses < 12 && !t.felled) { tap('KeyJ'); presses++; go(1.6); }
    o.presses = presses;
    o.nearestAnimalAfter = r(clearOf(t), 1);
    o.felled = !!t.felled;
    o.blowsLeft = r(Math.max(0, target.hp), 3);
    o.blowsLanded = r((o.blowsLeftAtFirst - target.hp) * (s === 'big' ? 4.84 : s === 'small' ? 0.16 : 1), 2);
    out.player[s] = o;
    go(s === 'big' ? 0.5 : 6);
    sound(`player ${s}`);
    if (s === 'small') must(o.felled && presses === 1, `a small oak took ${presses} presses of the attack key`);
    if (s === 'normal') must(o.felled && presses === 4, `an oak as planted took ${presses} presses`);
    if (s === 'big') must(!o.felled && Math.abs(o.blowsLeft - (4 - 12 / 4.84)) < 0.01, `twelve strokes at a big oak left ${o.blowsLeft} blows`);
  }
  clear();
}

// ----- 5. A fruit bush -----
if (does('bush') && g.food) {
  const food = g.food;
  const bush = bushes.map((b) => ({ ...b, far: Math.hypot(b.x - home.x, b.z - home.z) })).sort((a, b) => b.far - a.far)[0];
  const place = L.of(bush.id);
  const mine = food.fruits.filter((f) => f.bush === place);
  const foot = mine.reduce((m, f) => Math.min(m, f.at.y), Infinity) - 0.13 * place.scale;
  const read = () => {
    const on = mine.filter((f) => f.ripe >= 1 && !f.with);
    const tall = on.map((f) => f.at.y - foot);
    return {
      scale: r(food.sizeOf(place)), ripe: on.length, bareOrGreen: mine.length - on.length,
      hangFromTo: on.length ? `${r(Math.min(...tall), 2)} to ${r(Math.max(...tall), 2)} m` : 'none',
      farthestFromItsMiddle: on.length ? r(Math.max(...on.map((f) => Math.hypot(f.at.x - place.x, f.at.z - place.z))), 2) : 0,
      berryAcrossCm: r(5.2 * food.sizeOf(place), 1),
      withinHisReach: tall.filter((h) => h >= 0.2 && h <= 1.35).length, withinARabbits: tall.filter((h) => h >= 0.1 && h <= 0.46).length, withinABoars: tall.filter((h) => h >= 0.15 && h <= 0.75).length,
    };
  };
  for (const f of mine) f.ripe = 1;
  go(1.2);
  const o = { id: bush.id, kind: place.kind, fruits: mine.length, planted: read() };
  // Five eaten; then made big.
  for (const f of mine.slice(0, 5)) food.swallow(f);
  go(1.2);
  o.fiveEaten = read();
  const asked = size(bush.id, 'big');
  o.big = { asked: asked.kind, ...read(), ripenedAtOnce: L.state().borne.filter((b) => b.id === bush.id).map((b) => b.ripened) };
  must(o.big.ripe === mine.length && o.big.ripenedAtOnce[0] === 5, 'a bush made big did not bear all its fruit');
  if (Q.has('pics')) { g.teleport(bush.x - 3.2, 0, bush.z); g.setCamera(-Math.PI / 2, 0.15, 5); go(0.3); await shot('land_bush_big'); }
  // Let go: the fruit stays, for the day. Three eaten, big again the same day: nothing more.
  size(bush.id, 'normal', 0.6);
  o.letGo = read();
  for (const f of mine.slice(5, 8)) food.swallow(f);
  go(1.2);
  size(bush.id, 'big');
  o.bigAgainTheSameDay = { ...read(), ripenedAtOnce: L.state().borne.filter((b) => b.id === bush.id).map((b) => b.ripened) };
  must(o.bigAgainTheSameDay.ripe === mine.length - 3 && o.bigAgainTheSameDay.ripenedAtOnce.length === 1, 'a bush bore twice in a day');
  size(bush.id, 'normal', 0.6);
  // Small: one in three.
  const ripeBefore = mine.map((f) => f.ripe);
  size(bush.id, 'small');
  o.small = read();
  if (Q.has('pics')) { g.teleport(bush.x - 2.4, 0, bush.z); g.setCamera(-Math.PI / 2, 0.2, 3.5); go(0.3); await shot('land_bush_small'); }
  size(bush.id, 'normal', 0.6);
  o.normalAgain = read();
  must(mine.every((f, i) => Math.abs(f.ripe - ripeBefore[i]) < 0.05), 'a bush made small and let go has not the fruit it had');
  must(o.small.ripe < o.letGo.ripe && o.big.farthestFromItsMiddle > o.planted.farthestFromItsMiddle * 2, 'a bush does not bear by its size');
  // Past his reach (REACH 3): it swells and goes back, and bears nothing.
  gift.train({ reach: 3 });
  for (const f of mine.slice(0, 4)) food.swallow(f);
  go(1.2);
  const over = size(bush.id, 'big');
  o.pastHisReach = { asked: over.kind, ripe: read().ripe, of: mine.length };
  must(over.kind === 'overreach' && o.pastHisReach.ripe === mine.length - 4 - 3, 'an overreach made a bush bear');
  gift.train({ reach: 4 });
  out.bush = o;
  sound('bush');
  clear();
}

// ----- 6. The animals, with every bush small, then big -----
if (does('animals') && g.food) {
  const food = g.food;
  g.teleport(home.x, 0, home.z); go(0.5);
  for (const f of food.fruits) if (!f.with) f.ripe = 1;
  const places = bushes.map((b) => L.of(b.id));
  const eatenIn = (seconds, k) => {
    for (const p of places) food.resize(p, k);
    const ripe0 = food.fruits.filter((f) => f.ripe >= 1).length;
    let plucked = 0, inAMouth = 0;
    const had = new Set();
    for (let i = 0; i < seconds * 60; i++) {
      g.step(1 / 60, false);
      for (const f of food.fruits) if (f.with && !had.has(f)) { had.add(f); plucked++; }
      for (const f of food.fruits) if (!f.with) had.delete(f);
    }
    inAMouth = food.fruits.filter((f) => f.with).length;
    return { scale: k, ripeAtFirst: ripe0, plucked, stillInAMouth: inAMouth, ripeAtTheEnd: food.fruits.filter((f) => f.ripe >= 1).length };
  };
  const errors = [];
  const hear = (e) => errors.push(String(e.message ?? e.reason));
  window.addEventListener('error', hear);
  // (`&first=big` or `&first=small` begins with that size: animals that have just eaten do not eat again for a minute or two.)
  out.animals = {};
  for (const name of [...new Set([Q.get('first') ?? 'asPlanted', 'asPlanted', 'small', 'big'])]) out.animals[name] = eatenIn(60, { asPlanted: 1, small: 0.4, big: 2.2 }[name]);
  for (const p of places) food.resize(p, 1);
  go(1);
  window.removeEventListener('error', hear);
  out.animals.errors = errors.length ? errors : 'none';
  out.animals.asPlantedAgain = { ripe: food.fruits.filter((f) => f.ripe >= 1).length, of: food.fruits.length };
  must(!errors.length, 'an error with the animals at a sized bush');
  sound('animals');
}

// ----- What a frame draws (asked for: four frames are drawn) -----
if (Q.has('frame')) {
  const info = g.renderer.info;
  const count = () => { info.autoReset = false; info.reset(); g.step(0, true); const c = { draws: info.render.calls, triangles: info.render.triangles }; info.autoReset = true; return c; };
  clear();
  const tree = trees.map((t) => ({ ...t, far: Math.hypot(t.x - home.x, t.z - home.z) })).filter((t) => !t.felled && t.far > 12).sort((a, b) => a.far - b.far)[0];
  g.teleport(tree.x - 5, 0, tree.z); g.setCamera(-Math.PI / 2, 0.2); go(1);
  count();
  const plain = count();
  const near = (kind) => L.nearest(kind, tree.x, tree.z);
  for (const t of [tree, near('boulder'), near('bush')]) H.sizeables.ask(t.id, 'big');
  go(1);
  count();
  const big = count();
  out.frame = { nothingChanged: plain, aTreeABoulderAndABushBig: big, more: { draws: big.draws - plain.draws, triangles: big.triangles - plain.triangles } };
  clear();
}

// ----- 7. Everything let go: as it was -----
clear();
go(0.5);
const after = snapshot();
// (Trees felled in this run keep their stumps, at the size they fell: they are left out of the comparison.)
const felled = L.things.filter((t) => t.felled).map((t) => t.id);
const differ = [...before.keys()].filter((id) => !felled.includes(id) && before.get(id) !== after.get(id));
out.unused = { partsOfTheLand: before.size, felledInThisRun: felled.length, notAsTheyWere: differ.length ? differ : 'none', held: gift.all.length, changed: L.state().changed, cameraSolidsOfTheGiftLeft: L.state().cameraSolids, whichAre: L.state().cameraSolids ? "the stump of each tree felled big" : "none" };
must(!differ.length, 'the land is not as it was with everything let go');
sound('the end');

gift.clear();
gift.train(kept ? JSON.parse(kept) : { reach: 0, hold: 0, count: 1 });
if (kept === null) localStorage.removeItem('spire.gift.v1'); else localStorage.setItem('spire.gift.v1', kept);
out.faults = faults.length ? faults : 'none';
out.notANumber = bad.length ? bad : 'none';
return out;
