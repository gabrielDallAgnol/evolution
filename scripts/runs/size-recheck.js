// npm run play -- "?fair&trials&blind" run=scripts/runs/size-recheck.js size=160x100
// The second review of the gift (docs/size-gift.md, "The second review"): what it mended, each asked for a number.
// 1. refusal   untrained, the first thing he tries is far past him (a boulder stands in for it: class `land`, four past
//              REACH 0). It is refused; the journey must draw no card and count no step. Then a pebble: the first card.
// 2. saves     every key the gift keeps in the browser filled with what cannot be read (broken JSON, a string, numbers
//              that are none): each must read back as its start, and throw nothing.
// It ends with `faults` and `notANumber`, which must be `none`. What was kept in this browser is put back at the end.
const { Gift, loadTraining, GIFT_KEY } = await import('/src/game/gift/sizing.ts');
const { readHousePlace, PLACE_KEY } = await import('/src/game/home/house.ts');
const H = g.features.gift, G = g.features.sizeGift, J = g.features.journey;
if (!H || !G || !J) throw new Error('the gift, sizeGift or the journey is not in this game');
const gift = H.gift;
const faults = [];
const bad = [];
const num = (name, n) => { if (typeof n !== 'number' || Number.isNaN(n)) bad.push(name); return n; };
const KEYS = [GIFT_KEY, PLACE_KEY, 'spire.journey.v1', 'spire.smallbuilds.v1'];
const keptBefore = KEYS.map((k) => localStorage.getItem(k));
const trainedBefore = { ...gift.training };
const out = {};

// ----- 1. A refusal is no first use -----
J.forget();
J.quiet(false);
gift.clear();
gift.train({ reach: 0, hold: 0, count: 1 });
g.step(1 / 60, false);
const before = J.state();
// (Asked of the gift itself, as sizeGift.ts does of a thing aimed at: the land is offered to it from the start, only not aimed at.)
const tree = H.sizeables.list.find((t) => t.klass === 'land') ?? H.sizeables.list.find((t) => t.klass === 'furniture' || t.klass === 'creature');
const asked = tree ? H.sizeables.ask(tree.id, 'big') : null;
for (let i = 0; i < 150; i++) g.step(1 / 60, false);
const afterRefusal = J.state();
out.refusal = { thing: tree?.id ?? null, klass: tree?.klass ?? null, answer: asked?.kind ?? null, stepsBefore: before.done.length, stepsAfter: afterRefusal.done.length, cardsAfter: afterRefusal.cards.reduce((a, b) => a + b, 0), waiting: afterRefusal.waiting };
if (asked?.kind !== 'refused') faults.push(`the thing far past him was not refused (${asked?.kind})`);
if (afterRefusal.done.length !== 0 || afterRefusal.waiting !== null || out.refusal.cardsAfter !== 0) faults.push('a refusal counted as the first use of the gift');
const pebble = H.sizeables.list.find((t) => t.klass === 'pebble');
const first = pebble ? H.sizeables.ask(pebble.id, 'big') : null;
for (let i = 0; i < 240; i++) g.step(1 / 60, false);
const afterPebble = J.state();
out.pebble = { thing: pebble?.id ?? null, answer: first?.kind ?? null, steps: afterPebble.done, cards: afterPebble.cards.reduce((a, b) => a + b, 0), reach: num('reach', gift.training.reach) };
if (first?.kind !== 'done') faults.push(`the pebble was not changed (${first?.kind})`);
if (!afterPebble.done.includes(0) || out.pebble.cards !== 1) faults.push('the pebble did not draw the first card, once');
gift.release();
for (let i = 0; i < 60; i++) g.step(1 / 60, false);

// ----- 2. Saves that cannot be read -----
const START = { reach: 0, hold: 0, count: 1 };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rows = [];
for (const text of ['{', 'null', '"a string"', '[1,2]', '{"reach":"7","hold":null,"count":-3}', '{"reach":1e999,"hold":-1e999,"count":0.5}', '']) {
  localStorage.setItem(GIFT_KEY, text);
  let got, threw = false;
  try { got = loadTraining(localStorage); } catch { threw = true; }
  const ok = !threw && same(got, START);
  rows.push({ key: 'gift', kept: text, read: threw ? 'threw' : got, ok });
  if (!ok) faults.push(`training kept as ${text} did not read as the start`);
  if (got) for (const k of Object.keys(got)) num(`training.${k}`, got[k]);
}
{
  localStorage.setItem(GIFT_KEY, '{"reach":99,"hold":99,"count":99}');
  const got = loadTraining(localStorage);
  const ok = same(got, { reach: 6, hold: 10, count: 6 });
  rows.push({ key: 'gift', kept: 'all 99', read: got, ok });
  if (!ok) faults.push('training over the top was not held to the top');
}
for (const text of ['{', 'null', '"x"', '{"x":"1","z":2}', '{"x":null,"z":0}', '{"x":1e999,"z":0}', '{"x":9000,"z":9000}', '']) {
  localStorage.setItem(PLACE_KEY, text);
  let got, threw = false;
  try { got = readHousePlace(localStorage); } catch { threw = true; }
  const ok = !threw && got === null;
  rows.push({ key: 'house place', kept: text, read: threw ? 'threw' : got, ok });
  if (!ok) faults.push(`a house place kept as ${text} was taken for a place`);
}
for (const text of ['{', 'null', '{"done":"all"}', '{"done":[0,1.5,-1,99,"2",null]}']) {
  localStorage.setItem('spire.journey.v1', text);
  let got, threw = false;
  try { got = J.reread(); } catch { threw = true; }
  const ok = !threw && same(got, text.includes('[0,') ? [0] : []);
  rows.push({ key: 'journey', kept: text, read: threw ? 'threw' : got, ok });
  if (!ok) faults.push(`the journey kept as ${text} was read as ${JSON.stringify(got)}`);
}
if (g.features.smallBuild) {
  for (const text of ['{', 'null', '{"things":7}', '[{"plan":"no such plan","x":"a"}]', '{"version":1,"things":[{"plan":"stool","x":null,"z":1e999,"foot":0,"yaw":0},7,null,{"plan":"no such plan","x":1,"z":1,"foot":0,"yaw":0}]}']) {
    localStorage.setItem('spire.smallbuilds.v1', text);
    let got, threw = false;
    try { got = g.features.smallBuild.reread(); } catch (e) { threw = String(e); }
    const things = threw ? [] : g.features.smallBuild.things;
    for (const t of things) for (const k of ['x', 'z', 'foot', 'scale', 'mass']) num(`toy.${k}`, t[k]);
    const ok = !threw && things.length === 0;
    rows.push({ key: 'small build', kept: text, read: threw || got, ok });
    if (!ok) faults.push(`things built small kept as ${text} broke the read`);
  }
}
out.saves = rows;

// ----- Put back -----
KEYS.forEach((k, i) => (keptBefore[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, keptBefore[i])));
gift.clear();
gift.train(trainedBefore);
J.reread();
g.features.smallBuild?.reread();
for (let i = 0; i < 10; i++) g.step(1 / 60, false);
num('hero.x', g.body.x); num('hero.z', g.body.z);
return { ...out, faults: faults.length ? faults : 'none', notANumber: bad.length ? bad : 'none' };
