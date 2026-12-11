/* Hands that play the year without a person, so a rule can be judged by numbers and not by feel.
   Each one is a way of living in the valley; what the wolves become under each is the test of the game.
   Used by tests.html, tools/run.js and tools/table.js, and by the game itself only when asked (?bot=keeper). */
(function (EV) {
  'use strict';
  const D = EV.D, Sim = EV.Sim, WO = D.wolf, PL = D.player, hyp = Math.hypot;
  const B = (EV.bots = {});
  const STOP = { x: 0, y: 0, act: false };
  /* the stick points on the screen, where the ground is half as deep */
  const toward = (P, x, y) => { const dx = x - P.x, dy = (y - P.y) / 2, m = hyp(dx, dy); return m < 0.01 ? STOP : { x: dx / m, y: dy / m, act: false }; };
  function nearest(P, list, ok, max) {
    let best = null, bd = max || Infinity;
    for (const o of list) { if (ok && !ok(o)) continue; const d = hyp(o.x - P.x, o.y - P.y); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  const meatOk = c => !c.gone && c.n > 0 && (!c.laid || c.far);
  const alive = q => !q.dead;
  /* kneel if not yet kneeling, then stay */
  const kneel = P => (P.sitting ? STOP : { x: 0, y: 0, act: true });
  function roam(W, m, r) {
    const P = W.player;
    if (!m.wp || hyp(m.wp.x - P.x, m.wp.y - P.y) < 30 || W.t > m.wpT) {
      const b = W.burrows[(m.rnd() * W.burrows.length) | 0], a = m.rnd() * Math.PI * 2;
      m.wp = b && W.season < 3 ? { x: b.x + Math.cos(a) * 60, y: b.y + Math.sin(a) * 60 } : { x: Math.cos(a) * (r || 500) * m.rnd(), y: Math.sin(a) * (r || 500) * m.rnd() };
      m.wpT = W.t + 25;
    }
    return toward(P, m.wp.x, m.wp.y);
  }
  /* walk up to what can be speared, but not into it */
  function stalk(W, m) {
    const P = W.player, range = W.reach;
    const q = nearest(P, W.prey, alive, 380);
    if (q) { const d = hyp(q.x - P.x, q.y - P.y); return d > range * 0.8 ? toward(P, q.x, q.y) : toward(P, q.x + q.vx, q.y + q.vy); }
    return roam(W, m);
  }
  const gone = (W, a) => Sim.fearNow(W, a) < WO.rushD;
  /* wolves whose fear is gone and that are near enough to come in */
  const bold = (W, r) => W.wolves.filter(a => !a.dead && !a.dog && !a.pup && a.h >= WO.seekAt && gone(W, a) && hyp(a.x - W.player.x, a.y - W.player.y) < (r || 200)).length;
  const lungers = W => W.wolves.some(a => !a.dead && (a.st === 'crouch' || a.st === 'lunge'));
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
  /* mend at a fire when torn and nothing is springing */
  function mend(W, m, at) {
    const P = W.player;
    if (m.mend && (P.hp >= P.hpMax - 1 || P.pouch === 0)) m.mend = false;
    if (!m.mend && P.hp <= at && P.pouch > 0) m.mend = true;
    return m.mend ? kneel(P) : null;
  }

  /* does nothing at all: stands at the middle of the valley, spear up, for the whole year */
  B.still = () => STOP;
  /* no man at all: what the valley does alone */
  B.ghost = () => STOP;

  /* never stops walking, never kneels; takes what lies in his way and nothing else */
  B.walker = (W, m) => roam(W, m);

  /* kills and walks on: every carcass is left where it fell for whoever dares, but for what he must eat to mend */
  B.leaver = (W, m) => {
    const P = W.player, h = mend(W, m, 4);
    if (h) return h;
    if (P.hp <= 4 && P.pouch === 0) { const c = nearest(P, W.meat, meatOk, 300); if (c) return toward(P, c.x, c.y); }
    /* keep off his own kills, so that they lie outside his reach */
    const c = nearest(P, W.meat, meatOk, W.reach + 60);
    if (c && P.hp > 4) { const v = toward(P, c.x, c.y); return { x: -v.x, y: -v.y, act: false }; }
    return stalk(W, m);
  };

  /* buys his way out: drops meat whenever a wolf sets itself to spring, and takes what he can to have it to drop */
  B.baiter = (W, m) => {
    const P = W.player, h = mend(W, m, 4);
    if (h) return h;
    let v;
    const c = P.pouch < P.pouchMax ? nearest(P, W.meat, meatOk, 260) : null;
    v = c ? toward(P, c.x, c.y) : stalk(W, m);
    if (P.pouch > 1 && W.t > (m.noBait || 0) && W.wolves.some(a => !a.dead && a.st === 'crouch')) { m.noBait = W.t + 1.5; if (v === STOP) v = roam(W, m); return { x: v.x, y: v.y, act: true }; }
    return v;
  };

  /* leaves nothing: takes what the pouch holds, and kneels by the rest so that it burns */
  B.burner = (W, m) => {
    const P = W.player, h = mend(W, m, 5);
    if (h) return h;
    const c = nearest(P, W.meat, meatOk, 260);
    if (c) {
      const d = hyp(c.x - P.x, c.y - P.y);
      if (P.pouch < P.pouchMax) return toward(P, c.x, c.y);
      if (d > PL.burnR - 12) return toward(P, c.x, c.y);
      return kneel(P);
    }
    return stalk(W, m);
  };

  /* keeps dogs: kneels with meat when a wolf has lost its fear so that it eats at the fire, feeds and pairs his dogs, burns the rest */
  B.keeper = (W, m) => {
    const P = W.player;
    if (m.sitT > W.t && P.sitting) return STOP;
    const h = mend(W, m, 5);
    if (h) return h;
    const dogs = W.wolves.filter(a => !a.dead && a.dog && !a.pup);
    if (P.pouch > 0 && dogs.length < (m.want || 14) && bold(W, 170) > 0 && W.t > (m.noBond || 0)) { m.sitT = W.t + 2.5; m.noBond = W.t + 4; return kneel(P); }
    const fed = dogs.filter(a => a.fedT > 0 && hyp(a.x - P.x, a.y - P.y) < 110).length;
    if (fed >= 2 && P.pouch >= 2 && W.t > (m.noWhelp || 0)) { m.sitT = W.t + 4.2; m.noWhelp = W.t + 10; return kneel(P); }
    if (P.pouch > 0 && dogs.some(a => (a.h > 0.55 && a.fedT <= 0) || a.hp < a.hpMax * 0.45) && W.t > (m.noFeed || 0)) { m.sitT = W.t + 2.5; m.noFeed = W.t + 7; return kneel(P); }
    const c = nearest(P, W.meat, meatOk, 260);
    if (c) {
      const d = hyp(c.x - P.x, c.y - P.y);
      if (P.pouch < P.pouchMax || d > PL.burnR - 12) return toward(P, c.x, c.y);
      m.sitT = W.t + 1.2; return kneel(P);
    }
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
      Sim.step(W, EV.botStep(W, mem, bot, fn));
      W.ev.length = 0;
      if (opts.immortal && W.player.hp < 3) W.player.hp = W.player.hpMax;
      if (W.t >= next) {
        next += opts.every || 30;
        const s = W.stats;
        rows.push({ t: Math.round(W.t), wild: s.wild.n, F: s.wild.F, S: s.wild.S, V: s.wild.V, L: s.wild.L, pack: s.pack.n, pF: s.pack.F, pups: s.pups, rush: s.rush, hungry: s.hungry, inReach: s.inReach,
          rabbits: s.rabbits, deer: s.deer, meat: s.meat, hp: W.player.hp, pouch: W.player.pouch });
      }
    }
    const sum = Sim.summary(W);
    sum.rows = rows; sum.hp = W.player.hp; sum.news = W.news.map(n => Math.round(n.t) + 's ' + n.text);
    return sum;
  };
  /* what the hand does this sixtieth of a second: its plan, unless a wolf has set itself to spring */
  EV.botStep = function (W, mem, bot, fn) {
    if (bot === 'still' || bot === 'ghost') return STOP;
    const v = (fn || B[bot])(W, mem);
    return lungers(W) ? dodge(W, mem, v) : v;
  };
  EV.botMem = (seed, skill) => ({ dec: new Map(), rnd: Sim.rng((seed | 0) + 7919), skill: skill === undefined ? 0.7 : skill });
})(typeof globalThis !== 'undefined' ? (globalThis.EV = globalThis.EV || {}) : (window.EV = window.EV || {}));
