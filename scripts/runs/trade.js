// npm run play -- "?fair&trials&blind" run=scripts/runs/trade.js size=160x100   (&pics with size=900x600)
// The stall (docs/people.md, src/game/people/trade.ts): the peddler's cloth of doll's-house furniture and the one coin.
// It tries: too poor to buy; a log sold (first of its kind, then again for less); a log made big and sold (a marvel);
// a toy bought with T through the game's own input, standing by it; that the toy is a toy of the small build (carried,
// refused past his reach, grown for good at REACH 2); and what the browser keeps. Ends with `faults` and `notANumber`.
g.features.journey?.quiet();
const Q = new URLSearchParams(location.search);
const T = g.features.trade, V = g.features.visitor, S = g.features.smallBuild, gift = g.features.gift?.gift;
if (!T || !V || !S) throw new Error('the stall, the peddler or the small build is not in this game');
const { POST } = await import('/src/game/people/visitor.ts');
const THREE = await import('/scripts/runs/three.js');
const send = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { send(code, true); g.step(1 / 60, false); send(code, false); };
const KEYS = ['spire.coins.v1', 'spire.gift.v1', 'spire.smallbuilds.v1', 'spire.journey.v1'];
const kept = KEYS.map((k) => localStorage.getItem(k));
const out = {}, faults = [], bad = [];
const num = (where, ...v) => v.forEach((n) => Number.isFinite(n) || bad.push(where));
for (let i = 0; i < 600 && !V.person; i++) await new Promise((res) => setTimeout(res, 100));
while (!g.house.loaded) go(0.2);
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};
T.forget(); S.forget(); gift.train({ reach: 0, hold: 0, count: 1 });
const wares = T.wares();
out.wares = wares.map((w) => `${w.plan} ${w.price}`);
const cloth = { x: POST.x - 1.25, z: POST.z + 0.15 };
const stand = (x, z) => { g.teleport(x, 0, z); go(0.3); };
stand(cloth.x - 1.6, cloth.z);
out.open = T.state().open;
if (!out.open) faults.push('the stall is not open at noon');

// Too poor.
stand(wares[0].x, wares[0].z + 0.8);
out.near = T.state().near;
const poor = T.buy(0);
out.poor = { coins: T.coins, answer: poor, mark: V.person.state().mark ?? null };
if (poor !== 'too dear') faults.push(`with ${T.coins} coins the first toy was "${poor}"`);

// A log laid by the cloth and sold; and a second; and one made big.
const lay = (dx, scale = 1) => {
  const u = { kind: 'carry', label: 'log', material: 'log', species: 'oak', x: cloth.x + dx, z: cloth.z + 1.1, radius: 0.2, height: 0.11, object: new THREE.Group() };
  if (scale !== 1) u.scale = scale;
  u.object.position?.set(u.x, 0.11, u.z);
  g.level.group.add(u.object);
  g.level.usables.push(u);
  return u;
};
stand(cloth.x, cloth.z + 1.9);
const usablesBefore = g.level.usables.length;
lay(0); const first = T.sell();
lay(0); const second = T.sell();
lay(0); const third = T.sell();
lay(0, 2.2); const big = T.sell();
out.logs = { first, second, third, big, coins: T.coins, sold: T.state().sold, usablesLeft: g.level.usables.length - usablesBefore };
if (!(first > second && second >= third && third >= 1)) faults.push(`a log sold for ${first}, ${second}, ${third}: it should fall and never reach nothing`);
if (!(big > first)) faults.push(`a big log (${big}) is worth no more than the first log (${first})`);
if (out.logs.usablesLeft !== 0) faults.push('a sold thing is still in the level');
num('coins', T.coins, first, second, third, big);

// Buy the first toy with T, through the game's input, standing by it.
T.give(40);
stand(wares[0].x, wares[0].z + 0.8);
const before = T.coins, toysBefore = S.things.length;
tap('KeyT'); go(0.2);
const toy = S.things[S.things.length - 1];
out.bought = { paid: before - T.coins, price: wares[0].price, toys: S.things.length - toysBefore, plan: toy?.plan, set: toy?.set, drawn: toy?.drawn, height: toy?.height, gone: !T.wares()[0].there };
if (out.bought.paid !== wares[0].price || out.bought.toys !== 1) faults.push('T by a toy did not buy exactly one');
if (toy?.set) faults.push('a bought toy came full size');
// (Pressed again where he stands, the ring is under the next toy along, and that one is bought: never the same one.)
tap('KeyT'); go(0.2);
out.again = S.things.slice(toysBefore).map((t) => t.plan);
if (new Set(out.again).size !== out.again.length) faults.push('the same toy was bought twice');

// It is a toy of the gift: refused untrained, the thing itself at REACH 2.
if (toy) {
  const untrained = gift.ask(toy.id, 'furniture', 'big');
  go(2.5);
  gift.train({ reach: 2 });
  const trained = gift.ask(toy.id, 'furniture', 'big');
  go(1.2);
  const now = S.things.find((t) => t.id === toy.id);
  out.grown = { untrained: untrained?.kind ?? JSON.stringify(untrained), trained: trained?.kind ?? JSON.stringify(trained), set: now?.set, height: now?.height };
  if (!now?.set) faults.push('at REACH 2 the bought toy did not become the thing itself');
  num('toy', now?.height, now?.x, now?.z);
}

// Kept.
const store = JSON.parse(localStorage.getItem('spire.coins.v1'));
out.kept = store;
if (store.coins !== T.coins) faults.push('the coins kept are not the coins he has');
if (Q.has('pics')) {
  T.forget(); stand(cloth.x - 0.9, cloth.z + 1.3); go(1);
  const cam = g.camera, was = { p: cam.position.clone(), q: cam.quaternion.clone() };
  cam.position.set(cloth.x - 0.4, 1.45, cloth.z + 2.9); cam.lookAt(cloth.x + 0.3, 0.7, cloth.z - 0.3); cam.updateMatrixWorld();
  (g.draw ?? (() => g.renderer.render(g.scene, cam)))();
  window.shots.stall = g.renderer.domElement.toDataURL('image/jpeg', 0.9);
  cam.position.copy(was.p); cam.quaternion.copy(was.q);
}
KEYS.forEach((k, i) => (kept[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, kept[i])));
out.faults = faults.length ? faults : 'none';
out.notANumber = bad.length ? bad : 'none';
return out;
