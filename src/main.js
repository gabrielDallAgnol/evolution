/* The loop: load the pictures, show the card, then step the valley sixty times a second and draw it.
   Test hooks in the address: ?seed=7 &bot=keeper &speed=8 &auto=1 (skip the card) &until=120 (stop there and report). */
(function (EV) {
  'use strict';
  const D = EV.D, Sim = EV.Sim, V = EV.view, I = EV.input, U = EV.ui, Snd = EV.sound, G = EV.gfx;
  const q = new URLSearchParams(location.search);
  const M = (EV.main = { W: null, state: 'load', paused: false, speed: Math.max(0.25, +q.get('speed') || 1), bot: q.get('bot') || '', until: +q.get('until') || 0,
    seed: q.get('seed') ? +q.get('seed') | 0 : ((Date.now() / 1000) | 0) % 100000, year: 1, carry: null, first: null });
  let cv, ctx, last = 0, acc = 0, act = false, mem = null, endT = 0, loaded = false, goBtn = null;
  const inp = { x: 0, y: 0, act: false };

  const CUE = { hit: 'hit', kill: 'kill', bite: 'hurt', 'throw': 'throw', miss: 'miss', take: 'take', eat: 'eat', bark: 'bark', dogdead: 'yelp', bond: 'bond', knack: 'idea',
    born: 'born', litter: 'bred', throwback: 'lost', howl: 'howl', season: 'season', end: 'end', dead: 'end', heal: 'bright', grown: 'first' };

  function newYear(seed, opts) {
    M.W = Sim.create(seed, opts);
    Sim.stats(M.W);
    M.first = Object.assign({}, M.W.stats.wild);
    mem = M.bot && EV.botMem ? EV.botMem(seed) : null;
    V.setWorld(M.W); U.reset(); I.clear();
    acc = 0; endT = 0; act = false; M.paused = false; M.state = 'play';
    U.hide();
  }
  M.begin = function () { M.year = 1; M.carry = null; newYear(M.seed, { year: 1 }); };
  M.again = function () { newYear(M.W.seed, Object.assign({ year: M.year }, M.carry || {})); };
  M.next = function () {
    const s = Sim.summary(M.W);
    M.year++; M.carry = { founders: s.dens, dogs: s.dogs.slice(0, 2) };
    newYear(M.W.seed + 1, Object.assign({ year: M.year }, M.carry));
  };
  M.pause = function (on) {
    if (M.state !== 'play') return;
    M.paused = on === undefined ? !M.paused : on;
    if (M.paused) U.pause(() => M.pause(false), M.W); else { U.hide(); I.clear(); }
  };

  function step() {
    const W = M.W;
    if (mem) { const b = EV.botStep(W, mem, M.bot); inp.x = b.x; inp.y = b.y; inp.act = !!b.act; }
    else {
      /* the screen is the ground seen from a slope: up and down on it are twice as far on the ground */
      const k = Math.min(1, Math.hypot(I.x, I.y)), wx = I.x, wy = I.y * 2, m = Math.hypot(wx, wy) || 1;
      inp.x = wx / m * k; inp.y = wy / m * k; inp.act = act; act = false;
    }
    Sim.step(W, inp);
    for (const e of W.ev) { V.onEvent(e); const c = CUE[e.k]; if (c && Snd) Snd.play(c); }
    /* whoever reads what the valley reports empties the list */
    W.ev.length = 0;
  }

  function stick() {
    const s = I.stick; if (!s || M.state !== 'play' || M.paused) return;
    const r = window.devicePixelRatio > 1 ? Math.min(2, window.devicePixelRatio) : 1;
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,247,220,.35)'; ctx.beginPath(); ctx.arc(s.ox, s.oy, 46, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,247,220,.4)'; ctx.beginPath(); ctx.arc(s.x, s.y, 16, 0, Math.PI * 2); ctx.fill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function report() {
    const W = M.W, s = Sim.summary(W);
    return { t: Math.round(W.t), why: s.why, hp: W.player.hp, pouch: W.player.pouch, wild: s.wild.n, F: +s.wild.F.toFixed(2), pack: s.pack.n, kills: s.tally.kills, bitten: s.tally.bitten, news: W.news.slice(-3).map(n => n.text) };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    if (!loaded) return;
    I.update();
    if (I.tap) { act = true; I.tap = null; }
    const W = M.W;
    if (M.state === 'play' && !M.paused && !M.held) {
      acc += dt * M.speed;
      const cap = Math.ceil(8 * M.speed);
      let n = 0;
      while (acc >= D.DT && n < cap) { step(); acc -= D.DT; n++; if (W.over) break; }
      if (n >= cap) acc = 0;
      if (M.until && W.t >= M.until && !window.done) { M.held = true; window.report = report(); window.done = true; }
      if (W.over) {
        endT += dt;
        if (endT > 1.8) { M.state = 'end'; const s = Sim.summary(W); window.report = report(); window.done = true; U.end(s, M.first, M.next, M.again); }
      }
    }
    if (W) {
      V.frame(M.paused ? 0 : dt);
      stick();
      if (M.state !== 'load') U.update(W, dt, M);
      if (Snd && W.stats) { const P = W.player; Snd.tension = Math.min(1, W.stats.rush / 5 + W.stats.near / 50); Snd.fire = P.sitting && !P.dead ? 1 : 0; Snd.wind = W.season === 3 ? 0.6 : 0.2; }
    }
  }

  window.addEventListener('load', () => {
    cv = document.getElementById('cv'); ctx = cv.getContext('2d');
    V.init(cv); I.attach(cv);
    window.addEventListener('resize', V.resize);
    window.addEventListener('orientationchange', () => setTimeout(V.resize, 200));
    document.addEventListener('visibilitychange', () => { if (document.hidden && M.state === 'play' && !M.paused && !M.bot) M.pause(true); });
    U.init({ act: () => { act = true; }, pause: () => M.pause(), sound: () => (Snd ? Snd.toggle() : false) });
    I.onKey = e => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') { if (M.state === 'play' && !M.paused) { act = true; e.preventDefault(); } }
      else if (e.code === 'KeyP' || e.code === 'Escape') M.pause();
      else if (e.code === 'KeyM' && Snd) U.sound(Snd.toggle());
    };
    window.onerror = (msg, src, line) => { window.report = { error: String(msg) + ' @' + String(src).split('/').pop() + ':' + line }; };
    goBtn = U.start(() => M.begin(), 0);
    G.load('assets/sprites/', () => {}).then(() => {
      loaded = true;
      /* a valley to look at behind the card */
      M.W = Sim.create(M.seed, { year: 1, ghost: true }); Sim.stats(M.W); V.setWorld(M.W);
      if (goBtn) goBtn.textContent = 'Begin the year';
      if (q.get('auto') || M.bot) M.begin();
    }, err => { window.report = { error: 'load: ' + err }; if (goBtn) goBtn.textContent = 'Could not load the pictures'; });
    requestAnimationFrame(frame);
  });
})(window.EV = window.EV || {});
