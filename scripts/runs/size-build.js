// npm run play -- "?fair&blind" run=scripts/runs/size-build.js size=160x100
// Built small, then grown (docs/size-gift.md, src/game/gift/smallBuild.ts). A stool is made the old way (a place
// marked, each part put in) to measure against. Then the parts of a stool are laid by him, the key (C) starts the
// small build, and it is followed frame by frame: when each piece is in, how long it takes, the toy's size. The toy is
// asked to grow untrained (refused), one class short (it swells and snaps back), carried and set down by the game's
// own lift, and grown with REACH trained to furniture: its final scale, its pieces and its box in its own space beside
// the old way's stool, whether it stops him, is counted and is a seat. Then a second one is built at the workbench.
// `&pics` takes five pictures (scratch/shots/build_flying.jpg, build_small_ground.jpg, build_carried.jpg, build_grown.jpg,
// and build_small.jpg, the toy on the workbench; use size=640x400).
// `&touch` (with `?touch` in the address) presses the touch button for the second build.
// It ends with `notANumber`, which must be `none`. What was kept in this browser is put back at the end.
g.features.journey?.quiet(); // (no card of the journey: it holds the picture still for over a second, and these are timed)
const Q = new URLSearchParams(location.search);
const THREE = await import('/scripts/runs/three.js');
const { landHeight } = await import('/src/game/world/land.ts');
const { PLANS } = await import('/src/game/home/builds.ts');
const G = g.features.sizeGift, H = g.features.gift, B = g.features.smallBuild;
if (!G || !H || !B) throw new Error('the gift or the small build is not in this game');
const gift = H.gift;
const builds = g.house.builds;
const r = (n, p = 3) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : n);
const send = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { send(code, true); g.step(1 / 60, false); send(code, false); };
const KEYS = ['spire.gift.v1', 'spire.smallbuilds.v1', 'spire.builds.v1'];
const kept = KEYS.map((k) => localStorage.getItem(k));
const out = {}, bad = [];
const bones = [];
g.heroModel.traverse((o) => { if (o.isBone) bones.push(o); });
const sound = (where) => {
  for (const t of B.things) {
    if (!Number.isFinite(t.scale + t.drawn + t.x + t.z + t.foot + t.yaw + t.mass + t.height)) bad.push(`${where}: ${t.id}`);
    const o = B.object(t.id);
    o.updateMatrixWorld(true);
    o.traverse((c) => { if (c.matrixWorld.elements.some((e) => !Number.isFinite(e))) bad.push(`${where}: a piece of ${t.id} is drawn nowhere`); });
  }
  if (bones.some((b) => !Number.isFinite(b.quaternion.x + b.position.x + b.scale.x))) bad.push(`${where}: a bone of his`);
  if (!Number.isFinite(g.body.x + g.body.y + g.body.z)) bad.push(`${where}: where he stands`);
};

/** The box of some objects in a frame of their own: a place on the ground, a turn about the upright and a scale. Metres. */
const boxIn = (objects, x, y, z, yaw, scale = 1) => {
  const frame = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(scale, scale, scale)).invert();
  const box = new THREE.Box3();
  const m = new THREE.Matrix4(), v = new THREE.Vector3();
  let pieces = 0, meshes = 0;
  for (const object of objects) {
    pieces++;
    object.updateWorldMatrix(true, true);
    object.traverse((c) => {
      if (!c.isMesh) return;
      meshes++;
      if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
      const b = c.geometry.boundingBox;
      m.multiplyMatrices(frame, c.matrixWorld);
      for (const cx of [b.min.x, b.max.x]) for (const cy of [b.min.y, b.max.y]) for (const cz of [b.min.z, b.max.z]) box.expandByPoint(v.set(cx, cy, cz).applyMatrix4(m));
    });
  }
  return { pieces, meshes, min: box.min.toArray().map((n) => r(n, 4)), max: box.max.toArray().map((n) => r(n, 4)) };
};
const worstMm = (a, b) => r(1000 * Math.max(...a.min.map((n, i) => Math.abs(n - b.min[i])), ...a.max.map((n, i) => Math.abs(n - b.max[i]))), 2);

// Which way W takes him with the camera as it is set here: found by walking.
const CAM = [0.6, 0.3];
const home = g.level.spawn;
g.teleport(home.x, 0, home.z + 9);
g.setCamera(...CAM);
go(0.3);
const from = { x: g.body.x, z: g.body.z };
hold('KeyW', 0.5);
const way = { x: g.body.x - from.x, z: g.body.z - from.z };
const len = Math.hypot(way.x, way.z);
way.x /= len; way.z /= len;
go(0.5);
const walkUpTo = (x, z, far = 1.3) => {
  g.teleport(x - way.x * (far + 0.35), 0, z - way.z * (far + 0.35));
  g.setCamera(...CAM);
  g.step(1 / 60, false);
  hold('KeyW', 0.22);
  go(0.25);
};
const untilTaken = (want, most = 9) => { let t = 0; while (t < most && !!g.carried !== want) { go(1 / 60); t += 1 / 60; } return r(t, 2); };

/** G pressed a metre from a seat's long side: how high his hips are standing, seated and up again, and how far from its middle seated. */
const sit = (x, z, yaw) => {
  const hips = bones.find((o) => /Hips$/.test(o.name));
  const at = new THREE.Vector3();
  g.teleport(x + Math.sin(yaw) * 1.0, 0, z + Math.cos(yaw) * 1.0); g.setCamera(...CAM); go(0.5);
  hips.getWorldPosition(at); const standing = at.y - g.body.y;
  tap('KeyG'); go(7);
  hips.getWorldPosition(at);
  const s = { hipsHighStanding: r(standing, 2), hipsHighSeated: r(at.y - g.body.y, 2), hipsFromItsMiddle: r(Math.hypot(at.x - x, at.z - z), 2) };
  sound('seated');
  tap('KeyG'); go(5);
  hips.getWorldPosition(at); s.hipsHighUpAgain = r(at.y - g.body.y, 2);
  return s;
};

/** A picture from a place of its own (`shot` reads `window.view`), then the game's camera again. */
const picture = async (name, eye, look) => { window.view = [...eye, ...look]; await shot(name); window.view = undefined; };

B.forget(); gift.forget(); gift.clear();
out.plans = { canBeBuiltSmall: Object.values(PLANS).filter((p) => !p.wall && p.parts.every((q) => q.material !== 'log')).map((p) => p.id) };

// ----- 1. The old way, to measure against: a place marked, and each part put in as the hero's hands leave it -----
const old = { x: home.x + 7, z: home.z + 12 };
{
  const madeBefore = builds.made('stool');
  builds.startAiming('stool');
  const fits = builds.aim(old.x, old.z - 0.7, 0, 1);
  const said = builds.mark();
  const objects = [];
  let steps = 0;
  for (const part of PLANS.stool.parts) {
    const site = builds.siteFor(old.x, old.z, part.material);
    if (!site) break;
    objects.push(builds.place(site.slot, 1, 'oak'));
    steps++;
    go(0.4);
  }
  // (Where it was marked: `aim` puts it ahead of where he would stand.)
  const mid = objects.reduce((n, o) => n.add(o.position), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, objects.length));
  old.site = { x: old.x, z: old.z - 0.7 + 0.55 + PLANS.stool.half.z };
  old.box = boxIn(objects, old.site.x, landHeight(old.site.x, old.site.z), old.site.z, 0);
  out.oldWay = { fits, said, steps, made: builds.made('stool') - madeBefore, seats: builds.seats().length, middle: [r(mid.x - old.site.x), r(mid.z - old.site.z)], box: old.box };
}

// ----- 2. The parts laid by him; the mark; the key; the build followed frame by frame -----
const heap = { x: home.x + 1, z: home.z + 12 };
const usablesBefore = g.level.usables.length;
B.layPlan('stool', heap.x, heap.z);
walkUpTo(heap.x, heap.z, 1.0);
const b = { partsLaid: g.level.usables.length - usablesBefore, ready: B.state().ready, mark: B.state().mark };
{
  const blockersBefore = g.level.blockers.length;
  send('KeyC', true); g.step(1 / 60, false); send('KeyC', false);
  const s0 = B.state().building;
  b.began = !!s0;
  b.partsLeftLoose = g.level.usables.length - usablesBefore;
  const placedAt = [];
  let frames = 1, worstJump = 0;
  const id = B.things[0]?.id;
  const pieces = id ? B.object(id).children[0].children : [];
  let last = pieces.map((p) => p.getWorldPosition(new THREE.Vector3()));
  while (B.state().building && frames < 900) {
    g.step(1 / 60, false); frames++;
    const s = B.state().building;
    if (s) while (placedAt.length < s.placed) placedAt.push(r(s.time, 2));
    const now = pieces.map((p) => p.getWorldPosition(new THREE.Vector3()));
    now.forEach((p, i) => (worstJump = Math.max(worstJump, p.distanceTo(last[i]))));
    last = now;
    sound('building');
    if (Q.has('pics') && frames === 110) await picture('build_flying', [heap.x + way.z * 1.7 + way.x * 0.5, 0.8, heap.z - way.x * 1.7 + way.z * 0.5], [heap.x - way.x * 0.2, 0.2, heap.z - way.z * 0.2]);
  }
  while (placedAt.length < pieces.length) placedAt.push(r(s0.takes, 2));
  const t = B.things[0];
  b.piecesPlaced = t?.pieces; b.eachInAfter = placedAt; b.seconds = r(frames / 60, 2); b.saidItTakes = r(s0?.takes, 2);
  b.fastestAPieceFlew = `${r(worstJump * 60, 2)} m/s`;
  b.builtOn = B.state().on;
  b.toy = t && { id: t.id, set: t.set, drawn: r(t.drawn), tall: r(t.height), kg: r(t.mass), raised: t.raised, taken: t.taken };
  b.toyBox = t && boxIn([B.object(t.id)], t.x, t.foot, t.z, t.yaw, t.drawn);
  b.toyBoxFromOldWayMm = t && worstMm(b.toyBox, old.box);
  b.liftable = g.level.usables.some((u) => u.object === B.object(t.id) && u.kind === 'carry');
  b.blockersAdded = g.level.blockers.length - blockersBefore;
  b.markGone = !B.state().mark || 'fading';
  b.kept = localStorage.getItem('spire.smallbuilds.v1');
}
out.built = b;
const toy = () => B.things[0];
const id = toy().id;
if (Q.has('pics')) await picture('build_small_ground', [toy().x + way.x * 1.0 + way.z * 0.4, 0.55, toy().z + way.z * 1.0 - way.x * 0.4], [toy().x, 0.12, toy().z]);

// ----- 3. Asked to grow before his REACH covers furniture: it stays a toy -----
const follow = (seconds) => {
  let [peak, low] = [0, 9];
  for (let i = 0; i < Math.round(seconds * 60); i++) { g.step(1 / 60, false); const d = toy().drawn; peak = Math.max(peak, d); low = Math.min(low, d); }
  return { peak: r(peak), low: r(low), drawn: r(toy().drawn), set: toy().set };
};
{
  const t = {};
  walkUpTo(toy().x, toy().z, 1.0);
  t.aimed = G.aimed?.id === id ? 'the toy' : G.aimed?.id ?? null; t.past = G.aimed?.past;
  t.ring = G.state().ring && { radius: r(G.state().ring.radius), colour: G.state().ring.colour.toString(16) };
  const h0 = g.combat.health;
  tap('KeyX'); t.untrained = { answer: G.last?.kind, ...follow(1.6), healthLost: r(h0 - g.combat.health) };
  go(1.5);
  gift.train({ reach: 1 }); gift.clear();
  walkUpTo(toy().x, toy().z, 1.0);
  t.aimedAgain = G.aimed?.id === id; t.pastAtReach1 = G.aimed?.past;
  tap('KeyX'); t.reach1 = { answer: G.last?.kind, holds: r(G.last?.holds, 2), ...follow(3.2) };
  t.stillLiftable = g.level.usables.some((u) => u.object === B.object(id));
  sound('asked past his reach');
  out.pastHisReach = t;
  go(1.5);
}

// ----- 4. Carried by the game's own lift, and set down somewhere else -----
{
  const c = {};
  gift.clear();
  walkUpTo(toy().x, toy().z, 0.9);
  const was = { x: toy().x, z: toy().z };
  tap('KeyE');
  c.secondsToInArms = untilTaken(true);
  c.inArms = !!g.carried && g.carried.object === B.object(id);
  c.kgInArms = g.carried ? r(g.carried.mass) : null;
  go(0.6);
  c.aimedWhileCarried = G.aimed?.id === id;
  if (c.inArms) {
    const o = B.object(id), at = new THREE.Vector3();
    o.getWorldPosition(at);
    c.heldOverTheGround = r(at.y - g.body.y, 2);
    c.heldAheadOfHim = r(Math.hypot(at.x - g.body.x, at.z - g.body.z), 2);
    if (Q.has('pics')) await picture('build_carried', [g.body.x + way.x * 1.6 + way.z * 0.8, 1.3, g.body.z + way.z * 1.6 - way.x * 0.8], [g.body.x, 0.9, g.body.z]);
    hold('KeyW', 1.6); go(0.4);
    tap('KeyE');
    c.secondsToSetDown = untilTaken(false);
    go(1.2);
    c.moved = r(Math.hypot(toy().x - was.x, toy().z - was.z), 2);
    c.footOverTheLand = r(toy().foot - landHeight(toy().x, toy().z), 3);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
    c.leansDeg = r((Math.acos(Math.min(1, up.y)) * 180) / Math.PI, 1);
    c.kept = localStorage.getItem('spire.smallbuilds.v1');
  }
  sound('carried');
  out.carried = c;
}

// ----- 5. Grown with REACH trained to furniture: the thing itself, for good -----
{
  const w = {};
  gift.train({ reach: 2 }); gift.clear(); go(0.3);
  walkUpTo(toy().x, toy().z, 1.1);
  w.aimed = G.aimed?.id === id; w.past = G.aimed?.past;
  const [madeBefore, seatsBefore, blockersBefore] = [builds.made('stool'), builds.seats().length, g.level.blockers.length];
  const before = { ...gift.training };
  tap('KeyX');
  w.answer = G.last?.kind;
  let frames = 0, peak = 0;
  while (!toy().set && frames < 120) { g.step(1 / 60, false); frames++; peak = Math.max(peak, toy().drawn); }
  w.secondsToGrown = r(frames / 60, 2); w.peak = r(peak);
  go(0.5);
  const t = toy();
  w.set = t.set; w.finalScale = t.drawn; w.giftSize = t.size; w.kg = r(t.mass, 2); w.tall = r(t.height);
  go(8);
  w.eightSecondsOn = { scale: toy().drawn, set: toy().set, heldByTheGift: !!gift.changeOf(id) };
  w.pieces = t.pieces;
  w.box = boxIn([B.object(id)], t.x, t.foot, t.z, t.yaw);
  w.oldWayBox = old.box;
  w.piecesAsOldWay = w.box.pieces === 1 && t.pieces === old.box.pieces && w.box.meshes === old.box.meshes;
  w.boxFromOldWayMm = worstMm(w.box, old.box);
  w.same = w.piecesAsOldWay && w.boxFromOldWayMm < 3;
  w.counted = builds.made('stool') - madeBefore; w.seats = builds.seats().length - seatsBefore; w.isSeat = t.seat;
  w.blockers = g.level.blockers.length - blockersBefore; w.boxed = toy().boxed;
  w.noLongerLifted = !g.level.usables.some((u) => u.object === B.object(id));
  w.reachTrained = [r(before.reach), r(gift.training.reach)];
  // It stops him: W held at it from 1.5 m.
  g.teleport(t.x - way.x * 1.5, 0, t.z - way.z * 1.5); g.setCamera(...CAM); go(0.2);
  hold('KeyW', 1.8);
  w.stoppedShortOfItsMiddle = r(Math.hypot(g.body.x - t.x, g.body.z - t.z), 2);
  if (Q.has('pics')) await picture('build_grown', [t.x + way.x * 1.3 + way.z * 1.6, 1.2, t.z + way.z * 1.3 - way.x * 1.6], [(t.x + g.body.x) / 2, 0.5, (t.z + g.body.z) / 2]);
  // And it is still furniture to the gift: bigger, back, smaller.
  walkUpTo(t.x, t.z, 1.2);
  if (G.aimed?.id === id) {
    const rounds = () => g.level.blockers.filter((x) => x.round !== undefined).length;
    const roundsAtNormal = rounds();
    tap('KeyX'); go(0.6); w.big = { answer: G.last?.kind, scale: r(toy().drawn), tall: r(toy().height), boxed: toy().boxed, seat: toy().seat, roundBlockers: rounds() - roundsAtNormal };
    tap('KeyZ'); go(0.5); w.backToNormal = { scale: r(toy().drawn), boxed: toy().boxed, seat: toy().seat };
    tap('KeyZ'); go(0.6); w.small = { scale: r(toy().drawn), boxed: toy().boxed };
    gift.release(); go(0.5); w.letGo = { scale: r(toy().drawn), set: toy().set };
  } else w.aimedAfter = G.aimed?.id ?? null;
  // Sat on, by the game's own sitting (G), as a stool made the old way is.
  w.satOn = sit(toy().x, toy().z, toy().yaw);
  w.oldWaySatOn = sit(old.site.x, old.site.z, 0);
  // (And one made the old way turned as this one is turned: whether a stool is sat on goes by its turn, whoever made it.)
  {
    const yaw = toy().yaw, at = { x: home.x + 7, z: home.z + 9 };
    builds.startAiming('stool');
    const reach = 0.55 + PLANS.stool.half.z;
    const fits = builds.aim(at.x - Math.sin(yaw) * reach, at.z - Math.cos(yaw) * reach, Math.sin(yaw), Math.cos(yaw));
    builds.mark();
    for (const part of PLANS.stool.parts) { const site = builds.siteFor(at.x, at.z, part.material); if (site) builds.place(site.slot, 1, 'oak'); go(0.4); }
    w.oldWayTurnedAsThisOne = { turnDeg: r((yaw * 180) / Math.PI, 0), fits, ...sit(at.x, at.z, yaw) };
  }
  w.kept = localStorage.getItem('spire.smallbuilds.v1');
  sound('grown');
  out.grown = w;
}

// ----- 6. A second one, at the workbench: built on it, taken down, and only then offered to the gift -----
{
  const w = {};
  const { BENCH } = await import('/src/game/home/house.ts');
  const { HOUSE } = await import('/src/game/world/level.ts');
  const bench = { x: HOUSE.x + BENCH.x, z: HOUSE.z + BENCH.z };
  if (bench.x === undefined) w.bench = 'no bench found';
  else {
    const stand = { x: bench.x - 1.0, z: bench.z };
    // (Facing the bench: W with the camera turned so that it takes him east.)
    g.teleport(stand.x - 0.25, 0, stand.z); g.setCamera(CAM[0] - Math.atan2(way.x, way.z) + Math.PI / 2, CAM[1]); g.step(1 / 60, false);
    { const x0 = g.body.x, z0 = g.body.z; hold('KeyW', 0.2); go(0.3); w.walkedTowardIt = [r(g.body.x - x0, 2), r(g.body.z - z0, 2)]; }
    w.heStandsAt = [r(g.body.x - bench.x, 2), r(g.body.z - bench.z, 2)];
    B.layPlan('stool', g.body.x - 0.5, g.body.z + 0.2);
    go(0.2);
    w.ready = B.state().ready;
    const button = document.querySelector('#touch-keys [data-code="KeyC"]');
    w.touchButton = button ? (button.style.display === 'none' ? 'hidden' : 'shown') : 'no touch controls (add ?touch)';
    if (Q.has('touch') && button) { button.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, bubbles: true })); g.step(1 / 60, false); button.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, bubbles: true })); w.startedBy = 'the touch button'; }
    else { tap('KeyC'); w.startedBy = 'the key'; }
    let frames = 0;
    while (B.state().building && frames < 900) { g.step(1 / 60, false); frames++; }
    go(0.3);
    w.touchButtonAfter = button ? (button.style.display === 'none' ? 'hidden' : 'shown') : undefined;
    const t = B.things[1];
    w.builtOn = B.state().on; w.seconds = r(frames / 60, 2);
    if (t) {
      w.toy = { footOverTheLand: r(t.foot - landHeight(t.x, t.z), 3), raised: t.raised, drawn: t.drawn, fromBenchMiddle: [r(t.x - bench.x, 2), r(t.z - bench.z, 2)] };
      w.offeredOnTheBench = G.things.some((x) => x.id === t.id) && (g.features.sizeGift.press('grow'), G.last?.id === t.id);
      if (Q.has('pics')) await picture('build_small', [bench.x - 1.5, 1.5, bench.z + 1.5], [bench.x, 0.8, bench.z]);
      // Taken down: E with the toy the nearest thing ahead.
      const near = g.level.usables.find((u) => u.object === B.object(t.id));
      w.liftableThere = !!near && { handPointOverTheFloor: r(near.height, 2) };
      tap('KeyE');
      w.secondsToInArms = untilTaken(true);
      w.inArms = !!g.carried && g.carried.object === B.object(t.id);
      if (!w.inArms) w.tookInstead = g.carried?.label ?? g.task?.usable?.label ?? null;
      if (w.inArms) {
        { let t = 0; while (g.task && t < 8) { go(1 / 60); t += 1 / 60; } w.secondsMoreToFreeToWalk = r(t, 2); }
        go(0.3); tap('KeyE'); w.secondsToSetDown = untilTaken(false); go(1.2);
        const d = B.things[1];
        w.setDown = { footOverTheLand: r(d.foot - landHeight(d.x, d.z), 3), raised: d.raised, offeredNow: (g.teleport(d.x - way.x * 1.2, 0, d.z - way.z * 1.2), g.setCamera(...CAM), go(0.1), hold('KeyW', 0.15), go(0.2), G.aimed?.id === d.id) };
      }
    }
  }
  sound('bench');
  out.atTheBench = w;
}

// ----- 6b. A third, built and grown standing square to the land, and sat on -----
{
  const q = {};
  const at = { x: home.x + 3, z: home.z + 15 };
  // (W with the camera turned so that he faces along z: the thing is built the way he faces.)
  const faceZ = CAM[0] - Math.atan2(way.x, way.z);
  B.layPlan('stool', at.x + 1.0, at.z - 1.2);
  g.teleport(at.x, 0, at.z - 1.6); g.setCamera(faceZ, CAM[1]); g.step(1 / 60, false);
  hold('KeyW', 0.25); go(0.3);
  const n = B.things.length;
  tap('KeyC');
  let frames = 0;
  while (B.state().building && frames < 900) { g.step(1 / 60, false); frames++; }
  const t = () => B.things[n];
  if (t()) {
    q.builtOn = B.state().on; q.turnDeg = r((t().yaw * 180) / Math.PI, 1);
    go(0.2);
    q.aimed = G.aimed?.id === t().id || { aimed: G.aimed?.id ?? null, far: r(Math.hypot(t().x - g.body.x, t().z - g.body.z), 2), raised: t().raised, foot: r(t().foot, 3), land: r(landHeight(t().x, t().z), 3), heY: r(g.body.y, 3) };
    gift.train({ reach: 2 }); gift.clear();
    tap('KeyX'); go(0.8);
    q.grown = { answer: G.last?.kind, set: t().set, scale: t().drawn, seat: t().seat };
    q.boxFromOldWayMm = worstMm(boxIn([B.object(t().id)], t().x, t().foot, t().z, t().yaw), old.box);
    q.satOn = sit(t().x, t().z, t().yaw);
  } else q.built = false;
  sound('square');
  out.squareToTheLand = q;
}

// ----- 6c. A table built and grown, and a stool built small on that table -----
{
  const q = {};
  const at = { x: home.x - 2, z: home.z + 15 };
  const faceZ = CAM[0] - Math.atan2(way.x, way.z);
  const stand = () => { g.teleport(at.x, 0, at.z - 1.6); g.setCamera(faceZ, CAM[1]); g.step(1 / 60, false); hold('KeyW', 0.25); go(0.3); };
  const wait = () => { let f = 0; while (B.state().building && f < 1200) { g.step(1 / 60, false); f++; } return r(f / 60, 2); };
  B.layPlan('table', at.x + 1.0, at.z - 1.2);
  stand();
  const n = B.things.length;
  q.ready = B.state().ready;
  tap('KeyC'); q.seconds = wait(); go(0.2);
  const table = () => B.things[n];
  if (table()) {
    q.toy = { pieces: table().pieces, tall: r(table().height), kg: r(table().mass, 2) };
    gift.train({ reach: 2 }); gift.clear();
    q.aimed = G.aimed?.id === table().id;
    tap('KeyX'); go(0.8);
    q.grown = { answer: G.last?.kind, set: table().set, scale: table().drawn, tall: r(table().height), kg: r(table().mass, 1), boxed: table().boxed, seat: table().seat };
    B.layPlan('stool', at.x + 1.0, at.z - 1.2);
    stand();
    tap('KeyC'); q.stoolSeconds = wait(); go(0.2);
    const stool = B.things[n + 1];
    q.stool = stool ? { builtOn: B.state().on, footOverTheLand: r(stool.foot - landHeight(stool.x, stool.z), 3), fromTableMiddle: r(Math.hypot(stool.x - table().x, stool.z - table().z), 2), raised: stool.raised } : 'not built';
    if (stool) {
      if (Q.has('pics')) await picture('build_on_table', [table().x + 1.3, 1.5, table().z - 1.5], [table().x, 0.8, table().z]);
      tap('KeyE'); q.stool.secondsToInArms = untilTaken(true); q.stool.inArms = !!g.carried && g.carried.object === B.object(stool.id);
      if (g.carried) { let t = 0; while (g.task && t < 8) { go(1 / 60); t += 1 / 60; } go(0.3); tap('KeyE'); untilTaken(false); go(1.2); }
    }
  } else q.built = false;
  sound('table');
  out.onATable = q;
}

// ----- 7. Kept: read again as a reload reads it -----
{
  go(1.2);
  const tell = () => B.things.map((t) => `${t.plan} ${t.set ? 'grown' : 'toy'} ${r(t.drawn)} at ${r(t.x, 2)},${r(t.z, 2)} foot ${r(t.foot, 2)} turn ${r(t.yaw, 2)} pieces ${t.pieces}`);
  const before = { things: tell(), made: builds.made('stool'), seats: builds.seats().length, lifted: g.level.usables.filter((u) => u.material === 'made').length, blockers: g.level.blockers.length };
  const back = B.reread();
  go(0.3);
  const after = { things: tell(), made: builds.made('stool'), seats: builds.seats().length, lifted: g.level.usables.filter((u) => u.material === 'made').length, blockers: g.level.blockers.length };
  out.kept = { stored: localStorage.getItem('spire.smallbuilds.v1'), cameBack: back, things: after.things, same: JSON.stringify(before) === JSON.stringify(after) ? true : { before, after } };
  sound('read again');
}
out.offeredToTheGift = G.things.filter((t) => t.id.includes('made')).map((t) => `${t.id}: ${t.size}, ${r(t.scale)}`);

B.forget(); gift.clear(); go(0.2);
KEYS.forEach((k, i) => (kept[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, kept[i])));
sound('end');
out.notANumber = bad.length ? bad : 'none';
return out;
