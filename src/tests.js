/* Tests that run the same in a browser (tests.html) and in Node (node tools/test.js). No DOM, no pictures. */
(function (EV) {
  'use strict';
  const D = EV.D, Sim = EV.Sim, T = (EV.tests = []);
  const test = (name, fn) => T.push({ name, fn });
  const ok = (c, msg) => { if (!c) throw new Error(msg || 'not so'); };
  const near = (a, b, e, msg) => ok(Math.abs(a - b) <= e, (msg || 'not near') + ': ' + a + ' against ' + b);
  const STOP = { x: 0, y: 0, act: false };
  const key = s => JSON.stringify([s.why, Math.round(s.t * 10), s.wild.n, s.wild.F.toFixed(4), s.pack.n, s.tally.kills, s.tally.bitten, s.tally.wildBorn, s.tally.burnt]);
  /* a valley with the man alone in it: nothing to hunt him, nothing to hunt */
  function alone(seed) { const W = Sim.create(seed, {}); W.wolves.length = 0; W.prey.length = 0; for (const b of W.burrows) b.inside = 0; W.herds.length = 0; return W; }
  const run = (W, s, inp) => { const n = Math.round(s / D.DT); for (let i = 0; i < n && !W.over; i++) { Sim.step(W, typeof inp === 'function' ? inp(W) : inp || STOP); W.ev.length = 0; } return W; };

  test('the same seed and the same hand give the same year', () => {
    const a = EV.runYear(11, 'baiter', { maxT: 150 }), b = EV.runYear(11, 'baiter', { maxT: 150 });
    ok(key(a) === key(b), key(a) + ' against ' + key(b));
    const c = EV.runYear(12, 'baiter', { maxT: 150 });
    ok(key(a) !== key(c), 'another seed gave the same year');
  });

  test('nothing leaves the valley, nothing is a number gone wrong', () => {
    const W = Sim.create(5, {}), mem = EV.botMem(5);
    for (let i = 0; i < 200 / D.DT && !W.over; i++) {
      Sim.step(W, EV.botStep(W, mem, 'keeper')); W.ev.length = 0;
      if (i % 20) continue;
      const P = W.player;
      ok(isFinite(P.x) && isFinite(P.y), 'the man is nowhere');
      ok(Math.hypot(P.x, P.y) <= W.R + 1, 'the man left the valley');
      ok(P.pouch >= 0 && P.pouch <= P.pouchMax, 'pouch ' + P.pouch);
      ok(P.hp <= P.hpMax, 'more hearts than he has');
      for (const a of W.wolves) { if (a.dead) continue; ok(isFinite(a.x) && isFinite(a.y) && isFinite(a.h), 'a wolf is nowhere'); ok(Math.hypot(a.x, a.y) <= W.R + 60, 'a wolf left the valley'); }
    }
  });

  test('who eats, breeds: no litter without two fed wolves, and no wolf from a clock', () => {
    for (const seed of [2, 3]) {
      const s = EV.runYear(seed, 'ghost', { maxT: 300 }), m = s.tally.meals;
      ok(s.tally.litters * 2 <= m.own + m.left + m.kin + m.bite + m.fire, 'more litters than meals allow');
      ok(s.tally.wildBorn > 0, 'a fed valley bore no pups');
    }
    const W = Sim.create(4, {});
    W.prey.length = 0; W.herds.length = 0; for (const b of W.burrows) b.inside = 0;
    W.player.dead = true;
    /* pups already in the dens and litters already carried may still come; after that, with nothing to eat, none */
    run(W, 60); const born = W.tally.wildBorn; run(W, 240);
    ok(W.tally.wildBorn === born, 'pups were born in a valley with nothing to eat: ' + born + ' then ' + W.tally.wildBorn);
  });

  test('fear is inherited distance, and hunger eats it', () => {
    const W = Sim.create(1, {}), a = W.wolves.find(w => !w.pup && !w.dog);
    a.scare = 0; a.rage = false;
    a.h = 0; near(Sim.fearNow(W, a), D.wolf.fearD(a.F), 0.001, 'fed');
    a.h = D.wolf.hGone; near(Sim.fearNow(W, a), 0, 0.001, 'starving');
    a.h = D.wolf.hGone / 2; ok(Sim.fearNow(W, a) < D.wolf.fearD(a.F) && Sim.fearNow(W, a) > 0, 'between');
  });

  test('a pup is the middle of its parents, give or take', () => {
    const W = Sim.create(9, {}), ga = [0.2, 0.2, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.1, 0.1], gb = [0.8, 0.8, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.1, 0.1];
    let sum = 0; const n = 2000;
    for (let i = 0; i < n; i++) { const g = Sim.breed(W, ga, gb); sum += (g[0] + g[1]) / 2; ok(g[0] >= 0 && g[0] <= 1 && g[1] >= 0 && g[1] <= 1, 'a gene out of range'); }
    near(sum / n, 0.5, 0.03, 'mean Fear of 2000 pups');
  });

  test('one tap: bait while walking, a fire while still, and walking stands him up', () => {
    const W = alone(3), P = W.player, had = P.pouch;
    run(W, 0.5, { x: 1, y: 0, act: false });
    ok(P.x > 30, 'he did not walk');
    Sim.step(W, { x: 1, y: 0, act: true }); W.ev.length = 0;
    ok(P.pouch === had - 1 && W.meat.length === 1 && !P.sitting, 'no bait dropped');
    run(W, 0.3, STOP);
    Sim.step(W, { x: 0, y: 0, act: true }); W.ev.length = 0;
    ok(P.sitting, 'he did not kneel');
    run(W, 0.2, { x: 0, y: 1, act: false });
    ok(!P.sitting, 'he did not stand');
  });

  test('the man eats too: an empty pouch starves him', () => {
    const W = alone(6), P = W.player;
    P.pouch = 1; run(W, D.player.eatEvery + 0.5);
    ok(P.pouch === 0 && P.hp === P.hpMax, 'he did not eat his portion');
    /* the first heart goes when the next meal falls due, the rest each starveEvery after */
    run(W, D.player.eatEvery + D.player.starveEvery * 2);
    ok(P.hp === P.hpMax - 3, 'hunger took ' + (P.hpMax - P.hp) + ' hearts, not 3');
    run(W, D.player.starveEvery * 12);
    ok(W.over && W.over.why === 'starved', 'he did not starve');
  });

  test('the fire burns what lies by it to bones', () => {
    const W = alone(8), P = W.player;
    P.pouch = P.pouchMax;
    /* a carcass by him burns; meat he laid down himself is an offer, and does not */
    W.meat.push(Sim.lump(P.x + 30, P.y, 2, 'rabbit'));
    Sim.step(W, { x: 1, y: 0, act: true }); Sim.step(W, { x: 1, y: 0, act: false }); W.ev.length = 0;
    run(W, 0.3, STOP);
    ok(W.meat.filter(c => !c.gone).length === 2, 'the carcass and the bait should both be lying');
    Sim.step(W, { x: 0, y: 0, act: true }); run(W, 4, STOP);
    const left = W.meat.filter(c => !c.gone);
    ok(left.length === 1 && left[0].laid && W.tally.burnt === 2, 'burnt ' + W.tally.burnt + ', left lying ' + left.length);
  });

  test('the year ends at the thaw and not before', () => {
    const s = EV.runYear(1, 'burner', { immortal: true });
    ok(s.why === 'thaw' || s.why === 'starved', 'ended by ' + s.why);
    if (s.why === 'thaw') near(s.t, D.YEAR, 0.6, 'thaw time');
  });

  EV.runTests = function (each) {
    let failed = 0;
    for (const t of T) {
      let err = null; const t0 = Date.now();
      try { t.fn(); } catch (e) { err = e; failed++; }
      if (each) each(t.name, err, Date.now() - t0);
    }
    return { run: T.length, failed };
  };
})(typeof globalThis !== 'undefined' ? (globalThis.EV = globalThis.EV || {}) : (window.EV = window.EV || {}));
