/* Hands that play the year without a person, so a rule can be judged by numbers and not by feel.
   Each one is a way of living in the valley; what the wolves become under each is the test of the game.
   Used by tests.html and by tools/run.js. Nothing here is loaded by the game itself. */
(function (EV) {
  'use strict';
  const D = EV.D, Sim = EV.Sim, hyp = Math.hypot;
  const B = (EV.bots = {});
  const STOP = { x: 0, y: 0 };
  /* the stick points on the screen, where the ground is half as deep */
  const toward = (P, x, y) => { const dx = x - P.x, dy = (y - P.y) / 2, m = hyp(dx, dy); return m < 0.01 ? STOP : { x: dx / m, y: dy / m }; };
  const away = (P, x, y) => { const v = toward(P, x, y); return { x: -v.x, y: -v.y }; };
  function nearest(P, list, ok, max) {
    let best = null, bd = max || Infinity;
    for (const o of list) { if (ok && !ok(o)) continue; const d = hyp(o.x - P.x, o.y - P.y); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  const meatOk = c => !c.gone && c.n > 0;
  const alive = q => !q.dead;
  function roam(W, m, r) {
    const P = W.player;
    if (!m.wp || hyp(m.wp.x - P.x, m.wp.y - P.y) < 30 || W.t > m.wpT) {
      const b = W.burrows[(W.rnd() * W.burrows.length) | 0], a = W.rnd() * Math.PI * 2;
      m.wp = b && W.season < 3 ? { x: b.x + Math.cos(a) * 60, y: b.y + Math.sin(a) * 60 } : { x: Math.cos(a) * (r || 500) * W.rnd(), y: Math.sin(a) * (r || 500) * W.rnd() };
      m.wpT = W.t + 25;
    }
    return toward(P, m.wp.x, m.wp.y);
  }
  /* walk up to what can be speared, but not into it */
  function stalk(W, m) {
    const P = W.player, range = Sim.spearOf(P).range;
    const q = nearest(P, W.prey, alive, 380);
    if (q) { const d = hyp(q.x - P.x, q.y - P.y); return d > range * 0.8 ? toward(P, q.x, q.y) : toward(P, q.x + q.vx, q.y + q.vy); }
    return roam(W, m);
  }
  const WO = D.wolf;
  /* a wolf whose fear is gone and that is near enough to come in */
  const rushing = W => W.wolves.some(a => !a.dead && !a.dog && !a.pup && (a.st === 'crouch' || a.st === 'lunge' || (a.st === 'pace' && a.h >= WO.seekAt && a.De < WO.rushD && hyp(a.x - W.player.x, a.y - W.player.y) < 200)));
  /* stepping off the line of a wolf that has set itself: m.skill is how often the hand reads the tell */
  function dodge(W, m, v) {
    const P = W.player; let worst = null, bd = Infinity;
    for (const a of W.wolves) {
      if (a.dead || (a.st !== 'crouch' && a.st !== 'lunge')) continue;
      let e = m.dec.get(a.id);
      if (!e || W.t - e.t > 2.5) { e = { t: W.t, yes: m.rnd() < m.skill }; m.dec.set(a.id, e); }
      if (!e.yes) continue;
      const d = hyp(a.x - P.x, a.y - P.y); if (d < bd) { bd = d; worst = a; }
    }
    if (!worst) return v;
    const a = worst, s = a.lx * (P.y - a.y) - a.ly * (P.x - a.x), nx = s >= 0 ? -a.ly : a.ly, ny = s >= 0 ? a.lx : -a.lx;
    return toward(P, P.x + nx * 50, P.y + ny * 50);
  }

  /* does nothing at all: sits at the middle of the valley for the whole year */
  B.still = () => STOP;
  /* no man at all: what the valley does alone */
  B.ghost = () => STOP;

  /* never stops walking, never sits; takes what lies in the way and nothing else */
  B.walker = (W, m) => roam(W, m);

  /* takes every scrap: nothing the man kills is left for a wolf */
  B.taker = (W, m) => {
    const P = W.player;
    if (P.hp <= 5 && P.pouch > 0 && !rushing(W)) { m.rest = true; }
    if (m.rest) { if (P.hp >= P.hpMax - 1 || P.pouch === 0) m.rest = false; else return STOP; }
    if (P.pouch < P.pouchMax) { const c = nearest(P, W.meat, meatOk, 420); if (c) return toward(P, c.x, c.y); }
    return stalk(W, m);
  };

  /* kills and walks on: every carcass is left where it fell, but for what he must eat to mend */
  B.leaver = (W, m) => {
    const P = W.player;
    if (P.hp <= 4) {
      if (P.pouch > 0 && !rushing(W)) return STOP;
      const c = nearest(P, W.meat, meatOk, 420); if (c) return toward(P, c.x, c.y);
    }
    const c = nearest(P, W.meat, meatOk, 40);
    if (c && P.hp > 4) return away(P, c.x, c.y);
    return stalk(W, m);
  };

  /* keeps dogs: takes meat, sits when a wolf comes all the way in so that it eats at the fire, and sits again to let fed dogs whelp */
  B.keeper = (W, m) => {
    const P = W.player;
    if (m.sitT > W.t) return STOP;
    if (P.pouch > 0 && rushing(W)) { m.sitT = W.t + 2.5; return STOP; }
    const dogs = W.wolves.filter(a => !a.dead && a.dog && !a.pup);
    const fed = dogs.filter(a => a.fedT > 0 && hyp(a.x - P.x, a.y - P.y) < 110).length;
    if (fed >= 2 && W.t > (m.noWhelp || 0)) { m.sitT = W.t + 4.5; m.noWhelp = W.t + 12; return STOP; }
    if (P.pouch > 0 && dogs.some(a => a.h > 0.55 && a.fedT <= 0) && W.t > (m.noFeed || 0)) { m.sitT = W.t + 3; m.noFeed = W.t + 8; return STOP; }
    if (P.hp <= 5 && P.pouch > 0) { m.sitT = W.t + 3.5; return STOP; }
    if (P.pouch < P.pouchMax) { const c = nearest(P, W.meat, meatOk, 420); if (c) return toward(P, c.x, c.y); }
    return stalk(W, m);
  };

  /* one year under one hand. Returns the summary, and a line every half minute. */
  EV.runYear = function (seed, bot, opts) {
    opts = opts || {};
    if (bot === 'ghost') opts.ghost = true;
    const W = Sim.create(seed, opts), fn = typeof bot === 'function' ? bot : B[bot], rows = [], maxT = opts.maxT || D.YEAR + 5;
    const mem = { dec: new Map(), rnd: Sim.rng((seed | 0) + 7919), skill: opts.skill === undefined ? 0.7 : opts.skill };
    let next = 0;
    while (!W.over && W.t < maxT) {
      Sim.step(W, bot === 'still' ? STOP : dodge(W, mem, fn(W, mem)));
      W.ev.length = 0;
      if (W.t >= next) {
        next += opts.every || 30;
        const s = W.stats;
        rows.push({ t: Math.round(W.t), wild: s.wild.n, F: s.wild.F, S: s.wild.S, V: s.wild.V, L: s.wild.L, pack: s.pack.n, pF: s.pack.F, pups: s.pups, rush: s.rush, hungry: s.hungry,
          rabbits: s.rabbits, deer: s.deer, meat: s.meat, hp: W.player.hp, pouch: W.player.pouch });
      }
    }
    const sum = Sim.summary(W);
    sum.rows = rows; sum.hp = W.player.hp; sum.news = W.news.map(n => Math.round(n.t) + 's ' + n.text);
    return sum;
  };
})(typeof globalThis !== 'undefined' ? (globalThis.EV = globalThis.EV || {}) : (window.EV = window.EV || {}));
