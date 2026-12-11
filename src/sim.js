/* The valley itself: the man, the wolves, the dogs, what they eat and who breeds. No drawing; it runs
   without a browser, and the same seed gives the same year.

   Three laws run everything here:
     Who kills, eats.   Who eats, breeds.   What eats at your fire is yours.
   Nothing is put into the valley by a clock. Every wolf after the first is the pup of two that ate. */
(function (EV) {
  'use strict';
  const D = EV.D, DT = D.DT, PL = D.player, WO = D.wolf, DG = D.dog;
  const Sim = (EV.Sim = {});
  const TAU = Math.PI * 2, hyp = Math.hypot;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const dist = (a, b) => hyp(a.x - b.x, a.y - b.y);

  function mulberry(seed) {
    let a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  Sim.rng = mulberry;
  const gauss = W => { let u = 0; while (!u) u = W.rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * W.rnd()); };
  const say = (W, text, kind) => { W.news.push({ t: W.t, text, kind: kind || '' }); if (W.news.length > 80) W.news.shift(); };
  const ev = (W, k, x, y, v) => { if (W.ev.length < 400) W.ev.push({ k, x, y, v }); };
  const once = (W, key, text, kind) => { if (W.said[key]) return; W.said[key] = 1; say(W, text, kind || 'first'); };

  /* ---------- heredity ---------- */
  /* genes: two copies of each of the five, [F,F, S,S, V,V, L,L, H,H] */
  function express(a) {
    const g = a.g;
    a.F = (g[0] + g[1]) / 2; a.S = (g[2] + g[3]) / 2; a.V = (g[4] + g[5]) / 2; a.L = (g[6] + g[7]) / 2; a.H = (g[8] + g[9]) / 2;
    a.D = WO.fearD(a.F); a.scale = WO.scale(a.S); a.hpMax = WO.hp(a.S); a.bite = WO.bite(a.S);
    a.speed = WO.speed(a.V, a.S); a.hr = WO.hunger(a.S, a.V); a.need = WO.mealsToBreed(a.S); a.r = 7 * a.scale;
  }
  function breed(W, ga, gb) {
    const g = new Array(10);
    for (let k = 0; k < 5; k++) {
      for (let s = 0; s < 2; s++) {
        const src = s ? gb : ga;
        let v = src[k * 2 + (W.rnd() < 0.5 ? 0 : 1)] + gauss(W) * D.gene.noise;
        if (W.rnd() < D.gene.jump) v += (W.rnd() < 0.5 ? -1 : 1) * D.gene.jumpBy;
        g[k * 2 + s] = clamp(v, 0, 1);
      }
    }
    return g;
  }
  Sim.breed = breed;

  function makeWolf(W, g, den, x, y) {
    const a = { id: W.nextId++, sp: 'wolf', x, y, vx: 0, vy: 0, face: W.rnd() < 0.5 ? 1 : -1, odo: 0, g,
      h: 0, hp: 1, fed: false, ready: false, meals: 0, fedT: 0, den, dog: false, name: '', pup: false, grow: 0, mom: null, throwback: false,
      st: 'rest', tgt: null, tt: 0, dir: W.rnd() < 0.5 ? 1 : -1, ang: 0, slot: W.rnd() * TAU, think: W.t + W.rnd() * 0.125,
      tx: x, ty: y, flash: 0, biteT: 0, bub: '', bubT: 0, noHunt: 0, noRush: 0, De: 0, scare: 0, rage: false, src: '',
      lx: 1, ly: 0, ll: 0, lastB: -1, gift: null, heel: 40, dead: false, born: W.t, kills: 0 };
    express(a); a.hp = a.hpMax; a.De = a.D;
    W.wolves.push(a);
    return a;
  }
  function makePup(W, g, den, x, y, mom, dog) {
    const a = makeWolf(W, g, den, x, y);
    a.pup = true; a.grow = WO.growTime(a.L); a.mom = mom || null; a.dog = !!dog; a.st = 'pup';
    a.hp = WO.pupHp; a.throwback = !!dog && a.F >= DG.wildAt;
    return a;
  }
  const bubble = (a, k, t) => { a.bub = k; a.bubT = t || 2.5; };
  const setSt = (a, st, tgt) => { a.st = st; a.tgt = tgt || null; a.tt = 0; };
  const toPace = (W, a) => { setSt(a, 'pace'); a.ang = Math.atan2(a.y - W.player.y, a.x - W.player.x); };

  function nameFor(W) {
    const live = {};
    for (const a of W.wolves) if (a.dog && a.name && !a.dead) live[a.name] = 1;
    for (let i = 0; i < 40; i++) { const n = D.NAMES[(W.rnd() * D.NAMES.length) | 0]; if (!live[n]) return n; }
    return D.NAMES[(W.rnd() * D.NAMES.length) | 0];
  }

  /* ---------- the valley at the start of a year ---------- */
  Sim.create = function (seed, opts) {
    opts = opts || {};
    const W = { seed: seed | 0, rnd: mulberry((seed | 0) || 1), t: 0, n: 0, nextId: 1, season: 0, R: D.R, year: opts.year || 1, reach: PL.spear.range,
      wolves: [], prey: [], dens: [], burrows: [], herds: [], meat: [], gifts: [], spears: [], fires: [], bones: [], ev: [], news: [], said: {},
      over: null, stats: null, hist: [], statT: 0, histT: 0, onKill: null,
      tally: { kills: 0, dogKills: 0, preyKills: 0, bitten: 0, bonded: 0, born: 0, wildBorn: 0, throwbacks: 0, lostDogs: 0, dogsKilled: 0, taken: 0, burnt: 0, baits: 0, starved: 0, litters: 0,
        peakWild: 0, peakPack: 0, dodged: 0, caught: 0, thrown: 0,
        meals: { own: 0, left: 0, kin: 0, bite: 0, fire: 0 }, raised: { own: 0, left: 0, kin: 0, bite: 0, start: 0 } } };
    W.player = { x: 0, y: 0, vx: 0, vy: 0, face: 1, odo: 0, hp: PL.hp, hpMax: PL.hp, pouch: PL.startMeat, pouchMax: PL.pouch, sitting: false, sitT: 0,
      eatT: PL.eatEvery, starving: false, eaten: 0, spearT: 0.8, giveT: 0, healT: 0, burnT: 0, whelpAt: 0, hurtT: 0, throwT: 0, hides: 0, antler: 0, sinew: 0, bites: 0, misses: 0, swarms: 0, left: 0, swarmT: 0,
      knacks: {}, dead: !!opts.ghost, body: opts.body || (W.year % 2 ? 'man' : 'woman') };
    const f = opts.founders || null;
    const founderOf = i => {
      const dd = D.dens[i], base = k => clamp((f && f[i] && f[i].n ? f[i][k] : D.founders[k] + (dd.lean[k] || 0)), 0.05, 0.95), g = [];
      for (const k of ['F', 'S', 'V', 'L']) g.push(clamp(base(k) + gauss(W) * D.founders.sd, 0, 1), clamp(base(k) + gauss(W) * D.founders.sd, 0, 1));
      g.push(clamp(dd.hue + gauss(W) * 0.05, 0, 1), clamp(dd.hue + gauss(W) * 0.05, 0, 1));
      return g;
    };
    D.dens.forEach((dd, i) => {
      const den = { i, name: dd.name, x: Math.cos(dd.a) * D.denR, y: Math.sin(dd.a) * D.denR, waiting: null, litters: [], n: 0, na: 0, hunger: 0, called: false, F: 0, S: 0, V: 0, L: 0, H: dd.hue, born: 0 };
      W.dens.push(den);
      const at = () => [den.x + (W.rnd() - 0.5) * 120, den.y + (W.rnd() - 0.5) * 120];
      const A = makeWolf(W, founderOf(i), i, ...at()), B = makeWolf(W, founderOf(i), i, ...at());
      /* thin after the winter: they wake hungry */
      A.h = 0.4 + W.rnd() * 0.3; B.h = 0.4 + W.rnd() * 0.3;
      const n = 2 + ((W.rnd() * 2) | 0);
      for (let k = 0; k < n; k++) { const p = makePup(W, breed(W, A.g, B.g), i, ...at(), A); p.grow = 6 + W.rnd() * 14; }
      W.tally.raised.start += 2 + n;
    });
    if (!opts.ghost) for (let k = 0; k < D.opening.n; k++) {
      const O = D.opening, an = W.rnd() * TAU, r = O.from + W.rnd() * (O.to - O.from), a = makeWolf(W, founderOf(O.den), O.den, Math.cos(an) * r, Math.sin(an) * r);
      a.h = O.h[0] + W.rnd() * (O.h[1] - O.h[0]); W.tally.raised.start++;
    }
    /* dogs brought over the pass from last year */
    for (const d of opts.dogs || []) {
      const a = makeWolf(W, d.g.slice(), -1, (W.rnd() - 0.5) * 60, (W.rnd() - 0.5) * 60);
      a.dog = true; a.name = d.name; a.heel = DG.heel(a.F); a.h = 0.2; a.st = 'heel';
    }
    /* burrows, kept apart from each other and from the dens */
    let tries = 0;
    while (W.burrows.length < D.rabbit.burrows && tries++ < 4000) {
      const a = W.rnd() * TAU, r = 230 + W.rnd() * (D.R - 520), x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (W.burrows.some(b => hyp(b.x - x, b.y - y) < 380) || W.dens.some(d => hyp(d.x - x, d.y - y) < 230)) continue;
      W.burrows.push({ i: W.burrows.length, x, y, inside: 4, out: 0, acc: 0, emergeT: W.rnd() * 3, safeT: 0 });
    }
    for (let h = 0; h < D.deer.herds; h++) {
      const a = 1.6 + h * Math.PI + (W.rnd() - 0.5), herd = { i: h, x: Math.cos(a) * 620, y: Math.sin(a) * 620, tx: 0, ty: 0, moveT: 0 };
      herd.tx = herd.x; herd.ty = herd.y;
      W.herds.push(herd);
      for (let k = 0; k < D.deer.herd; k++) {
        const kind = k === 0 ? 'deer' : k === D.deer.herd - 1 ? 'fawn' : 'doe';
        W.prey.push({ id: W.nextId++, sp: 'deer', kind, herd: h, x: herd.x + (W.rnd() - 0.5) * 120, y: herd.y + (W.rnd() - 0.5) * 120, vx: 0, vy: 0, face: 1, odo: 0, r: 8,
          hp: kind === 'fawn' ? 2 : D.deer.hp, st: 'graze', tx: herd.x, ty: herd.y, tt: W.rnd() * 3, think: W.rnd() * 0.2, flash: 0, dead: false, ox: (W.rnd() - 0.5) * 130, oy: (W.rnd() - 0.5) * 130 });
      }
    }
    say(W, 'The wolves are thin after the winter. So are you.', 'first');
    stats(W);
    return W;
  };

  const seasonAt = t => { let s = 0; for (let i = 0; i < D.SEASONS.length; i++) if (t >= D.SEASONS[i].from) s = i; return s; };

  /* how near the man this wolf dares come now: its inherited distance, shrunk by hunger to nothing, stretched for a while by a wound */
  function fearNow(W, a) {
    if (W.player.dead || a.rage) return 0;
    const k = a.h / WO.hGone, De = k >= 1 ? 0 : a.D * (1 - k * k * k * k);
    return W.t < a.scare ? Math.max(De, W.reach + WO.scareBy) : De;
  }
  Sim.fearNow = fearNow;
  Sim.lump = (...a) => lump(...a);

  /* ---------- meat ---------- */
  function lump(x, y, n, sp) { return { x, y, n, t: 0, sp, kind: '', scale: 1, F: 0, H: 0, face: 1, pup: false, wolf: false, dog: false, stag: false, taken: false, passed: false, gone: false, by: 'man', killer: null, laid: false, far: true }; }
  function carcass(W, a) {
    const n = a.sp === 'wolf' ? (a.pup ? 1 : WO.portions(a.S)) : a.sp === 'deer' ? (a.kind === 'fawn' ? 1 : D.deer.portions) : D.rabbit.portions, c = lump(a.x, a.y, n, a.sp);
    c.kind = a.kind || ''; c.scale = a.scale || 1; c.F = a.F || 0; c.H = a.H || 0; c.face = a.face; c.pup = !!a.pup; c.wolf = a.sp === 'wolf'; c.dog = !!a.dog; c.stag = a.kind === 'deer';
    W.meat.push(c);
    return c;
  }
  function kill(W, a, by) {
    if (a.dead) return null;
    a.dead = true;
    const c = carcass(W, a), mans = by === 'spear' || (by && by.dog);
    a.carc = c; c.by = mans ? 'man' : 'beast'; c.killer = by && by !== 'spear' ? by : null;
    if (W.onKill) W.onKill(a, by);
    if (a.sp === 'wolf') {
      const den = W.dens[a.den];
      if (den && den.waiting === a) den.waiting = null;
      if (a.dog) { W.tally.lostDogs++; W.tally.dogsKilled++; if (!a.pup) say(W, a.name + ' is dead.', 'bad'); ev(W, 'dogdead', a.x, a.y); }
      else if (by === 'spear') W.tally.kills++; else if (by && by.dog) { W.tally.dogKills++; by.kills++; }
    } else if (mans) W.tally.preyKills++;
    ev(W, 'kill', a.x, a.y, a.sp);
    return c;
  }
  function hurt(W, a, dmg, by) {
    if (a.dead) return;
    a.hp -= dmg; a.flash = 0.12;
    ev(W, 'hit', a.x, a.y, a.sp);
    if (a.hp <= 0) { kill(W, a, by); return; }
    if (by === 'spear' && a.sp === 'wolf' && !a.dog) {
      /* a speared pup brings its mother, whatever her hunger */
      if (a.pup) { const m = a.mom; if (m && !m.dead && !m.dog && !m.rage) { m.rage = true; bubble(m, 'grief', 3); m.think = 0; } return; }
      /* struck and living, a wolf that still has fear gives up what it was doing and stands off */
      if (a.st !== 'crouch' && a.st !== 'lunge' && !a.rage) {
        a.scare = W.t + WO.scare;
        if (a.st === 'go' || a.st === 'eat' || a.st === 'hunt' || a.st === 'pace' || a.st === 'spent' || a.st === 'prowl' || a.st === 'rest') { toPace(W, a); a.De = fearNow(W, a); }
      }
    }
  }
  /* an animal has eaten: the second law */
  function feed(W, a, src) {
    a.h = 0; a.meals++; a.hp = a.pup ? a.hp : Math.min(a.hpMax, a.hp + WO.mealHeals); a.rage = false; a.scare = 0;
    if (a.dog) { a.fedT = DG.fedFor; bubble(a, 'fed', 3); setSt(a, 'heel'); ev(W, 'eat', a.x, a.y, 'dog'); return; }
    if (src) { W.tally.meals[src]++; a.src = src; }
    ev(W, 'eat', a.x, a.y, 'wolf');
    if (a.meals >= a.need) {
      a.fed = true; a.ready = true;
      let den = W.dens[a.den];
      if (!den || dist(a, den) > WO.farFromHome) { let best = Infinity; for (const d of W.dens) { const q = dist(a, d); if (q < best) { best = q; den = d; } } a.den = den.i; }
      setSt(a, 'home'); bubble(a, 'fed', 4);
      once(W, 'fed', 'It ate. It will breed.');
    } else { a.fed = false; toPace(W, a); }
  }

  /* ---------- the man ---------- */
  function learn(W) {
    const P = W.player;
    for (const k in D.knacks) {
      const K = D.knacks[k];
      if (P.knacks[k] || (K.needs && !P.knacks[K.needs])) continue;
      if (P[K.want] >= K.wantN && P[K.means] >= K.meansN) {
        P.knacks[k] = W.t;
        if (k === 'rack') P.pouchMax = 10;
        if (k === 'coat') { P.hpMax += PL.coatHp; P.hp += PL.coatHp; }
        say(W, K.say, 'idea'); ev(W, 'knack', P.x, P.y, k);
        return;
      }
    }
  }
  function spearOf(P) {
    const s = PL.spear;
    return { every: P.knacks.bow ? 0.8 : s.every, dmg: s.dmg, range: P.knacks.thrower ? 150 : s.range, speed: P.knacks.thrower ? 600 : s.speed };
  }
  Sim.spearOf = spearOf;
  const COMING = { rush: 1, crouch: 1, lunge: 1, spent: 1, fight: 1 };
  Sim.coming = a => COMING[a.st] === 1;
  /* whatever wild thing is inside the reach: first what is coming at him, then what is at his meat, then the nearest */
  function pickTarget(W, P, reach) {
    let best = null, bs = Infinity;
    for (const a of W.wolves) {
      if (a.dead || a.dog || a.st === 'gift' || a.st === 'bond') continue;
      const d = dist(a, P); if (d > reach) continue;
      const s = d - (COMING[a.st] === 1 ? 400 : a.st === 'go' || a.st === 'eat' ? 200 : 0) + (a.pup ? 150 : 0);
      if (s < bs) { bs = s; best = a; }
    }
    if (best) return best;
    for (const q of W.prey) { if (q.dead) continue; const d = dist(q, P); if (d < reach && d < bs) { bs = d; best = q; } }
    return best;
  }
  function give(W, P, a) {
    const g = { x: P.x + P.face * 12 + (W.rnd() - 0.5) * 10, y: P.y + 8 + W.rnd() * 8, to: a, t: 0, gone: false };
    P.pouch--; W.gifts.push(g); a.gift = g;
    ev(W, 'give', g.x, g.y);
    if (!a.dog) { setSt(a, 'gift', g); bubble(a, 'hand', 3); }
    return g;
  }
  function stepPlayer(W, inp) {
    const P = W.player;
    if (P.dead) return;
    const ix = inp ? inp.x || 0 : 0, iy = inp ? inp.y || 0 : 0, m = hyp(ix, iy), act = !!(inp && inp.act);
    if (P.hurtT > 0) P.hurtT -= DT;
    if (P.throwT > 0) P.throwT -= DT;
    if (P.swarmT > 0) P.swarmT -= DT;
    /* the man eats too: a portion from the pouch every so often, and with none he wastes */
    P.eatT -= DT;
    if (P.eatT <= 0) {
      if (P.pouch > 0) { P.pouch--; P.eaten++; P.eatT = PL.eatEvery; if (P.starving) { P.starving = false; } ev(W, 'ate', P.x, P.y); }
      else {
        P.eatT = PL.starveEvery; P.hp -= 1; P.hurtT = 0.3; ev(W, 'starving', P.x, P.y);
        if (!P.starving) { P.starving = true; say(W, 'Your pouch is empty and you are hungry. Hunger takes what a bite would.', 'bad'); }
        if (P.hp <= 0) { P.hp = 0; P.dead = true; P.sitting = false; W.over = { why: 'starved', t: W.t }; say(W, 'You starved. There was nothing left to kill.', 'bad'); ev(W, 'dead', P.x, P.y); return; }
      }
    }
    if (m > 0.05) {
      if (P.sitting) { if (P.sitT > 1) W.fires.push({ x: P.x + P.face * 15, y: P.y + 6, t: 0 }); P.sitting = false; P.sitT = 0; }
      /* the stick points on the screen; the ground is twice as deep as it looks */
      let gx = ix, gy = iy * 2; const gm = hyp(gx, gy); gx /= gm; gy /= gm;
      const sp = PL.speed * Math.min(1, m);
      P.vx = gx * sp; P.vy = gy * sp;
      P.x += P.vx * DT; P.y += P.vy * DT; P.odo += sp * DT;
      const d = hyp(P.x, P.y), lim = W.R - 60;
      if (d > lim) { P.x *= lim / d; P.y *= lim / d; }
      if (Math.abs(P.vx) > 6) P.face = P.vx > 0 ? 1 : -1;
      /* meat dropped on the run is bait: whatever is coming turns aside for it, and eats */
      if (act) {
        if (P.pouch > 0) { const c = lump(P.x - gx * 12, P.y - gy * 12, 1, 'bait'); c.laid = true; c.far = false; c.taken = true; W.meat.push(c); P.pouch--; W.tally.baits++; ev(W, 'bait', c.x, c.y); }
        else ev(W, 'nomeat', P.x, P.y);
      }
    } else {
      P.vx = 0; P.vy = 0;
      if (act && !P.sitting) { P.sitting = true; P.sitT = 0; P.whelpAt = PL.whelpAfter; P.giveT = 0.3; P.healT = 0.6; P.burnT = PL.burnEvery; ev(W, 'sit', P.x, P.y); learn(W); }
      if (P.sitting) P.sitT += DT;
    }
    /* meat underfoot is yours */
    for (const c of W.meat) {
      if (c.gone || c.n <= 0) continue;
      const d = hyp(c.x - P.x, c.y - P.y);
      if (c.laid && !c.far) { if (d > 44) c.far = true; continue; }
      if (d > PL.takeR) continue;
      const room = P.pouchMax - P.pouch;
      if (room <= 0) { if (!c.passed) { c.passed = true; P.left++; } continue; }
      const k = Math.min(room, c.n);
      c.n -= k; P.pouch += k; W.tally.taken += k;
      if (!c.taken) { c.taken = true; P.sinew++; if (c.wolf && !c.pup) P.hides++; if (c.stag) P.antler++; }
      ev(W, 'take', c.x, c.y, k);
    }
    const sp = spearOf(P);
    W.reach = sp.range;
    if (!P.sitting) {
      P.spearT -= DT;
      if (P.spearT <= 0) {
        const tg = pickTarget(W, P, sp.range);
        if (tg) {
          const d = dist(tg, P), tl = d / sp.speed, ax = tg.x + tg.vx * tl - P.x, ay = tg.y + tg.vy * tl - P.y, am = hyp(ax, ay) || 1;
          W.spears.push({ x: P.x, y: P.y, vx: ax / am * sp.speed, vy: ay / am * sp.speed, left: sp.range * 1.25, dmg: sp.dmg, bow: !!P.knacks.bow });
          P.spearT = sp.every; P.throwT = 0.22; W.tally.thrown++;
          if (Math.abs(ax) > 4) P.face = ax > 0 ? 1 : -1;
          ev(W, 'throw', P.x, P.y);
        } else P.spearT = 0;
      }
      return;
    }
    if (P.sitT < PL.fireAfter) return;
    /* kneeling at a fire: the spear is down. He mends, feeds his dogs, lets them pair, and burns what lies near. */
    P.giveT -= DT; P.healT -= DT; P.burnT -= DT;
    if (P.giveT <= 0 && P.pouch > 1 && P.hp > 4) {
      /* a wild wolf with its fear gone asks for itself (see thinkWild); here the man's own dogs are fed, the neediest first */
      let who = null, bh = DG.begAt;
      for (const a of W.wolves) {
        if (a.dead || !a.dog || a.pup || a.gift || dist(a, P) > PL.whelpR + 60) continue;
        const need = Math.max(a.fedT > 0 ? 0 : a.h, 1 - a.hp / a.hpMax);
        if (need >= bh) { bh = need; who = a; }
      }
      if (who) { give(W, P, who); P.giveT = PL.giveEvery; }
    }
    if (P.healT <= 0 && P.pouch > 0 && P.hp < P.hpMax) { P.pouch--; P.hp = Math.min(P.hpMax, P.hp + PL.healBy); P.healT = PL.healEvery; ev(W, 'heal', P.x, P.y); }
    if (P.burnT <= 0) {
      P.burnT = PL.burnEvery;
      let c = null, bd = PL.burnR;
      for (const k of W.meat) { if (k.gone || k.n <= 0 || k.laid) continue; const d = hyp(k.x - P.x, k.y - P.y); if (d < bd) { bd = d; c = k; } }
      if (c) { W.tally.burnt += c.n; c.n = 0; c.gone = true; W.bones.push({ x: c.x, y: c.y, t: 0 }); ev(W, 'burn', c.x, c.y); once(W, 'burn', 'What lies by your fire burns to bones. No wolf will breed on it.'); }
    }
    /* fed dogs pair by the fire: the two nearest it, one pair for each stretch the man stays. Every pup is paid for in meat. */
    if (P.sitT >= P.whelpAt && P.pouch > 1) {
      let A = null, B = null, da = PL.whelpR, db = PL.whelpR;
      for (const a of W.wolves) {
        if (a.dead || !a.dog || a.pup || a.fedT <= 0 || a.st === 'whelp' || a.st === 'fight') continue;
        const d = dist(a, P);
        if (d < da) { B = A; db = da; A = a; da = d; } else if (d < db) { B = a; db = d; }
      }
      if (A && B) {
        setSt(A, 'whelp', B); setSt(B, 'whelp', null); A.tt = 2; B.tt = 2; A.fedT = 0; B.fedT = 0;
        bubble(A, 'love', 2); bubble(B, 'love', 2);
        P.whelpAt = P.sitT + PL.whelpEvery;
      }
    }
  }

  /* ---------- wolves ---------- */
  function moveTo(a, x, y, sp) {
    const dx = x - a.x, dy = y - a.y, d = hyp(dx, dy);
    if (d < 0.5) { a.vx *= 0.5; a.vy *= 0.5; return d; }
    const k = Math.min(1, 10 * DT);
    a.vx += (dx / d * sp - a.vx) * k; a.vy += (dy / d * sp - a.vy) * k;
    return d;
  }
  const nearestDen = (W, a) => { let best = W.dens[0], bd = Infinity; for (const d of W.dens) { const q = dist(a, d); if (q < bd) { bd = q; best = d; } } return best; };

  function thinkWild(W, a) {
    const P = W.player, st = a.st;
    if (a.pup || st === 'eat' || st === 'bond' || st === 'gift' || st === 'wait' || st === 'crouch' || st === 'lunge' || st === 'spent') return;
    if (st === 'fight' && a.tgt && !a.tgt.dead && (!a.tgt.dog || a.tgt.pup || (a.tgt.st === 'fight' && a.tgt.tgt === a))) return;
    if (st === 'fight') { toPace(W, a); a.noRush = W.t + 1; }
    if (a.fed && a.ready) { if (st !== 'home') setSt(a, 'home'); return; }
    if (a.h < WO.seekAt && !a.rage) {
      if (W.t < a.scare) { a.De = fearNow(W, a); if (st !== 'pace' && dist(a, P) < a.De) toPace(W, a); else if (st !== 'rest' && st !== 'pace') setSt(a, 'rest'); return; }
      if (st !== 'rest') { setSt(a, 'rest'); a.tt = 0; }
      return;
    }
    if (a.fed) a.fed = false;
    const De = fearNow(W, a);
    a.De = De;
    /* fear gone: it comes all the way in. For meat lying near it if there is some, else for a pup of the man's, else for the man. */
    if (!P.dead && De < WO.rushD && W.t > a.noRush) {
      if (st === 'rush' && a.tgt && !a.tgt.dead) return;
      let m = null, md = WO.baitR;
      for (const c of W.meat) { if (c.gone || c.n <= 0) continue; const d = dist(a, c); if (d < md) { md = d; m = c; } }
      if (m) { if (a.tgt !== m || st !== 'go') setSt(a, 'go', m); return; }
      let tg = P, bd = dist(a, P);
      for (const b of W.wolves) {
        if (b.dead || !b.dog || !b.pup) continue;
        const d = dist(a, b); if (d < bd) { bd = d; tg = b; }
      }
      if (tg !== P) { setSt(a, 'rush', tg); bubble(a, 'hungry', 2); return; }
      /* the third law: a man kneeling at his fire with meat is asked, not bitten */
      if (P.sitting && P.sitT >= PL.fireAfter && P.pouch > 0 && bd < 220) {
        if (P.giveT <= 0 && !a.gift) { give(W, P, a); P.giveT = PL.giveEvery; return; }
        if (st !== 'pace') toPace(W, a);
        return;
      }
      if (bd > WO.lungeFrom) { if (st !== 'pace') toPace(W, a); return; }
      /* it sets itself and springs at where the man is going, not where he is: turn, and it lands on grass */
      const lead = (WO.crouch + bd / WO.lungeSpeed) * WO.lead, ax = P.x + P.vx * lead - a.x, ay = P.y + P.vy * lead - a.y, am = hyp(ax, ay) || 1;
      setSt(a, 'crouch', P); a.tt = WO.crouch; a.lx = ax / am; a.ly = ay / am; a.ll = Math.min(WO.lungeMax, am + 55);
      a.vx = 0; a.vy = 0; a.face = a.lx >= 0 ? 1 : -1; bubble(a, 'hungry', 1.2);
      ev(W, 'crouch', a.x, a.y);
      return;
    }
    /* the nearest food that lies farther from the man than this wolf's fear */
    let best = null, bs = Infinity, kind = '';
    for (const c of W.meat) {
      if (c.gone || c.n <= 0) continue;
      const d = dist(a, c); if (d > WO.senseMeat || hyp(c.x - P.x, c.y - P.y) < De) continue;
      if (d * 0.7 < bs) { bs = d * 0.7; best = c; kind = 'go'; }
    }
    if (W.t > a.noHunt) for (const q of W.prey) {
      if (q.dead) continue;
      const d = dist(a, q); if (d > (q.sp === 'deer' ? WO.senseDeer : WO.senseRabbit) || hyp(q.x - P.x, q.y - P.y) < De) continue;
      if (q.sp === 'deer' && a.speed < WO.deerSpeed) continue;
      if (d < bs) { bs = d; best = q; kind = 'hunt'; }
    }
    if (best) { if (a.tgt !== best || st !== kind) setSt(a, kind, best); return; }
    /* nothing to eat in reach: it follows the man if he is near, since meat happens round him; else it works the burrows */
    if (P.dead || dist(a, P) > WO.senseMan) { if (st !== 'prowl') { setSt(a, 'prowl'); a.tt = 0; } return; }
    if (st !== 'pace') toPace(W, a);
  }

  function thinkDog(W, a) {
    const P = W.player, st = a.st;
    if (a.pup || st === 'eat' || st === 'whelp') return;
    if (a.gift && !a.gift.gone) { if (st !== 'gift' && st !== 'bond') setSt(a, 'gift', a.gift); return; }
    if (st === 'bond') return;
    /* a torn dog comes back to heel and waits to be fed */
    if (a.hp < a.hpMax * DG.quitAt) { if (st !== 'heel') setSt(a, 'heel'); if (!a.bub) bubble(a, 'ill', 1.5); return; }
    const reach = a.heel + DG.guard;
    if (st === 'fight' && a.tgt && !a.tgt.dead && !a.tgt.dog && dist(a.tgt, P) < reach + 50) return;
    /* it goes for whatever wild thing is inside its own round of the man: first what is coming at him */
    let best = null, bs = Infinity, kind = '';
    for (const b of W.wolves) {
      if (b.dead || b.dog || b.pup || b.st === 'gift' || b.st === 'bond' || dist(b, P) > reach) continue;
      const s = dist(a, b) - (COMING[b.st] === 1 ? 150 : b.st === 'go' || b.st === 'eat' ? 80 : 0);
      if (s < bs) { bs = s; best = b; kind = 'fight'; }
    }
    if (!best && (a.h > DG.huntAt || a.hp < a.hpMax * 0.7)) {
      for (const c of W.meat) { if (c.gone || c.n <= 0 || hyp(c.x - P.x, c.y - P.y) > reach) continue; const d = dist(a, c) * 0.6; if (d < bs) { bs = d; best = c; kind = 'go'; } }
      if (W.t > a.noHunt) for (const q of W.prey) { if (q.dead || hyp(q.x - P.x, q.y - P.y) > reach) continue; const d = dist(a, q); if (d < bs) { bs = d; best = q; kind = 'hunt'; } }
    }
    if (best) { if (a.tgt !== best || st !== kind) setSt(a, kind, best); return; }
    if (st !== 'heel') setSt(a, 'heel');
  }

  function growUp(W, a) {
    a.pup = false; express(a); a.hp = a.hpMax; a.h = 0.25; a.grow = 0;
    if (a.dog) {
      if (a.throwback) {
        a.dog = false; a.name = ''; a.den = nearestDen(W, a).i; setSt(a, 'rest'); a.throwback = false;
        W.tally.throwbacks++;
        const m = a.mom && a.mom.name ? a.mom.name + "'s pup" : 'A pup of yours';
        say(W, m + ' was born dark, and has turned back to the wild.', 'bad'); ev(W, 'throwback', a.x, a.y);
      } else { a.name = nameFor(W); setSt(a, 'heel'); a.heel = DG.heel(a.F); say(W, a.name + ' is grown.', ''); ev(W, 'grown', a.x, a.y); }
    } else setSt(a, 'rest');
  }
  function bond(W, a) {
    a.dog = true; a.name = nameFor(W); a.heel = DG.heel(a.F); a.fed = false; a.ready = false; a.meals = 0; a.h = 0; a.hp = a.hpMax; a.fedT = DG.fedFor; a.rage = false; a.scare = 0;
    const den = W.dens[a.den]; if (den && den.waiting === a) den.waiting = null;
    a.den = -1; setSt(a, 'heel'); bubble(a, 'love', 3);
    W.tally.bonded++;
    say(W, a.name + ' ate at your fire. It is yours.', 'good'); ev(W, 'bond', a.x, a.y);
  }
  function goWild(W, a) {
    a.dog = false; W.tally.lostDogs++;
    say(W, a.name + ' went hungry, and went back to the wild.', 'bad'); ev(W, 'throwback', a.x, a.y);
    a.name = ''; a.den = nearestDen(W, a).i; a.h = 0.6; setSt(a, 'rest');
  }
  function bitePlayer(W, a) {
    const P = W.player, dmg = a.bite;
    P.hp -= dmg; P.hurtT = 0.45; P.bites++; W.tally.bitten++;
    ev(W, 'bite', P.x, P.y, dmg);
    feed(W, a, 'bite');
    a.noRush = W.t + 3;
    once(W, 'bit', 'What bit you has eaten. It will breed.', 'bad');
    if (P.hp <= 0) { P.hp = 0; P.dead = true; P.sitting = false; W.over = { why: 'died', t: W.t }; say(W, 'You are dead. ' + (a.scale > 1.2 ? 'A great wolf' : 'A wolf') + ' has eaten.', 'bad'); ev(W, 'dead', P.x, P.y); }
  }
  function arriveDen(W, a, den) {
    const w = den.waiting;
    if (w && w !== a && !w.dead && w.st === 'wait') {
      den.litters.push({ t: WO.gestate, ga: w.g.slice(), gb: a.g.slice(), mom: w, n: WO.litter((w.L + a.L) / 2), sa: w.src || 'own', sb: a.src || 'own', done: false });
      for (const b of [a, w]) { b.meals = 0; b.ready = false; b.fed = false; setSt(b, 'rest'); bubble(b, 'love', 2.5); }
      den.waiting = null; W.tally.litters++;
      ev(W, 'pair', den.x, den.y, den.i);
    } else { den.waiting = a; setSt(a, 'wait'); }
  }

  function actWolf(W, a) {
    const P = W.player, st = a.st, t = a.tgt;
    const sp = a.pup ? a.speed * WO.pupSpeed : a.speed;
    switch (st) {
      case 'rest': {
        const den = W.dens[a.den] || nearestDen(W, a);
        a.tt -= DT;
        if (a.tt <= 0) { a.tt = 2 + W.rnd() * 5; const an = W.rnd() * TAU, r = 30 + W.rnd() * 110; a.tx = den.x + Math.cos(an) * r; a.ty = den.y + Math.sin(an) * r; }
        const d = moveTo(a, a.tx, a.ty, dist(a, den) > 220 ? sp * 0.8 : sp * 0.35);
        if (d < 6) { a.vx = 0; a.vy = 0; }
        break;
      }
      case 'prowl': {
        a.tt -= DT;
        if (a.tt <= 0 || hyp(a.tx - a.x, a.ty - a.y) < 12) {
          if (a.tt > 0 && a.tt < 90) { a.vx *= 0.8; a.vy *= 0.8; break; }
          /* one of the three burrows nearest it, not the one it has just left */
          let b1 = null, b2 = null, b3 = null, d1 = Infinity, d2 = Infinity, d3 = Infinity;
          for (const b of W.burrows) {
            if (b.i === a.lastB) continue;
            const d = dist(a, b);
            if (d < d1) { b3 = b2; d3 = d2; b2 = b1; d2 = d1; b1 = b; d1 = d; } else if (d < d2) { b3 = b2; d3 = d2; b2 = b; d2 = d; } else if (d < d3) { b3 = b; d3 = d; }
          }
          const r = W.rnd(), b = r < 0.5 || !b2 ? b1 : r < 0.8 || !b3 ? b2 : b3, an = W.rnd() * TAU, rr = 50 + W.rnd() * 90;
          if (b) { a.lastB = b.i; a.tx = b.x + Math.cos(an) * rr; a.ty = b.y + Math.sin(an) * rr; }
          a.tt = 100;
        }
        if (moveTo(a, a.tx, a.ty, sp * 0.7) < 12) a.tt = 3 + W.rnd() * 5;
        break;
      }
      case 'pace': {
        /* round the man at the edge of its fear; with none left it closes to springing distance */
        const De = Math.max(a.De + 10, 56), dP = dist(a, P);
        if (dP > De + 90) { a.ang = Math.atan2(a.y - P.y, a.x - P.x); moveTo(a, P.x + Math.cos(a.ang) * De, P.y + Math.sin(a.ang) * De, sp); }
        else {
          a.tt -= DT; if (a.tt <= 0) { a.tt = 2 + W.rnd() * 4; if (W.rnd() < 0.4) a.dir = -a.dir; }
          a.ang += a.dir * (sp * 0.45 / Math.max(70, De)) * DT;
          moveTo(a, P.x + Math.cos(a.ang) * De, P.y + Math.sin(a.ang) * De, hyp(P.vx, P.vy) > 20 || dP < De - 12 ? sp : sp * 0.5);
        }
        break;
      }
      case 'go': {
        if (!t || t.gone || t.n <= 0) { setSt(a, a.dog ? 'heel' : 'rest'); a.think = 0; break; }
        if (moveTo(a, t.x, t.y, sp) < 9) { setSt(a, 'eat', t); a.tt = WO.eatTime; a.vx = 0; a.vy = 0; }
        break;
      }
      case 'eat': {
        a.vx = 0; a.vy = 0; a.tt -= DT;
        if (a.tt <= 0) {
          if (t && !t.gone && t.n > 0) { t.n--; feed(W, a, t.by === 'man' ? 'left' : t.wolf ? 'kin' : 'own'); }
          else { setSt(a, a.dog ? 'heel' : 'rest'); a.think = 0; }
        }
        break;
      }
      case 'hunt': {
        if (!t || t.dead) { setSt(a, a.dog ? 'heel' : 'rest'); a.think = 0; break; }
        a.tt += DT;
        if (a.tt > WO.huntFor) { a.noHunt = W.t + WO.huntRest; setSt(a, a.dog ? 'heel' : 'rest'); a.think = 0; break; }
        if (moveTo(a, t.x + t.vx * 0.15, t.y + t.vy * 0.15, sp * WO.huntBoost) < a.r + 7 && a.biteT <= 0) {
          a.biteT = WO.biteEvery; hurt(W, t, a.bite, a);
          if (t.dead) { setSt(a, 'eat', t.carc); a.tt = WO.eatTime; }
        }
        break;
      }
      case 'rush': {
        if (!t || t.dead) { setSt(a, 'rest'); a.think = 0; break; }
        const d = moveTo(a, t.x, t.y, sp * WO.rushBoost);
        if (d < a.r + t.r + 5) setSt(a, 'fight', t);
        break;
      }
      case 'crouch': {
        a.vx = 0; a.vy = 0; a.tt -= DT;
        if (a.tt <= 0) { setSt(a, 'lunge', P); ev(W, 'lunge', a.x, a.y); }
        break;
      }
      case 'lunge': {
        const v = WO.lungeSpeed;
        a.vx = a.lx * v; a.vy = a.ly * v; a.ll -= v * DT;
        if (!P.dead && hyp(a.x - P.x, a.y - P.y) < WO.biteR + a.r) { bitePlayer(W, a); break; }
        /* a dog in the way takes it on the shoulder */
        for (const b of W.wolves) {
          if (b.dead || !b.dog || b.pup || b.st === 'whelp') continue;
          if (hyp(a.x - b.x, a.y - b.y) < a.r + b.r + 2) { setSt(a, 'fight', b); if (b.st !== 'fight' && b.st !== 'eat') setSt(b, 'fight', a); W.tally.caught++; ev(W, 'caught', a.x, a.y); break; }
        }
        if (a.st === 'lunge' && a.ll <= 0) { setSt(a, 'spent'); a.tt = WO.spent; W.tally.dodged++; ev(W, 'dodge', a.x, a.y); }
        break;
      }
      case 'spent': {
        a.vx *= 0.86; a.vy *= 0.86; a.tt -= DT;
        if (a.tt <= 0) { a.noRush = W.t + WO.again; toPace(W, a); }
        break;
      }
      case 'fight': {
        /* what has eaten at the fire is no longer fought */
        if (t && !t.dead && a.dog && t.dog) { setSt(a, 'heel'); a.think = 0; break; }
        if (!t || t.dead) {
          if (t && t.carc && !t.carc.gone && t.carc.n > 0 && t.by === a) { setSt(a, 'eat', t.carc); a.tt = WO.eatTime; }
          else { setSt(a, a.dog ? 'heel' : 'rest'); a.think = 0; }
          break;
        }
        const d = moveTo(a, t.x, t.y, sp * 1.05);
        if (d < a.r + t.r + 6) {
          a.vx *= 0.6; a.vy *= 0.6;
          if (a.biteT <= 0) {
            a.biteT = WO.biteEvery;
            hurt(W, t, a.bite, a);
            if (t.dead) { t.by = a; if (a.dog) ev(W, 'bark', a.x, a.y); }
            else if (t.sp === 'wolf' && !t.pup && !t.dog && a.dog) {
              /* a wolf with fear left gives ground to a dog as it does to the man; one with none turns on it */
              if (COMING[t.st] === 1 || t.st === 'crouch' || t.rage || fearNow(W, t) < WO.rushD) { if (t.st !== 'fight' && t.st !== 'lunge') setSt(t, 'fight', a); }
              else { t.scare = W.t + WO.scare; if (t.st !== 'home') { toPace(W, t); t.De = fearNow(W, t); } }
            } else if (t.dog && !t.pup && t.st !== 'fight' && t.st !== 'whelp' && t.st !== 'eat' && t.hp >= t.hpMax * DG.quitAt) setSt(t, 'fight', a);
          }
        }
        break;
      }
      case 'home': {
        const den = W.dens[a.den] || nearestDen(W, a);
        const d = moveTo(a, den.x, den.y, sp);
        if (d < 24) arriveDen(W, a, den);
        break;
      }
      case 'wait': {
        a.vx = 0; a.vy = 0;
        if (a.h >= WO.seekAt) { const den = W.dens[a.den]; if (den && den.waiting === a) den.waiting = null; a.fed = false; a.ready = false; a.meals = 0; setSt(a, 'rest'); a.think = 0; }
        break;
      }
      case 'gift': {
        if (!t || t.gone) { a.gift = null; setSt(a, a.dog ? 'heel' : 'rest'); a.think = 0; break; }
        if (moveTo(a, t.x, t.y, sp) < 8) { setSt(a, 'bond', t); a.tt = 0.8; a.vx = 0; a.vy = 0; }
        break;
      }
      case 'bond': {
        a.vx = 0; a.vy = 0; a.tt -= DT;
        if (a.tt <= 0) {
          if (t && !t.gone) { t.gone = true; a.gift = null; if (a.dog) feed(W, a); else { W.tally.meals.fire++; bond(W, a); } }
          else { a.gift = null; setSt(a, a.dog ? 'heel' : 'rest'); a.think = 0; }
        }
        break;
      }
      case 'heel': {
        const hx = P.x + Math.cos(a.slot) * a.heel, hy = P.y + Math.sin(a.slot) * a.heel, d = hyp(hx - a.x, hy - a.y);
        if (d > 14) moveTo(a, hx, hy, d > 60 ? sp : Math.min(sp, PL.speed * 0.9)); else { a.vx *= 0.8; a.vy *= 0.8; }
        a.slot += a.dir * 0.05 * DT;
        break;
      }
      case 'whelp': {
        a.vx = 0; a.vy = 0; a.tt -= DT;
        if (a.tt <= 0) {
          const B = t;
          if (B && !B.dead) {
            /* a pup for each portion laid down, up to what the pair would bear */
            const n = Math.min(WO.litter((a.L + B.L) / 2), Math.max(0, P.pouch - 1));
            let tb = 0;
            for (let k = 0; k < n; k++) { const p = makePup(W, breed(W, a.g, B.g), -1, a.x + (W.rnd() - 0.5) * 24, a.y + (W.rnd() - 0.5) * 24, a, true); p.heel = 26 + W.rnd() * 20; if (p.throwback) tb++; }
            P.pouch -= n; W.tally.born += n;
            if (n) { say(W, a.name + ' and ' + B.name + ': ' + n + (n === 1 ? ' pup' : ' pups') + (tb ? ', ' + tb + ' born dark.' : '.'), 'good'); ev(W, 'born', a.x, a.y, n); }
          }
          setSt(a, 'heel');
        }
        break;
      }
      case 'pup': {
        if (a.dog) {
          const m = a.mom && !a.mom.dead && a.mom.dog ? a.mom : P, hx = m.x + Math.cos(a.slot) * (a.heel || 30), hy = m.y + Math.sin(a.slot) * (a.heel || 30);
          if (hyp(hx - a.x, hy - a.y) > 10) moveTo(a, hx, hy, sp); else { a.vx *= 0.7; a.vy *= 0.7; }
        } else {
          const m = a.mom && !a.mom.dead && !a.mom.dog && !COMING[a.mom.st] && a.mom.st !== 'crouch' && dist(a.mom, W.dens[a.den] || a.mom) < 300 ? a.mom : W.dens[a.den] || nearestDen(W, a);
          const hx = m.x + Math.cos(a.slot) * 26, hy = m.y + Math.sin(a.slot) * 26;
          if (hyp(hx - a.x, hy - a.y) > 12) moveTo(a, hx, hy, sp); else { a.vx *= 0.7; a.vy *= 0.7; }
        }
        break;
      }
    }
    /* fear: a wild wolf that is not coming in keeps its distance from the man, and gives ground when he walks at it */
    if (!a.dog && !P.dead && !a.rage && st !== 'rush' && st !== 'gift' && st !== 'bond' && st !== 'fight' && st !== 'crouch' && st !== 'lunge' && st !== 'spent') {
      const calm = a.pup || a.fed || (a.h < WO.seekAt && W.t >= a.scare), fd = (calm ? a.D : st === 'eat' || st === 'go' ? Math.min(a.De, 20) : a.De) * 0.92, dx = a.x - P.x, dy = a.y - P.y, d = hyp(dx, dy);
      if (d < fd && d > 0.01) { const k = Math.min(1, 12 * DT); a.vx += (dx / d * sp - a.vx) * k; a.vy += (dy / d * sp - a.vy) * k; }
    }
    a.x += a.vx * DT; a.y += a.vy * DT;
    a.odo += hyp(a.vx, a.vy) * DT;
    if (st === 'pace' && !P.dead) a.face = P.x >= a.x ? 1 : -1;
    else if (Math.abs(a.vx) > 8) a.face = a.vx > 0 ? 1 : -1;
    const d = hyp(a.x, a.y), lim = W.R - 30;
    if (d > lim) { a.x *= lim / d; a.y *= lim / d; }
  }

  function stepWolf(W, a) {
    const P = W.player;
    if (a.flash > 0) a.flash -= DT;
    if (a.biteT > 0) a.biteT -= DT;
    if (a.bubT > 0) { a.bubT -= DT; if (a.bubT <= 0) a.bub = ''; }
    if (a.fedT > 0) a.fedT -= DT;
    if (a.pup) {
      /* by the fire a pup grows fast */
      a.grow -= DT * (a.dog && P.sitting && P.sitT >= PL.fireAfter && dist(a, P) < PL.warmR ? PL.warmGrow : 1);
      if (a.grow <= 0) growUp(W, a);
    } else {
      a.h += a.hr * DT;
      if (a.h >= 1) {
        if (a.dog) goWild(W, a);
        else { a.dead = true; W.tally.starved++; W.bones.push({ x: a.x, y: a.y, t: 0 }); const den = W.dens[a.den]; if (den && den.waiting === a) den.waiting = null; ev(W, 'starve', a.x, a.y); return; }
      }
    }
    if (W.t >= a.think) { a.think = W.t + 0.125; if (a.dog) thinkDog(W, a); else thinkWild(W, a); }
    actWolf(W, a);
  }

  /* bodies do not stand inside one another */
  const GRID = 48;
  function separate(W) {
    const cells = W._cells || (W._cells = new Map());
    cells.clear();
    const ws = W.wolves;
    for (let i = 0; i < ws.length; i++) {
      const a = ws[i]; if (a.dead) continue;
      const k = (((a.x / GRID) | 0) + 64) * 4096 + ((a.y / GRID) | 0) + 64;
      let c = cells.get(k); if (!c) { c = []; cells.set(k, c); }
      c.push(a);
    }
    for (let i = 0; i < ws.length; i++) {
      const a = ws[i]; if (a.dead || a.st === 'eat' || a.st === 'bond' || a.st === 'whelp' || a.st === 'wait' || a.st === 'lunge' || a.st === 'crouch') continue;
      const cx = ((a.x / GRID) | 0) + 64, cy = ((a.y / GRID) | 0) + 64;
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
        const c = cells.get((cx + ox) * 4096 + cy + oy); if (!c) continue;
        for (let j = 0; j < c.length; j++) {
          const b = c[j]; if (b === a || b.id < a.id) continue;
          const dx = b.x - a.x, dy = b.y - a.y, rr = (a.r + b.r) * 1.15, d2 = dx * dx + dy * dy;
          if (d2 >= rr * rr || d2 < 0.0001) continue;
          const d = Math.sqrt(d2), push = (rr - d) * 0.25, ux = dx / d, uy = dy / d;
          a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
        }
      }
    }
  }

  /* ---------- prey ---------- */
  function threatTo(W, q, r) {
    const P = W.player; let best = null, bd = r;
    if (!P.dead) { const d = dist(q, P); if (d < bd) { bd = d; best = P; } }
    for (const a of W.wolves) { if (a.dead || a.pup) continue; const dx = a.x - q.x, dy = a.y - q.y; if (dx > bd || dx < -bd || dy > bd || dy < -bd) continue; const d = hyp(dx, dy); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  function stepPrey(W, q) {
    if (q.flash > 0) q.flash -= DT;
    const rab = q.sp === 'rabbit', C = rab ? D.rabbit : D.deer;
    if (W.t >= q.think) {
      q.think = W.t + 0.2;
      const th = threatTo(W, q, C.fleeR);
      if (th) { q.st = 'flee'; q.th = th; q.tt = rab ? 1.5 : 3; }
      else if (q.st === 'flee') { q.tt -= 0.2; if (q.tt <= 0) q.st = 'graze'; }
      if (!rab && W.season === 3 && q.st !== 'leave') { q.st = 'leave'; const an = Math.atan2(q.y, q.x); q.tx = Math.cos(an) * (W.R + 60); q.ty = Math.sin(an) * (W.R + 60); }
    }
    let sp = 0, tx = q.x, ty = q.y;
    if (q.st === 'leave') { sp = C.speed * 0.7; tx = q.tx; ty = q.ty; if (hyp(q.x, q.y) > W.R - 34) { q.dead = true; q.left = true; return; } }
    else if (q.st === 'flee' && q.th) {
      let dx = q.x - q.th.x, dy = q.y - q.th.y; const d = hyp(dx, dy) || 1; dx /= d; dy /= d;
      if (rab) {
        const b = W.burrows[q.b], bx = b.x - q.x, by = b.y - q.y, bdist = hyp(bx, by) || 1;
        if (bdist < 14) { q.dead = true; q.hid = true; b.inside++; b.out--; b.safeT = 5; return; }
        dx = dx * 0.55 + bx / bdist * 0.75; dy = dy * 0.55 + by / bdist * 0.75;
        const z = Math.sin(W.t * 9 + q.id) * 0.5, nx = -dy, ny = dx; dx += nx * z; dy += ny * z;
      }
      const m = hyp(dx, dy) || 1; tx = q.x + dx / m * 40; ty = q.y + dy / m * 40; sp = C.speed;
    } else {
      q.tt -= DT;
      if (q.tt <= 0) {
        q.tt = 2 + W.rnd() * 5; q.idle = W.rnd() < 0.55;
        if (rab) { const b = W.burrows[q.b], an = W.rnd() * TAU, r = 20 + W.rnd() * C.home; q.tx = b.x + Math.cos(an) * r; q.ty = b.y + Math.sin(an) * r; }
        else { const h = W.herds[q.herd]; q.tx = h.x + q.ox + (W.rnd() - 0.5) * 40; q.ty = h.y + q.oy + (W.rnd() - 0.5) * 40; }
        if (rab && D.SEASONS[W.season].rabbits === 0) { const b = W.burrows[q.b]; q.tx = b.x; q.ty = b.y; q.idle = false; }
      }
      if (rab && D.SEASONS[W.season].rabbits === 0) { const b = W.burrows[q.b]; if (hyp(b.x - q.x, b.y - q.y) < 12) { q.dead = true; q.hid = true; b.inside++; b.out--; return; } }
      if (!q.idle && hyp(q.tx - q.x, q.ty - q.y) > 5) { tx = q.tx; ty = q.ty; sp = C.walk; }
    }
    if (sp > 0) moveTo(q, tx, ty, sp); else { q.vx *= 0.8; q.vy *= 0.8; }
    q.x += q.vx * DT; q.y += q.vy * DT; q.odo += hyp(q.vx, q.vy) * DT;
    if (Math.abs(q.vx) > 6) q.face = q.vx > 0 ? 1 : -1;
    const d = hyp(q.x, q.y), lim = W.R - 30;
    if (d > lim && q.st !== 'leave') { q.x *= lim / d; q.y *= lim / d; }
  }
  function stepBurrows(W) {
    const S = D.SEASONS[W.season];
    for (const b of W.burrows) {
      const pop = b.inside + b.out;
      if (pop < S.rabbits && pop > 0) { b.acc += S.grow * (0.3 + pop / S.rabbits) * DT; if (b.acc >= 1) { b.acc -= 1; b.inside++; } }
      else if (pop === 0 && S.rabbits > 0) { b.acc += S.grow * 0.12 * DT; if (b.acc >= 1) { b.acc -= 1; b.inside++; } }
      if (b.safeT > 0) { b.safeT -= DT; continue; }
      b.emergeT -= DT;
      if (b.inside > 0 && b.emergeT <= 0 && S.rabbits > 0) {
        b.emergeT = 1.2 + W.rnd() * 3;
        if (threatTo(W, b, 110)) { b.safeT = 2.5; continue; }
        b.inside--; b.out++;
        W.prey.push({ id: W.nextId++, sp: 'rabbit', b: b.i, x: b.x + (W.rnd() - 0.5) * 8, y: b.y + (W.rnd() - 0.5) * 8, vx: 0, vy: 0, face: W.rnd() < 0.5 ? 1 : -1, odo: 0,
          hp: D.rabbit.hp, st: 'graze', tx: b.x, ty: b.y, tt: 0, think: W.t + W.rnd() * 0.2, flash: 0, dead: false, r: 5 });
      }
    }
    for (const h of W.herds) {
      h.moveT -= DT;
      if (h.moveT <= 0) { h.moveT = 14 + W.rnd() * 16; const an = W.rnd() * TAU, r = 250 + W.rnd() * 700; h.tx = Math.cos(an) * r; h.ty = Math.sin(an) * r; }
      const dx = h.tx - h.x, dy = h.ty - h.y, d = hyp(dx, dy);
      if (d > 4) { h.x += dx / d * 14 * DT; h.y += dy / d * 14 * DT; }
    }
  }

  /* ---------- everything else that moves ---------- */
  function stepSpears(W) {
    const P = W.player;
    for (const s of W.spears) {
      if (s.left <= 0) continue;
      const stepLen = hyp(s.vx, s.vy) * DT;
      s.x += s.vx * DT; s.y += s.vy * DT; s.left -= stepLen;
      let hit = null;
      for (const a of W.wolves) { if (a.dead || a.dog || a.st === 'gift' || a.st === 'bond') continue; if (hyp(a.x - s.x, a.y - s.y) < PL.spear.r + a.r * 0.6) { hit = a; break; } }
      if (!hit) for (const q of W.prey) { if (q.dead) continue; if (hyp(q.x - s.x, q.y - s.y) < PL.spear.r + 3) { hit = q; break; } }
      if (hit) { hurt(W, hit, s.dmg, 'spear'); s.left = -1; }
      else if (s.left <= 0) { P.misses++; ev(W, 'miss', s.x, s.y); }
    }
    if (W.spears.length && W.spears[0].left <= 0) W.spears = W.spears.filter(s => s.left > 0);
  }
  function stepThings(W) {
    for (const c of W.meat) {
      if (c.gone) continue;
      c.t += DT;
      if (c.n <= 0 || c.t > D.meat.rot) { c.gone = true; if (c.sp !== 'bait') W.bones.push({ x: c.x, y: c.y, t: 0 }); }
    }
    for (const g of W.gifts) {
      if (g.gone) continue;
      g.t += DT;
      const a = g.to, P = W.player;
      if (!a || a.dead || g.t > 7 || (!a.dog && hyp(g.x - P.x, g.y - P.y) > 70) || (a.st !== 'gift' && a.st !== 'bond')) {
        /* nobody came for it: it is meat on the ground like any other */
        g.gone = true; if (a) a.gift = null;
        const c = lump(g.x, g.y, 1, 'bait'); c.laid = true; c.far = false; c.taken = true; W.meat.push(c);
        if (a && !a.dead && !a.dog && (a.st === 'gift' || a.st === 'bond')) { setSt(a, 'rest'); a.think = 0; }
      }
    }
    for (const d of W.dens) {
      for (const l of d.litters) {
        if (l.done) continue;
        l.t -= DT;
        if (l.t <= 0 && W.stats.wild.n < WO.cap) {
          l.done = true;
          for (let k = 0; k < l.n; k++) makePup(W, breed(W, l.ga, l.gb), d.i, d.x + (W.rnd() - 0.5) * 30, d.y + (W.rnd() - 0.5) * 30, l.mom && !l.mom.dead ? l.mom : null, false);
          d.born += l.n; W.tally.wildBorn += l.n; W.stats.wild.n += l.n;
          W.tally.raised[l.sa] += l.n / 2; W.tally.raised[l.sb] += l.n / 2;
          ev(W, 'litter', d.x, d.y, { den: d.i, n: l.n });
        }
      }
      if (d.litters.length && d.litters[0].done) d.litters = d.litters.filter(l => !l.done);
    }
    if ((W.n & 63) === 0) {
      for (const f of W.fires) f.t += 64 * DT;
      for (const b of W.bones) b.t += 64 * DT;
      W.fires = W.fires.filter(f => f.t < 120);
      W.bones = W.bones.filter(b => b.t < D.meat.bones);
      W.meat = W.meat.filter(c => !c.gone);
      W.gifts = W.gifts.filter(g => !g.gone);
      W.wolves = W.wolves.filter(a => !a.dead);
      W.prey = W.prey.filter(q => !q.dead);
    }
  }

  /* what the pool of blood looks like now: counts and means */
  function pool(list) {
    const o = { n: list.length, F: 0, S: 0, V: 0, L: 0 };
    for (const a of list) { o.F += a.F; o.S += a.S; o.V += a.V; o.L += a.L; }
    if (o.n) { o.F /= o.n; o.S /= o.n; o.V /= o.n; o.L /= o.n; }
    return o;
  }
  function stats(W) {
    const P = W.player, wild = [], pack = [];
    let rush = 0, near = 0, pups = 0, hungry = 0, inReach = 0;
    for (const d of W.dens) { d.n = 0; d.na = 0; d.hunger = 0; d.F = 0; d.S = 0; d.V = 0; d.L = 0; }
    for (const a of W.wolves) {
      if (a.dead) continue;
      if (a.dog) { if (a.pup) pups++; else pack.push(a); continue; }
      wild.push(a);
      const d = W.dens[a.den]; if (d) { d.n++; d.F += a.F; d.S += a.S; d.V += a.V; d.L += a.L; if (!a.pup) { d.na++; d.hunger += a.h; } }
      if (a.st === 'crouch' || a.st === 'lunge' || a.st === 'spent') rush++;
      if (a.h > 0.6) hungry++;
      const dp = dist(a, P);
      if (dp < 420) near++;
      if (dp < W.reach) inReach++;
    }
    for (const d of W.dens) { if (d.n) { d.F /= d.n; d.S /= d.n; d.V /= d.n; d.L /= d.n; } if (d.na) d.hunger /= d.na; }
    let rabbits = 0, deer = 0;
    for (const q of W.prey) if (!q.dead) { if (q.sp === 'rabbit') rabbits++; else deer++; }
    for (const b of W.burrows) rabbits += b.inside;
    W.stats = { wild: pool(wild), pack: pool(pack), pups, rush, near, hungry, inReach, rabbits, deer, meat: W.meat.reduce((s, c) => s + (c.gone ? 0 : c.n), 0) };
    if (W.stats.wild.n > W.tally.peakWild) W.tally.peakWild = W.stats.wild.n;
    if (pack.length > W.tally.peakPack) W.tally.peakPack = pack.length;
    if (rush >= 4 && P.swarmT <= 0) { P.swarms++; P.swarmT = 8; }
  }
  Sim.stats = stats;

  /* ---------- one sixtieth of a second ---------- */
  Sim.step = function (W, inp) {
    if (W.over) return;
    W.t += DT; W.n++;
    const s = seasonAt(W.t);
    if (s !== W.season) {
      W.season = s; ev(W, 'season', 0, 0, s);
      say(W, [null, 'Summer. The burrows are full, and so the dens will be.', 'Autumn. The grass has stopped. What you leave lying is most of what there is.', 'Winter. Nothing is left to eat but what you kill, your dogs, and you.'][s], 'season');
    }
    stepPlayer(W, inp);
    const ws = W.wolves;
    for (let i = 0, n = ws.length; i < n; i++) { const a = ws[i]; if (!a.dead) stepWolf(W, a); }
    if (W.n & 1) separate(W);
    const pr = W.prey;
    for (let i = 0, n = pr.length; i < n; i++) { const q = pr[i]; if (!q.dead) stepPrey(W, q); }
    stepBurrows(W);
    stepSpears(W);
    stepThings(W);
    W.statT -= DT;
    if (W.statT <= 0) {
      W.statT = 0.5; stats(W);
      /* a den gone hungry is heard: its wolves will be coming, the boldest first */
      for (const d of W.dens) {
        if (!d.called && d.na >= 4 && d.hunger >= WO.hungryDen) { d.called = true; say(W, 'The ' + d.name + ' is hungry. ' + d.na + ' grown wolves, and nothing brought home.', 'bad'); ev(W, 'howl', d.x, d.y, d.i); }
        else if (d.called && d.hunger < WO.hungryDen - 0.15) d.called = false;
      }
      W.histT -= 0.5;
      if (W.histT <= 0) { W.histT = 5; const w = W.stats.wild, p = W.stats.pack; W.hist.push({ t: W.t, wn: w.n, wF: w.F, wS: w.S, wV: w.V, wL: w.L, pn: p.n, pF: p.F, pS: p.S, pV: p.V, rabbits: W.stats.rabbits }); }
      if (!W.over && !W.player.dead) {
        if (W.stats.wild.n === 0 && W.t > 5) once(W, 'quiet', 'The valley is quiet. No wild wolf is left in it, and so no meat but rabbits.', 'bad');
        if (W.t >= D.YEAR) { W.over = { why: 'thaw', t: W.t }; say(W, 'The thaw. The rabbits are up again, and the wolves turn to them.', 'good'); ev(W, 'end', 0, 0); }
      } else if (!W.over && W.t >= D.YEAR) W.over = { why: 'thaw', t: W.t };
    }
  };

  /* what is left when the year is over: for the end card, and for the next year's founders */
  Sim.summary = function (W) {
    stats(W);
    const P = W.player, dogs = W.wolves.filter(a => !a.dead && a.dog && !a.pup).sort((a, b) => b.kills - a.kills);
    return { why: W.over ? W.over.why : 'going', t: W.t, year: W.year, seed: W.seed, wild: W.stats.wild, pack: W.stats.pack, pups: W.stats.pups, tally: W.tally, knacks: Object.keys(P.knacks),
      dogs: dogs.map(a => ({ name: a.name, g: a.g.slice(), F: a.F, S: a.S, V: a.V, L: a.L, H: a.H, kills: a.kills })),
      dens: W.dens.map(d => ({ name: d.name, n: d.n, F: d.F, S: d.S, V: d.V, L: d.L })), hist: W.hist };
  };
})(typeof globalThis !== 'undefined' ? (globalThis.EV = globalThis.EV || {}) : (window.EV = window.EV || {}));
