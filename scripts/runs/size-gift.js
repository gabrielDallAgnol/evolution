// npm run play -- "?fair&trials&blind" run=scripts/runs/size-gift.js size=160x100
// The gift of size in play (docs/size-gift.md, src/game/gift/sizeGift.ts): he is walked up to a pebble, a log, a
// slime and a boar, and the keys (X bigger, Z smaller) are pressed through the game's own input. Prints what was
// aimed at, the sizes reached, what he had trained before and after, what asking past his reach did to the thing
// and to him, and whether the training is there when the store is read again as a reload reads it.
// `?trials` lays the log; without it the log's part says there is none. `&touch` also presses the two touch buttons.
// `&pics` takes two pictures (scratch/shots/gift_pebble.jpg, gift_boar.jpg; use size=640x400).
// It ends with `notANumber`, which must be `none`. What he had trained in this browser is put back at the end.
g.features.journey?.quiet(); // (no card of the journey: it holds the picture still for over a second, and these are timed)
const Q = new URLSearchParams(location.search);
const G = g.features.sizeGift, H = g.features.gift;
if (!G || !H) throw new Error('the gift is not in this game');
const gift = H.gift;
const r = (n, p = 3) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10 ** p) / 10 ** p : n);
const tr = () => ({ reach: r(gift.training.reach), hold: r(gift.training.hold), count: r(gift.training.count) });
const send = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { send(code, true); g.step(1 / 60, false); send(code, false); };
const kept = localStorage.getItem('spire.gift.v1');
const out = {}, bad = [];
const bones = [];
g.heroModel.traverse((o) => { if (o.isBone) bones.push(o); });
const sound = (where) => {
  for (const t of G.things) if (!Number.isFinite(t.scale + t.x + t.z)) bad.push(`${where}: ${t.id}`);
  for (const s of H.sizeables.list) { s.object.updateMatrixWorld(true); if (s.object.matrixWorld.elements.some((e) => !Number.isFinite(e))) bad.push(`${where}: ${s.id} is drawn nowhere`); }
  if (bones.some((b) => !Number.isFinite(b.quaternion.x + b.position.x + b.scale.x))) bad.push(`${where}: a bone of his`);
  const st = G.state();
  if (st.ring && !Number.isFinite(st.ring.x + st.ring.y + st.ring.z + st.ring.radius)) bad.push(`${where}: the ring`);
};

// Which way W takes him with the camera as it is set here: found by walking, so nothing is assumed of the camera.
const CAM = [0.6, 0.3];
const home = g.level.spawn;
g.teleport(home.x, 0, home.z + 8);
g.setCamera(...CAM);
go(0.3);
const from = { x: g.body.x, z: g.body.z };
hold('KeyW', 0.5);
const way = { x: g.body.x - from.x, z: g.body.z - from.z };
const len = Math.hypot(way.x, way.z);
way.x /= len; way.z /= len;
go(0.5);
/** Stand him `far` metres short of a place and walk him at it for a moment: he ends facing it. */
const walkUpTo = (x, z, far = 1.3) => {
  g.teleport(x - way.x * (far + 0.35), 0, z - way.z * (far + 0.35));
  g.setCamera(...CAM);
  g.step(1 / 60, false);
  hold('KeyW', 0.22);
  go(0.25);
};
const thing = (id) => G.things.find((t) => t.id === id);
const nearest = (prefix) => G.things.filter((t) => t.id.startsWith(prefix)).sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z))[0];
/** Step until a thing's change has ended, and say how its scale went. */
const follow = (id, seconds) => {
  let [peak, low, backAt] = [1, 1, null];
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) {
    g.step(1 / 60, false);
    const k = thing(id)?.scale ?? NaN;
    peak = Math.max(peak, k); low = Math.min(low, k);
    if (backAt === null && i > 5 && !gift.changeOf(id)) { backAt = r((i + 1) / 60, 2); break; }
  }
  return { peak: r(peak), low: r(low), normalAfter: backAt, scale: r(thing(id)?.scale) };
};

out.offered = G.things.reduce((n, t) => ((n[t.id.split(' ')[0]] = (n[t.id.split(' ')[0]] ?? 0) + 1), n), {});
out.keys = { W: { x: r(way.x), z: r(way.z) } };

// ----- 1. A pebble, untrained: aimed at, grown, shrunk back to normal, made small, left to its hold -----
gift.forget(); gift.clear();
const pebble = nearest('pebble');
walkUpTo(pebble.x, pebble.z);
const p = { before: tr(), aimed: G.aimed && { id: G.aimed.id, klass: G.aimed.klass, far: r(G.aimed.far, 2), past: G.aimed.past } };
p.ring = G.state().ring && { radius: r(G.state().ring.radius), colour: G.state().ring.colour.toString(16) };
tap('KeyX'); p.X = G.last && { kind: G.last.kind, size: G.last.size, holds: r(G.last.holds, 2) };
go(0.5); p.big = r(thing(pebble.id).scale); p.dots = G.state().dots; p.dotsShown = +document.getElementById('gift-dots').style.opacity > 0;
if (Q.has('pics')) await shot('gift_pebble');
{ const was = G.last; tap('KeyX'); p.XonBig = (G.last === was ? 'nothing asked' : 'ASKED') + (thing(pebble.id).scale === 2.2 ? ', still big' : ', CHANGED'); }
tap('KeyZ'); p.ZonBig = G.last.kind; go(0.4); p.afterZ = r(thing(pebble.id).scale);
tap('KeyZ'); p.Z = { kind: G.last.kind, size: G.last.size }; go(0.5); p.small = r(thing(pebble.id).scale);
p.held = follow(pebble.id, 8);
go(HUDWAIT()); p.dotsGone = !G.state().dots;
p.after = tr(); p.firsts = G.state().firsts.slice();
function HUDWAIT() { return 3.5; }
sound('pebble');
out.pebble = p;

// ----- 2. Training by use: pebbles grown and left to their hold until REACH is 1 -----
{
  let uses = 0;
  while (gift.training.reach < 1 && uses < 12) { tap('KeyX'); follow(pebble.id, 8); uses++; }
  out.training = { pebblesGrown: uses + 2, now: tr() };
}

// ----- 3. The log (a thing for the hand): within his reach now -----
const log = nearest('log');
if (!log) out.log = 'no log lies here: run with ?trials';
else {
  walkUpTo(log.x, log.z, 1.5);
  const l = { aimed: G.aimed?.id, past: G.aimed?.past, usable: g.level.usables.find((u) => u.label === 'log' && u.object) };
  const u = l.usable; l.usable = u && { height: r(u.height), y: r(u.object.position.y) };
  tap('KeyX'); l.X = { kind: G.last.kind, holds: r(G.last.holds, 2) }; go(0.5);
  l.big = { scale: r(thing(log.id).scale), handHeight: u && r(u.height), y: u && r(u.object.position.y) };
  tap('KeyZ'); go(0.4); tap('KeyZ'); go(0.5);
  l.small = { scale: r(thing(log.id).scale), handHeight: u && r(u.height), y: u && r(u.object.position.y) };
  tap('KeyX'); l.back = follow(log.id, 1); l.usableAfter = u && { height: r(u.height), y: r(u.object.position.y) };
  sound('log');
  out.log = l;
}

// ----- 4. A slime: refused two classes past, then within his reach and resisting -----
const health = () => g.combat.health;
// (The slime with the most room round it: a pebble nearer him than the slime would be what he aims at.)
const alone = (t) => Math.min(...G.things.filter((o) => o.id !== t.id).map((o) => Math.hypot(o.x - t.x, o.z - t.z)));
const slime = G.things.filter((t) => t.id.startsWith('slime')).sort((a, b) => alone(b) - alone(a))[0];
if (slime) {
  const s = {};
  const one = g.slimes.list.find((c) => Math.hypot(c.body.x - slime.x, c.body.z - slime.z) < 0.01);
  const near = () => walkUpTo(one.body.x, one.body.z, 1.2);
  near();
  s.aimed = G.aimed?.id; s.past = G.aimed?.past; s.ring = G.state().ring?.colour.toString(16);
  const h0 = health();
  tap('KeyX');
  s.refused = { kind: G.last?.kind, stagger: G.last?.stagger, heroState: g.controller.state, healthLost: r(h0 - health()), lost: r(G.state().lost, 2), blows: G.state().blows };
  { const was = G.last; tap('KeyX'); s.pressWhileLost = G.last === was ? 'nothing asked' : 'ASKED AGAIN'; }
  s.refused.went = follow(slime.id, 2);
  go(1.5);
  gift.train({ reach: 3 });
  near();
  s.aimedAgain = G.aimed?.id;
  tap('KeyX'); s.done = { kind: G.last?.kind, holds: r(G.last?.holds, 2) };
  go(0.5); s.big = { scale: r(thing(slime.id)?.scale), ownScale: r(one.scale), bodyRadius: r(one.body.radius) };
  s.went = follow(slime.id, 4);
  s.after = { ownScale: r(one.scale), bodyRadius: r(one.body.radius) };
  sound('slime');
  out.slime = s;
} else out.slime = 'no slime about';

// ----- 5. The boar: an overreach one class past (REACH 2), and refused untrained -----
const boar = G.things.filter((t) => t.id.startsWith('boar')).sort((a, b) => alone(b) - alone(a))[0];
if (boar) {
  const b = {};
  const one = g.boars.list.find((c) => Math.hypot(c.body.x - boar.x, c.body.z - boar.z) < 0.01);
  const near = () => { g.combat.health = 100; go(1.2); walkUpTo(one.body.x, one.body.z, 1.6); };
  gift.train({ reach: 2 });
  near();
  b.aimed = G.aimed?.id; b.past = G.aimed?.past; b.ring = G.state().ring?.colour.toString(16);
  let [h0, n0] = [health(), G.state().blows];
  tap('KeyX');
  b.overreach = { kind: G.last?.kind, holds: r(G.last?.holds, 2), stagger: G.last?.stagger, heroState: g.controller.state, healthLost: r(h0 - health()), lost: r(G.state().lost, 2), blow: G.state().blows - n0 };
  if (Q.has('pics')) { go(0.3); await shot('gift_boar'); }
  b.overreach.went = follow(boar.id, 3);
  b.overreach.reachAfter = tr().reach;
  gift.train({ reach: 0 });
  near();
  [h0, n0] = [health(), G.state().blows];
  tap('KeyZ');
  b.refused = { aimed: G.aimed?.id, kind: G.last?.kind, stagger: G.last?.stagger, heroState: g.controller.state, healthLost: r(h0 - health()), blow: G.state().blows - n0 };
  b.refused.went = follow(boar.id, 2);
  b.after = { ownScale: r(one.scale), bodyRadius: r(one.body.radius), drawn: r(one.object.scale.x) };
  sound('boar');
  out.boar = b;
} else out.boar = 'no boar about';

// ----- 6. Touch: the two buttons press the same keys -----
if (Q.has('touch')) {
  const [less, more] = ['KeyZ', 'KeyX'].map((c) => document.querySelector(`#touch-keys [data-code="${c}"]`));
  const t = { buttons: Boolean(less && more) };
  if (more) {
    gift.clear(); go(1);
    walkUpTo(pebble.x, pebble.z);
    const poke = (el) => { el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, bubbles: true })); g.step(1 / 60, false); el.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, bubbles: true })); };
    poke(more); go(0.5); t.plus = r(thing(pebble.id).scale);
    poke(less); go(0.5); poke(less); go(0.5); t.minusTwice = r(thing(pebble.id).scale);
  }
  out.touch = t;
}

// ----- 7. Kept: what he has trained, read again from the browser's store as a reload reads it -----
{
  gift.train({ reach: 1.5, hold: 2.25, count: 2 });
  const { Gift } = await import('/src/game/gift/sizing.ts');
  const again = new Gift({ store: localStorage }).training;
  out.kept = { stored: localStorage.getItem('spire.gift.v1'), readAgain: again, same: again.reach === 1.5 && again.hold === 2.25 && again.count === 2 };
}
gift.clear(); go(0.2);
if (kept === null) localStorage.removeItem('spire.gift.v1'); else localStorage.setItem('spire.gift.v1', kept);
sound('end');
out.notANumber = bad.length ? bad : 'none';
return out;
