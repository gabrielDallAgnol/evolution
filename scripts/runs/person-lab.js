// npm run play -- "?person&blind" run=scripts/runs/person-lab.js size=160x100
// A person in the person lab (docs/people.md, src/game/people/person.ts): that one stands whole, breathes, blinks,
// turns head and then body to watch a point, walks 3 m and back with the hero's baked walk (how far the foot that is
// down slides), steps back without turning, does each act and shows each mark; then one, five and twenty of them:
// what a frame draws and what their own frame costs the processor. Says at the end whether anything was no number.
// `&pics` (use size=900x600) takes pictures: scratch/shots/person_one.jpg, person_five.jpg, person_twenty.jpg,
// person_marks_sheet.jpg and person_walk_sheet.jpg.
for (let i = 0; i < 1200 && !window.__PERSON__?.ready; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__PERSON__;
if (!P) throw new Error('the person lab did not come');
const THREE = await import('/scripts/runs/three.js');
P.manual = true;
const Q = new URLSearchParams(location.search);
const pics = Q.has('pics');
const F = 1 / 60;
const r = (n, p = 3) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : n);
const out = {}, bad = [];
const sound = (where) => {
  P.people.forEach((p, k) => {
    p.group.updateMatrixWorld(true);
    p.group.traverse((o) => { if (o.matrixWorld.elements.some((e) => !Number.isFinite(e))) bad.push(`${where}: person ${k} ${o.name || o.type} is drawn nowhere`); });
    for (const v of Object.values(p.state())) if (typeof v === 'number' && !Number.isFinite(v)) bad.push(`${where}: person ${k} state`);
  });
};
const picture = async (name, view) => { if (!pics) return; P.view(view); P.draw(); await shot(name); };
const at = (bone) => bone.getWorldPosition(new THREE.Vector3());

// ----- 1. One person: whole, breathing, blinking -----
await P.count(1);
const one = P.people[0];
const bone = (end) => [...one.bones.values()].find((b) => new RegExp(end + '$').test(b.name));
const [chest, head, hips, footL, footR] = ['Spine2', 'Head', 'Hips', 'LeftToeBase', 'RightToeBase'].map(bone);
out.one = { bones: one.bones.size, triangles: one.triangles, hair: one.hair ? one.hair.style : null, look: one.lookWorn };
{
  let [lo, hi, blinks, shut, was] = [Infinity, -Infinity, 0, 0, 0];
  let headLo = Infinity, headHi = -Infinity;
  for (let i = 0; i < 16 * 60; i++) {
    P.step(F);
    const y = at(chest).y;
    lo = Math.min(lo, y); hi = Math.max(hi, y);
    const hy = at(head).y; headLo = Math.min(headLo, hy); headHi = Math.max(headHi, hy);
    const lid = one.lid.value;
    if (lid > 0.5 && was <= 0.5) blinks++;
    shut = Math.max(shut, lid);
    was = lid;
  }
  out.standing = { seconds: 16, chestRisesMm: r((hi - lo) * 1000, 1), headMovesMm: r((headHi - headLo) * 1000, 1), headHigh: r(headHi), hipsHigh: r(at(hips).y), blinks, lidMost: r(shut) };
  sound('standing');
}
await picture('person_one', 'one');
if (pics) { await picture('person_face', 'face'); }

// ----- 2. Watching a point: the head first, the body when it is far round -----
{
  // (His standing looks about a little by itself. So a twin is made, the same person at the same moment of the same
  // standing, who watches nothing: the head's turn is read against the twin's.)
  const { Person } = await import('/src/game/people/person.ts');
  const twin = await Person.make(one.lookWorn, 1);
  P.scene.add(twin.group);
  one.stand.time = twin.stand.time = 0;
  const both = (s) => { for (let i = 0; i < Math.round(s * 60); i++) { P.step(F); twin.update(F); } };
  const twinHead = [...twin.bones.values()].find((b) => /Head$/.test(b.name));
  const facing = () => { const v = new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()).multiply(twinHead.getWorldQuaternion(new THREE.Quaternion()).invert())); return Math.atan2(v.x, v.z); };
  const ahead = 0;
  const rows = [];
  for (const deg of [30, 70, 150, -120]) {
    one.place(0, 0, 0); one.watch(null); both(1.5);
    const a = (deg * Math.PI) / 180;
    one.watch({ x: Math.sin(a) * 4, y: 1.5, z: Math.cos(a) * 4 });
    let most = 0, was = facing(), reachedIn = null;
    for (let i = 0; i < 240; i++) {
      both(F);
      const f = facing();
      most = Math.max(most, Math.abs(Math.atan2(Math.sin(f - was), Math.cos(f - was))) / F);
      was = f;
      const off = Math.atan2(Math.sin(f - ahead - a), Math.cos(f - ahead - a));
      if (reachedIn === null && Math.abs(off) < 0.09) reachedIn = r((i + 1) * F, 2);
    }
    const f = facing();
    rows.push({ pointAtDeg: deg, headOffByDeg: r((Math.atan2(Math.sin(f - ahead - a), Math.cos(f - ahead - a)) * 180) / Math.PI, 1), bodyTurnedDeg: r((one.yaw * 180) / Math.PI, 1), headOnBodyDeg: r((one.state().look * 180) / Math.PI, 1), within5degAfterS: reachedIn, headFastestDegS: r((most * 180) / Math.PI, 0) });
  }
  out.watching = rows;
  one.watch(null); one.place(0, 0, 0); P.step(1);
  twin.remove();
  sound('watching');
}

// ----- 3. Walking 3 m and back; then a step back. The foot that is lower is taken as down: how far it slides. -----
const slideOver = (frames, each) => {
  let [slid, most, was] = [0, 0, null];
  for (let i = 0; i < frames; i++) {
    P.step(F);
    each?.(i);
    const [l, rr] = [at(footL), at(footR)];
    const down = l.y < rr.y ? ['L', l] : ['R', rr];
    if (was && was[0] === down[0] && Math.abs(l.y - rr.y) > 0.03) {
      const d = Math.hypot(down[1].x - was[1].x, down[1].z - was[1].z);
      slid += d; most = Math.max(most, d);
    }
    was = down;
  }
  return { slidM: r(slid), mostInAFrameMm: r(most * 1000, 1) };
};
{
  one.place(0, 0, 0);
  P.walk();
  let far = 0, frames = 0, i = 0;
  const feet = slideOver(60 * 12, () => { far = Math.max(far, one.z); if (one.moving) frames = ++i; else i += 0; });
  let n = 0; // (count how long it took by doing it again)
  one.place(0, 0, 0); P.walk();
  while (one.moving && n < 2000) { P.step(F); n++; if (pics && n % 12 === 0 && n <= 96) { P.view('side'); P.draw(); await shot(`person_walk_${String(n).padStart(3, '0')}`); } }
  // (The same walk at the pace it was made at, to tell what the measure itself reads as sliding.)
  const pace = one.pace;
  one.pace = one.walkMade ?? 1.71;
  one.place(0, 0, 0); one.walkTo({ x: 0, z: 30 }); P.step(1);
  const asMade = slideOver(240);
  one.pace = pace;
  one.place(0, 0, 0); one.walkTo({ x: 0, z: 30 }); P.step(1);
  const straight = slideOver(240);
  one.place(0, 0, 0);
  out.walkStraight4s = { atItsOwnPace: { pace: r(one.walkMade), ...asMade }, atHisPace: { pace, ...straight } };
  out.walk = { wentM: r(far), tookS: r(n * F, 2), pace: one.pace, endsAt: [r(one.x), r(one.z)], facesDeg: r((one.yaw * 180) / Math.PI, 0), ...feet };
  if (pics) await sheet('person_walk', 4, 0.9);
  P.step(0.6);
  sound('walk');
  one.place(0, 0, 0); P.step(0.4);
  P.stepBack();
  let m = 0; const z0 = one.z;
  const back = slideOver(120, () => { if (one.moving) m++; });
  out.stepBack = { wentM: r(z0 - one.z), tookS: r(m * F, 2), turnedDeg: r((one.yaw * 180) / Math.PI, 1), ...back };
  sound('step back');
}

// ----- 4. Acts and marks -----
out.acts = {};
for (const name of ['flinch', 'peer', 'think']) {
  one.place(0, 0, 0); P.step(0.5);
  const [h0, hip0] = [at(head), at(hips)];
  P.act(name);
  let [headMost, hipsDrop, lasted] = [0, 0, 0];
  for (let i = 0; i < 60 * 10; i++) {
    P.step(F);
    if (one.state().act) lasted = (i + 1) * F;
    headMost = Math.max(headMost, at(head).distanceTo(h0));
    hipsDrop = Math.max(hipsDrop, hip0.y - at(hips).y);
    if (pics && name !== 'think' && i === (name === 'flinch' ? 14 : 150)) { P.view('one'); P.draw(); await shot(`person_act_${name}`); }
  }
  out.acts[name] = { lastedS: r(lasted, 2), headMovedCm: r(headMost * 100, 1), hipsDroppedCm: r(hipsDrop * 100, 1), backToStandingCm: r(at(head).distanceTo(h0) * 100, 1) };
  sound(name);
}
out.marks = {};
for (const kind of P.marks) {
  P.mark(kind, 1.2, kind === 'astonish' ? 1.8 : 1);
  P.step(0.5);
  const sprite = one.group.children.find((c) => c.isSprite);
  const over = sprite.getWorldPosition(new THREE.Vector3()).y - one.headAt(new THREE.Vector3()).y;
  if (pics) { P.view('mark'); P.draw(); await shot(`person_marks_${kind}`); }
  const shown = one.state().mark;
  P.step(1);
  out.marks[kind] = { shown, sizeM: r(sprite.scale.x), overHeadM: r(over), goneAfter: one.state().mark === null && !sprite.visible };
}
if (pics) await sheet('person_marks', 6, 0.5);
sound('marks');

// ----- 5. None, one, five, twenty: what a frame draws, and their own frame's cost -----
out.crowd = [];
const info = P.renderer.info;
for (const n of [0, 1, 5, 20]) {
  const t0 = performance.now();
  const have = await P.count(n);
  const madeMs = performance.now() - t0;
  P.view('all');
  P.step(0.2);
  P.draw();
  const drawn = { draws: info.render.calls, triangles: info.render.triangles };
  if (n === 5) await picture('person_five', 'all');
  if (n === 20) await picture('person_twenty', 'all');
  if (n) P.walk();
  const t = performance.now();
  P.step(3);
  const ms = (performance.now() - t) / 180;
  // (Drawn lightly: no ink line, no shadow cast.)
  for (const p of P.people) p.detail(false);
  P.step(F); P.draw();
  const light = { draws: info.render.calls, triangles: info.render.triangles };
  for (const p of P.people) p.detail(true);
  out.crowd.push({ people: have, madeInMs: r(madeMs, 0), ...drawn, drawnLightly: light, ownFrameMs: r(ms, 3), geometries: info.memory.geometries, textures: info.memory.textures });
  sound(`crowd of ${n}`);
}
out.notANumber = bad.length ? bad.slice(0, 12) : 'none';
return JSON.stringify(out, null, 1);
