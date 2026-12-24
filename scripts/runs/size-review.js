// npm run play -- "?fair&trials&blind" run=scripts/runs/size-review.js size=160x100
// What a review of the gift asked that the other size runs do not (docs/size-gift.md, "The review"):
// 1. Saves that cannot be read: every kind of rubbish under `spire.gift.v1` and `spire.smallbuilds.v1` must be read
//    as nothing, with no error and nothing half made.
// 2. The gift unused: over two seconds of play with nothing sized, the level's blockers and things must not change in
//    number, no thing offered may have a solid part, and every thing offered must be at scale exactly 1.
// 3. A log made big and let go: its blockers come, and are all gone again.
// It ends with `faults`, which must be `none`. What was kept in this browser is put back at the end.
g.features.journey?.quiet(); // (no card of the journey: it holds the picture still for over a second, and these are timed)
const { Gift, loadTraining, START } = await import('/src/game/gift/sizing.ts');
const G = g.features.sizeGift, H = g.features.gift, B = g.features.smallBuild;
if (!G || !H || !B) throw new Error('the gift or the small build is not in this game');
const KEYS = ['spire.gift.v1', 'spire.smallbuilds.v1'];
const kept = KEYS.map((k) => localStorage.getItem(k));
const out = {}, faults = [];
const go = (seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) g.step(1 / 60, false); };

// ----- 1. Saves that cannot be read -----
const RUBBISH = ['', '{', 'null', '5', '"x"', '[]', '{"reach":"x","hold":null,"count":1e999}', '{"reach":-4,"hold":99,"count":0}', '{"reach":{"a":1}}'];
out.training = RUBBISH.map((text) => {
  localStorage.setItem('spire.gift.review', text);
  let read;
  try {
    read = loadTraining(localStorage, 'spire.gift.review');
    const again = new Gift({ store: localStorage, key: 'spire.gift.review' }).training;
    if (JSON.stringify(read) !== JSON.stringify(again)) faults.push(`training ${text}: read two ways`);
  } catch (e) {
    faults.push(`training ${text}: ${e.message}`);
    return `${text}: threw`;
  }
  const fine = [read.reach, read.hold, read.count].every(Number.isFinite) && read.reach >= 0 && read.reach <= 6 && read.hold >= 0 && read.hold <= 10 && read.count >= 1 && read.count <= 6;
  if (!fine) faults.push(`training ${text}: read as ${JSON.stringify(read)}`);
  return `${text || '(empty)'}: ${read.reach}, ${read.hold}, ${read.count}`;
});
localStorage.removeItem('spire.gift.review');
out.start = START;

const BUILDS = ['', '{', 'null', '7', '"x"', '[]', '{"version":1}', '{"version":1,"things":5}', '{"version":1,"things":[null]}', '{"version":1,"things":[{"plan":"nothing","x":0,"z":0,"foot":0,"yaw":0}]}',
  '{"version":1,"things":[{"plan":"stool","x":"a","z":0,"foot":0,"yaw":0}]}', '{"version":1,"things":[{"plan":"stool","x":null,"z":1,"foot":0,"yaw":0,"set":true}]}', '{"version":2,"things":[]}'];
B.forget();
out.builds = BUILDS.map((text) => {
  localStorage.setItem('spire.smallbuilds.v1', text);
  let back;
  try {
    back = B.reread();
    go(0.1);
  } catch (e) {
    faults.push(`small builds ${text}: ${e.message}`);
    return `${text}: threw`;
  }
  if (back !== 0) faults.push(`small builds ${text}: ${back} things came of it`);
  return `${text || '(empty)'}: ${back}`;
});
B.forget();

// ----- 2. The gift unused -----
H.gift.clear();
go(0.2);
const count = () => ({ blockers: g.level.blockers.length, usables: g.level.usables.length });
const before = count();
go(2);
const after = count();
const things = G.things;
out.unused = { before, after, offered: things.length, withASolidPart: things.filter((t) => t.blockers > 0).map((t) => t.id), notAtOne: things.filter((t) => t.scale !== 1).map((t) => t.id), held: H.gift.all.length };
if (before.blockers !== after.blockers || before.usables !== after.usables) faults.push('the level changed with the gift unused');
if (out.unused.withASolidPart.length || out.unused.notAtOne.length || out.unused.held) faults.push('a thing is not as it was with the gift unused');
if (things.some((t) => !Number.isFinite(t.scale + t.x + t.z + t.mass + t.radius + t.height))) faults.push('a thing offered has a number that is none');

// ----- 3. A log made big, and let go -----
const log = things.find((t) => t.id.startsWith('log'));
if (log) {
  const was = H.gift.training;
  H.gift.train({ reach: 1, hold: 0, count: 1 });
  const asked = H.sizeables.ask(log.id, 'big');
  go(1);
  const big = { asked: asked?.kind, scale: G.things.find((t) => t.id === log.id).scale, itsBlockers: G.things.find((t) => t.id === log.id).blockers, inLevel: g.level.blockers.length - before.blockers };
  H.gift.release(log.id);
  go(1);
  const again = { scale: G.things.find((t) => t.id === log.id).scale, itsBlockers: G.things.find((t) => t.id === log.id).blockers, inLevel: g.level.blockers.length - before.blockers };
  out.log = { big, again };
  if (big.itsBlockers < 1 || big.inLevel !== big.itsBlockers) faults.push('a big log is not in the way');
  if (again.scale !== 1 || again.itsBlockers !== 0 || again.inLevel !== 0) faults.push('a log let go of left something behind');
  H.gift.train(was);
} else out.log = 'no log here (add ?trials)';

H.gift.clear();
KEYS.forEach((k, i) => (kept[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, kept[i])));
out.faults = faults.length ? faults : 'none';
return out;
