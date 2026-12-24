// npm run play -- "?fair&blind" run=scripts/runs/visitor.js size=160x100
// The peddler by the track (docs/people.md, src/game/people/visitor.ts): that he stands at his post by day, whole;
// that his face comes round to the hero when he is near and lets go when he is far; that he steps out of the way when
// walked at, from four sides, and walks back to his post when left alone; and what he makes of the gift: a pebble
// grown in his sight (startled: the mark, the flinch, the step back), a second (he peers), one behind a far tree
// (unseen), the gift refused (he winces), and the house folded up (astonished). Then night: he is gone.
// It ends with `notANumber`, which must be `none`. What the browser kept of the gift and the house is put back.
// `&pics` (use size=900x600) takes two pictures: scratch/shots/visitor_gate.jpg and visitor_startled.jpg.
g.features.journey?.quiet();
const Q = new URLSearchParams(location.search);
const THREE = await import('/scripts/runs/three.js');
const V = g.features.visitor, G = g.features.sizeGift, gift = g.features.gift?.gift;
if (!V) throw new Error('the visitor is not in this game');
const { PLACE_KEY } = await import('/src/game/home/house.ts');
const { POST } = await import('/src/game/people/visitor.ts');
const KEYS = ['spire.gift.v1', PLACE_KEY, 'spire.builds.v1', 'spire.house.v2', 'spire.smallbuilds.v1'];
const kept = KEYS.map((k) => localStorage.getItem(k));
const r = (n, p = 2) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : n);
const deg = (a) => r((a * 180) / Math.PI, 1);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const out = {}, bad = [];
for (let i = 0; i < 600 && !V.person; i++) await new Promise((res) => setTimeout(res, 100));
const p = V.person;
if (!p) throw new Error('the peddler was not made');
while (!g.house.loaded) go(0.2);
// (The animals are kept where they are: a boar that charges him moves the hero about.)
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};
const heroBones = [];
g.heroModel.traverse((o) => { if (o.isBone) heroBones.push(o); });
const sound = (where) => {
  p.group.updateMatrixWorld(true);
  p.group.traverse((o) => { if (o.matrixWorld.elements.some((e) => !Number.isFinite(e))) bad.push(`${where}: his ${o.name || o.type} is drawn nowhere`); });
  for (const v of Object.values(V.state())) if (typeof v === 'number' && !Number.isFinite(v)) bad.push(`${where}: his state`);
  if (heroBones.some((b) => !Number.isFinite(b.quaternion.x + b.position.x + b.scale.x))) bad.push(`${where}: a bone of the hero's`);
  if (!Number.isFinite(g.body.x + g.body.y + g.body.z)) bad.push(`${where}: where the hero stands`);
};
const head = [...p.bones.values()].find((b) => /Head$/.test(b.name));
/** How far round from the hero his face is, in degrees: the body's turn and the head's on it. */
const faceOff = () => deg(wrap(Math.atan2(g.body.x - p.x, g.body.z - p.z) - (p.yaw + p.state().look)));
const far = () => Math.hypot(g.body.x - p.x, g.body.z - p.z);
/** A picture from a place, looking at a place; `fov` narrows the view (the game's camera is put back after). */
const picture = async (name, from, to, fov = null) => {
  if (!Q.has('pics')) return;
  const cam = g.camera, was = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov };
  cam.position.set(...from); cam.lookAt(...to);
  if (fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  cam.updateMatrixWorld();
  (g.draw ?? (() => g.renderer.render(g.scene, cam)))();
  window.shots[name] = g.renderer.domElement.toDataURL('image/jpeg', 0.9);
  cam.position.copy(was.p); cam.quaternion.copy(was.q); cam.fov = was.fov; cam.updateProjectionMatrix();
};

// ----- 1. At his post -----
g.teleport(POST.x - 14, 0, POST.z - 2); go(1);
V.reset(); go(0.5);
{
  const s = V.state();
  out.atPost = { here: s.here, at: [r(p.x), r(p.z)], post: [r(POST.x), r(POST.z)], onTheGround: r(p.group.position.y - (await import('/src/game/world/land.ts')).landHeight(p.x, p.z), 3), headHigh: r(p.headAt(new THREE.Vector3()).y - p.group.position.y), drawn: p.group.visible, heroIsM: r(far()), watches: Math.abs(s.look) > 0.02, triangles: p.triangles };
  sound('at his post');
}

// ----- 2. He watches the hero when near -----
{
  const rows = [];
  for (const [name, dx, dz] of [['in front, 5 m', -5, 0], ['to his side, 4 m', 0, 4], ['behind him, 4 m', 4, 1.5], ['far, 12 m', -12, 0]]) {
    V.reset();
    g.teleport(POST.x - 14, 0, POST.z); go(1.2);
    g.teleport(POST.x + dx, 0, POST.z + dz);
    let within = null;
    for (let i = 0; i < 240; i++) { go(1 / 60); if (within === null && Math.abs(faceOff()) < 6) within = r((i + 1) / 60); }
    rows.push({ hero: name, faceOffHeroDeg: faceOff(), bodyTurnedDeg: deg(wrap(p.yaw - Math.atan2(g.level.spawn.x - POST.x, g.level.spawn.z - POST.z))), headOnBodyDeg: deg(p.state().look), onHimAfterS: within });
  }
  out.watches = rows;
  sound('watching');
}
await (async () => {
  V.reset(); g.teleport(POST.x - 3.2, 0, POST.z - 1.6); go(1.5);
  await picture('visitor_gate', [POST.x - 5.6, 1.7, POST.z - 3.6], [POST.x - 0.6, 1.0, POST.z]);
})();

// ----- 3. Out of the hero's way: walked at from four sides; then left alone -----
{
  const rows = [];
  for (const [name, ax, az] of [['from the yard', -1, 0], ['along the track', 0, -1], ['from the woods', 0, 1], ['from the east', 1, 0]]) {
    V.reset();
    g.teleport(POST.x + ax * 4, 0, POST.z + az * 4); go(0.5);
    let [nearest, stepped, through] = [Infinity, 0, false];
    const from = { x: p.x, z: p.z };
    // (The hero is carried straight at him and past, at a walk, as a body with a speed: the game's own walk is tried by other checks.)
    for (let i = 0; i < 60 * 5; i++) {
      const k = i / 60 * 1.6;
      g.body.x = POST.x + ax * (4 - k); g.body.z = POST.z + az * (4 - k);
      g.body.vx = -ax * 1.6; g.body.vz = -az * 1.6;
      g.step(1 / 60, false);
      nearest = Math.min(nearest, far());
      if (far() < 0.44) through = true;
    }
    stepped = Math.hypot(p.x - from.x, p.z - from.z);
    rows.push({ hero: name, nearestM: r(nearest), heSteppedM: r(stepped), walkedThroughHim: through, offPostM: r(Math.hypot(p.x - POST.x, p.z - POST.z)) });
    g.body.vx = g.body.vz = 0;
  }
  out.outOfTheWay = rows;
  g.teleport(POST.x - 14, 0, POST.z); 
  let back = null;
  for (let i = 0; i < 60 * 20; i++) { go(1 / 60); if (back === null && Math.hypot(p.x - POST.x, p.z - POST.z) < 0.1 && !p.moving) back = r((i + 1) / 60, 1); }
  out.leftAlone = { backAtPostAfterS: back, offPostM: r(Math.hypot(p.x - POST.x, p.z - POST.z)), facesYardOffDeg: deg(wrap(p.yaw - Math.atan2(g.level.spawn.x - POST.x, g.level.spawn.z - POST.z))) };
  sound('out of the way');
}

// ----- 4. The gift in his sight -----
if (G && gift) {
  gift.forget();
  gift.train({ reach: 2, hold: 10, count: 6 }); // (held until let go: nothing snaps back by itself while he is watched)
  const pebbles = () => G.things.filter((t) => t.klass === 'pebble');
  // Which way W takes him with the camera as it is set here: found by walking, so nothing is assumed of the camera.
  const CAM = [0.6, 0.3];
  g.teleport(g.level.spawn.x, 0, g.level.spawn.z + 8); g.setCamera(...CAM); go(0.3);
  const from = { x: g.body.x, z: g.body.z };
  hold('KeyW', 0.5);
  const way = { x: g.body.x - from.x, z: g.body.z - from.z };
  const len = Math.hypot(way.x, way.z);
  way.x /= len; way.z /= len;
  go(0.5);
  /** Stand the hero short of a thing, walk him at it for a moment so that he faces it, and press if he aims at it. */
  const size = (thing, how, short = 1.3) => {
    g.teleport(thing.x - way.x * (short + 0.35), 0, thing.z - way.z * (short + 0.35));
    g.setCamera(...CAM);
    g.step(1 / 60, false);
    hold('KeyW', 0.22);
    go(0.25);
    return G.aimed?.id === thing.id ? G.press(how) : null;
  };
  V.reset();
  const near = pebbles().sort((a, b) => Math.hypot(a.x - POST.x, a.z - POST.z) - Math.hypot(b.x - POST.x, b.z - POST.z));
  out.pebbles = near.slice(0, 3).map((t) => ({ id: t.id, fromHimM: r(Math.hypot(t.x - POST.x, t.z - POST.z)) }));
  const watchReaction = async (label, thing, way, shotName, short) => {
    const before = { x: p.x, z: p.z, seen: V.seen.length };
    const answer = size(thing, way, short);
    let [mark, markAt, act, moved, size0, t] = [null, null, null, 0, 0, 0];
    for (let i = 0; i < 60 * 3; i++) {
      go(1 / 60); t += 1 / 60;
      const s = p.state();
      if (!mark && s.mark) { mark = s.mark; markAt = r(t); size0 = s.markSize; }
      if (!act && s.act) act = s.act;
      if (shotName && i === 34) {
        // From behind the thing, low, so that it is large in front and he is seen past it.
        const [ux, uz] = [(thing.x - p.x) / Math.hypot(thing.x - p.x, thing.z - p.z), (thing.z - p.z) / Math.hypot(thing.x - p.x, thing.z - p.z)];
        const y = p.group.position.y;
        await picture(shotName, [thing.x + ux * 1.5 - uz * 0.5, y + 0.75, thing.z + uz * 1.5 + ux * 0.5], [thing.x - ux * 2.5, y + 0.8, thing.z - uz * 2.5], 34);
      }
    }
    moved = Math.hypot(p.x - before.x, p.z - before.z);
    const told = V.seen.slice(before.seen);
    const faceOnThing = deg(wrap(Math.atan2(thing.x - p.x, thing.z - p.z) - (p.yaw + p.state().look)));
    return { what: label, gift: answer?.kind ?? null, told: told.map((s) => `${s.kind} ${s.klass} at ${s.far} m: ${s.took}`), mark, markSize: size0, markAfterS: markAt, act, steppedBackM: r(moved), faceOffTheThingDeg: faceOnThing };
  };
  const rows = [];
  /** The first of these things that he can aim at where it lies, sized; the reaction read. */
  const first = async (label, things, how, shotName, shorts = [1.3]) => {
    for (const thing of things) for (const short of shorts) {
      if (gift.sizeOf(thing.id) !== 'normal') continue;
      const row = await watchReaction(`${label} (${thing.id}, ${r(Math.hypot(thing.x - p.x, thing.z - p.z))} m from him)`, thing, how, shotName, short);
      if (row.gift) return rows.push(row);
    }
    rows.push({ what: label, gift: 'NOTHING OF THE KIND COULD BE AIMED AT' });
  };
  // (Things 6 to 9 m off, in front of him.)
  await first('a pebble grown, the first he sees', near, 'grow', 'visitor_startled');
  await first('another, the second', near, 'grow');
  await first('a third', near, 'grow');
  // Past his reach: untrained, a thing two classes past (furniture, a creature) is refused, and the hero staggers.
  gift.train({ reach: 0 });
  const past = G.things.filter((t) => (t.klass === 'furniture' || t.klass === 'creature') && Math.hypot(t.x - p.x, t.z - p.z) < 14).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, 5);
  go(1.5);
  await first('a thing past his reach, refused', past, 'grow', null, [1.3, 1.8]);
  if (rows[rows.length - 1].mark === undefined) {
    // (Nothing of the kind stands near him here: the gift's telling of a refusal is given by hand, 5 m in front of him.)
    const n = V.seen.length;
    (await import('/src/game/features.ts')).wonders.tell({ kind: 'refuse', klass: 'furniture', x: p.x + Math.sin(p.yaw) * 5, y: 0, z: p.z + Math.cos(p.yaw) * 5 });
    go(0.5);
    rows[rows.length - 1] = { what: 'a refusal 5 m in front of him, TOLD BY HAND (nothing two classes past his reach stands near)', told: V.seen.slice(n).map((s) => `${s.kind} ${s.klass} at ${s.far} m: ${s.took}`), mark: p.state().mark };
  }
  // Out of sight: a pebble sized 30 m off.
  {
    const beforeSeen = V.seen.length;
    gift.release?.(); go(1);
    const { wonders } = await import('/src/game/features.ts');
    wonders.tell({ kind: 'grow', klass: 'pebble', x: p.x - 30, y: 0, z: p.z });
    // And one close behind his back, 8 m: not seen either. And one beside him, 2 m behind: felt.
    wonders.tell({ kind: 'grow', klass: 'pebble', x: p.x - Math.sin(p.yaw) * 8, y: 0, z: p.z - Math.cos(p.yaw) * 8 });
    go(0.5);
    // And one beside him, 2 m behind his back: felt, though not seen.
    wonders.tell({ kind: 'grow', klass: 'pebble', x: p.x - Math.sin(p.yaw) * 2, y: 0, z: p.z - Math.cos(p.yaw) * 2 });
    go(0.5);
    out.unseenAndFelt = V.seen.slice(beforeSeen).map((s) => `${s.kind} ${s.klass} at ${s.far} m: ${s.took}`);
  }
  // The house folded up: all of REACH.
  gift.forget(); gift.train({ reach: 6, hold: 10, count: 6 });
  go(95); // (long enough that he is calm again: the next wonder would startle him as the first did)
  out.calmAgain = { wondered: V.state().wondered };
  const house = G.things.find((t) => t.klass === 'house');
  if (house) {
    const before = { x: p.x, z: p.z, seen: V.seen.length };
    let answer = null;
    for (const short of [3.2, 4, 5, 2.6]) if ((answer = size(house, 'shrink', short))) break;
    // (Should he not have aimed at it here, the gift's own telling is given by hand, and this says so.)
    if (!answer) { (await import('/src/game/features.ts')).wonders.tell({ kind: 'shrink', klass: 'house', x: house.x, y: 0, z: house.z }); answer = { kind: 'TOLD BY HAND: the house was not aimed at' }; }
    let [mark, size0, markAt, heldFor, t] = [null, 0, null, 0, 0];
    for (let i = 0; i < 60 * 7; i++) {
      go(1 / 60); t += 1 / 60;
      const s = p.state();
      if (!mark && s.mark) { mark = s.mark; markAt = r(t); size0 = s.markSize; }
      if (s.mark === 'astonish') heldFor += 1 / 60;
    }
    out.house = { fromHimM: r(Math.hypot(house.x - before.x, house.z - before.z)), aimedAndPressed: answer?.kind ?? null, told: V.seen.slice(before.seen).map((s) => `${s.kind} ${s.klass} at ${s.far} m: ${s.took}`), mark, markSize: size0, markAfterS: markAt, markHeldS: r(heldFor, 1), steppedBackM: r(Math.hypot(p.x - before.x, p.z - before.z)) };
    sound('the house');
    // (Set down again where it stood, so that nothing of this run is left.)
    gift.release?.(); go(3);
  }
  out.gift = rows;
  sound('the gift');
}

// ----- 5. Night: he is gone (he goes while the hero is far off), and back in the morning -----
{
  const hour = g.daytime?.hour;
  g.teleport(POST.x - 45, 0, POST.z + 6);
  const day = g.daytime;
  if (day) {
    day.hour = 22; go(0.5);
    const night = { here: V.state().here, drawn: p.group.visible };
    g.teleport(POST.x - 6, 0, POST.z); go(0.5);
    night.drawnWhenHeComesNear = p.group.visible;
    day.hour = 9; go(0.5);
    const seenAppearing = p.group.visible; // (must not come back while the hero stands there)
    g.teleport(POST.x - 45, 0, POST.z + 6); go(0.5);
    g.teleport(POST.x - 6, 0, POST.z); go(0.5);
    out.night = { ...night, appearsInFrontOfHim: seenAppearing, backByDay: V.state().here && p.group.visible };
    day.hour = hour;
  } else out.night = 'no daytime to set';
  // Far off he costs nothing: neither moved nor drawn.
  g.teleport(POST.x - 70, 0, POST.z); go(0.5);
  out.farOff = { heroIsM: r(far()), drawn: p.group.visible };
  sound('night');
}

KEYS.forEach((k, i) => (kept[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, kept[i])));
out.notANumber = bad.length ? bad.slice(0, 12) : 'none';
return JSON.stringify(out, null, 1);
