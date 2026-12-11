/* Drawing. The valley is a flat ground seen from above and in front: a thing at ground (x, y) is drawn at (x, y / 2),
   and what stands lower on the screen is drawn over what stands higher. One art pixel is S screen pixels. */
(function (EV) {
  'use strict';
  const D = EV.D, G = EV.gfx, Gr = EV.ground, Sim = EV.Sim, WO = D.wolf;
  const V = (EV.view = { S: 2, vw: 0, vh: 0 });
  const TAU = Math.PI * 2, hyp = Math.hypot;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  let cv = null, ctx = null, W = null;
  const cam = { x: 0, y: 0, shake: 0, sx: 0, sy: 0 };
  let cells = null, groundFrom = 0, groundTo = 0, groundMix = 1, clock = 0, hurtGlow = 0, knackShow = null;
  const parts = [], texts = [], flakes = [];
  const CELL = 256;
  V.cam = cam;

  V.init = function (canvas) { cv = canvas; ctx = cv.getContext('2d'); V.resize(); };
  V.resize = function () {
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(2, Math.round(cv.clientWidth * dpr)), h = Math.max(2, Math.round(cv.clientHeight * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    /* half steps: a phone held upright still sees a wolf at the edge of its fear */
    V.S = Math.max(1, Math.round(Math.min(w, h) / 260) / 2);
    V.vw = w / V.S; V.vh = h / V.S;
  };

  /* ---------- the still things: trees, stones, grass, and the rim of the bowl ---------- */
  const KINDS = {
    tree: { keys: ['tree'], sc: 1 }, oak: { keys: ['yar_oak'], sc: 0.72 }, tall: { keys: ['yar_tall_a', 'yar_tall_b'], sc: 0.8 }, pine: { keys: ['yar_pine_a', 'yar_pine_b'], sc: 1 },
    bush: { keys: ['yar_bush_a', 'yar_bush_b', 'yar_bush_c', 'yar_bush_d', 'yar_bush_e'], sc: 0.8 }, rock: { keys: ['yar_rock_a', 'yar_rock_b', 'yar_rock_c', 'yar_rock_d', 'yar_rock_e', 'yar_rock_f'], sc: 0.9 },
    grass: { keys: ['yar_grass_a', 'yar_grass_b'], sc: 0.55 }, fern: { keys: ['fern_a', 'fern_b'], sc: 1 }, log: { keys: ['yar_log_a', 'yar_log_b'], sc: 1 },
    shroom: { keys: ['mushrooms_a', 'mushrooms_b'], sc: 1 }, stump: { keys: ['prop_stump_fresh', 'prop_stump_mushrooms'], sc: 1 }, crag: { keys: ['crag_a', 'crag_b', 'crag_peak'], sc: 1.5 },
  };
  const SEASON_TREE = ['tree_blossom', 'tree_green', 'tree_gold', 'tree_bare_snow'];
  const LEAF = [['spring', 'spring'], ['tree', 'plain'], ['gold', 'red'], ['frost', 'frost']];
  function decorStrip(o, s) {
    const K = KINDS[o.kind], key = K.keys[o.v % K.keys.length], R = G.RAMP;
    switch (o.kind) {
      case 'tree': return G.strips[SEASON_TREE[s]];
      case 'oak': return s === 3 ? G.mapped('yar_oak_bare', 'bare', R.bark, null, K.sc) : G.mapped(key, 'l' + s + (o.v & 1), R[LEAF[s][o.v & 1]], R.bark, K.sc);
      case 'tall': return s === 3 ? G.mapped(key + '_bare', 'bare', R.bark, null, K.sc) : G.mapped(key, 'l' + s + (o.v & 1), R[LEAF[s][o.v & 1]], R.bark, K.sc);
      case 'pine': return G.mapped(key, s === 3 ? 'frost' : 'pine', s === 3 ? R.frost : R.pine, R.bark, K.sc);
      case 'bush': return G.mapped(key, 'l' + s + (o.v & 1), R[s === 3 ? 'frost' : LEAF[s][(o.v >> 1) & 1]], null, K.sc);
      case 'grass': return G.mapped(key, 'g' + s, R[['spring', 'plain', 'dry', 'frost'][s]], null, K.sc);
      case 'rock': return G.mapped(key, s === 3 ? 'snow' : 'rock', s === 3 ? R.snow : R.rock, null, K.sc);
      case 'log': return G.mapped(key, 'bark', R.bark, null, K.sc);
      case 'fern': case 'shroom': return s === 3 ? null : G.strips[key];
      default: return G.strips[key];
    }
  }
  function build() {
    const r = Sim.rng(W.seed * 7 + 13), R = W.R;
    cells = new Map();
    const blocked = (x, y, pad) => hyp(x, y) < 90 + pad || hyp(x, y) > R - 50 || W.dens.some(d => hyp(d.x - x, d.y - y) < 60 + pad) || W.burrows.some(b => hyp(b.x - x, b.y - y) < 26 + pad);
    const put = (kind, x, y) => {
      const k = ((x / CELL) | 0) + 64 + (((y / CELL) | 0) + 64) * 256;
      let c = cells.get(k); if (!c) { c = []; cells.set(k, c); }
      c.push({ kind, v: (r() * 64) | 0, x, y, st: [null, null, null, null], got: 0 });
    };
    const scatter = (kind, n, pad) => { for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R, x = Math.cos(a) * d, y = Math.sin(a) * d; if (!blocked(x, y, pad)) put(kind, x, y); } };
    for (let i = 0; i < 46; i++) {
      const a = r() * TAU, d = 200 + Math.sqrt(r()) * (R - 280), cx = Math.cos(a) * d, cy = Math.sin(a) * d, n = 2 + ((r() * 5) | 0), t = r();
      const kind = t < 0.38 ? 'tree' : t < 0.6 ? 'pine' : t < 0.82 ? 'tall' : 'oak';
      for (let k = 0; k < n; k++) { const x = cx + (r() - 0.5) * 170, y = cy + (r() - 0.5) * 170; if (!blocked(x, y, 40)) put(r() < 0.8 ? kind : 'bush', x, y); }
    }
    scatter('bush', 170, 10); scatter('rock', 120, 6); scatter('grass', 620, 0); scatter('fern', 150, 0); scatter('log', 26, 10); scatter('shroom', 40, 0); scatter('stump', 14, 10);
    /* the rim: crags and dark pines, three deep */
    for (let ring = 0; ring < 4; ring++) for (let a = 0; a < TAU; a += 0.026 + ring * 0.004) {
      const d = R + 6 + ring * 62 + r() * 44, an = a + r() * 0.02, t = r();
      put(t < 0.42 ? 'crag' : t < 0.8 ? 'pine' : 'tall', Math.cos(an) * d, Math.sin(an) * d);
    }
  }

  /* ---------- coats: Fear is lightness (pale is bold, near black is shy), Hue is the family colour ---------- */
  const HUES = [[150, 152, 162], [180, 146, 106], [172, 110, 76], [216, 202, 172]];
  const LIGHT = [1.32, 1.1, 0.86, 0.62, 0.4];
  const ramps = [];
  const coatOf = a => Math.min(4, (a.F * 5) | 0) * 4 + Math.min(3, (a.H * 4) | 0);
  V.coatRGB = function (F, H) { const b = HUES[Math.min(3, (H * 4) | 0)], l = LIGHT[Math.min(4, (F * 5) | 0)]; return [Math.min(255, b[0] * l) | 0, Math.min(255, b[1] * l) | 0, Math.min(255, b[2] * l) | 0]; };
  function coatStrip(kind, pose, ci, dog, flash) {
    if (!ramps[ci]) { const b = HUES[ci & 3], l = LIGHT[ci >> 2]; ramps[ci] = [0.42, 0.74, 1, 1.24].map(k => b.map(c => Math.min(255, c * l * k))); }
    let s = G.variant(kind + '_' + pose, 'c' + ci, G.fx.ramp(ramps[ci]));
    if (!s) return null;
    if (dog) s = G.outlined(s, 'dog', 255, 217, 90);
    return flash ? G.white(s) : s;
  }
  const deadStrip = key => G.variant(key, 'dead', G.fx.grey());

  /* ---------- small things in the air ---------- */
  const PAL = { blood: ['#a8352c', '#7a2620'], ember: ['#ffd95a', '#f08a2c'], dust: ['#d8c48a', '#bfa878'], smoke: ['#a09a93', '#b9b3aa', '#cdc7be'], spark: ['#e9ffb0', '#b6f07a', '#fff6c0'], heart: ['#e0507a', '#f08aa6'], snow: ['#ffffff', '#e8f0fa'] };
  function puff(kind, x, y, n, o) {
    o = o || {};
    const p = PAL[kind];
    for (let i = 0; i < n && parts.length < 700; i++) {
      const a = Math.random() * TAU, v = (o.v || 30) * (0.3 + Math.random());
      parts.push({ x, y, z: o.z || 4, vx: Math.cos(a) * v + (o.vx || 0), vy: Math.sin(a) * v + (o.vy || 0), vz: (o.up || 30) * (0.5 + Math.random()), g: o.g === undefined ? 120 : o.g, life: (o.life || 0.6) * (0.6 + Math.random() * 0.8), col: p[(Math.random() * p.length) | 0], s: o.s || 1 });
    }
  }
  const float = (x, y, text, col) => { if (texts.length < 40) texts.push({ x, y, t: 0, text, col: col || '#fff3c4' }); };
  V.float = float;

  /* what the valley reports: turned into dust, blood, hearts and small words */
  V.onEvent = function (e) {
    switch (e.k) {
      case 'hit': puff('blood', e.x, e.y, 5, { v: 40, up: 40, z: 10 }); break;
      case 'kill': puff('blood', e.x, e.y, 9, { v: 55, up: 55, z: 8 }); puff('dust', e.x, e.y, 5, { v: 30, up: 15 }); break;
      case 'bite': puff('blood', e.x, e.y, 12, { v: 70, up: 70, z: 16 }); cam.shake = 5; hurtGlow = 1; float(e.x, e.y - 60, '-' + e.v, '#ff9a8a'); break;
      case 'take': puff('spark', e.x, e.y, 6, { v: 26, up: 50, g: 60 }); float(e.x, e.y - 30, '+' + e.v + ' meat'); break;
      case 'give': puff('dust', e.x, e.y, 3, { v: 16, up: 12 }); break;
      case 'bond': puff('heart', e.x, e.y, 8, { v: 18, up: 46, g: 20, life: 1.1, z: 18 }); break;
      case 'born': puff('heart', e.x, e.y, 6, { v: 16, up: 40, g: 20, life: 1 }); float(e.x, e.y - 30, '+' + e.v + (e.v === 1 ? ' pup' : ' pups'), '#ffd0dc'); break;
      case 'heal': puff('spark', e.x, e.y, 5, { v: 14, up: 44, g: 30, z: 20 }); float(e.x, e.y - 70, '+2', '#b6f07a'); break;
      case 'crouch': puff('dust', e.x, e.y, 2, { v: 14, up: 10 }); break;
      case 'lunge': puff('dust', e.x, e.y, 6, { v: 34, up: 18 }); break;
      case 'dodge': puff('dust', e.x, e.y, 7, { v: 44, up: 20 }); break;
      case 'caught': puff('dust', e.x, e.y, 6, { v: 40, up: 30 }); puff('blood', e.x, e.y, 3, { v: 30, up: 30, z: 10 }); break;
      case 'miss': puff('dust', e.x, e.y, 3, { v: 18, up: 12 }); break;
      case 'starve': puff('dust', e.x, e.y, 5, { v: 16, up: 10 }); break;
      case 'eat': puff('blood', e.x, e.y, 2, { v: 14, up: 16, z: 6 }); break;
      case 'litter': puff('dust', e.x, e.y, 8, { v: 30, up: 20 }); break;
      case 'throwback': puff('smoke', e.x, e.y, 8, { v: 18, up: 30, g: -10, life: 1.2 }); break;
      case 'dogdead': puff('blood', e.x, e.y, 10, { v: 50, up: 50, z: 8 }); break;
      case 'knack': knackShow = { k: e.v, t: 0 }; puff('spark', e.x, e.y, 16, { v: 40, up: 80, g: 60, z: 30, life: 1 }); break;
      case 'sit': puff('ember', e.x, e.y, 5, { v: 14, up: 40, g: 10, z: 6 }); break;
      case 'season': groundFrom = groundTo; groundTo = e.v; groundMix = 0; break;
      case 'dead': cam.shake = 8; break;
      case 'burn': puff('smoke', e.x, e.y, 9, { v: 12, up: 40, g: -14, life: 1.3, z: 6 }); puff('ember', e.x, e.y, 5, { v: 20, up: 50, g: 20, z: 6 }); break;
      case 'bait': puff('dust', e.x, e.y, 3, { v: 16, up: 10 }); break;
      case 'nomeat': float(e.x, e.y - 64, 'no meat', '#ffb0a0'); break;
      case 'ate': float(e.x, e.y - 64, 'ate', '#e8dcc0'); break;
      case 'starving': float(e.x, e.y - 64, 'hungry -1', '#ff9a8a'); hurtGlow = 0.7; break;
      case 'grown': puff('heart', e.x, e.y, 5, { v: 16, up: 40, g: 20, life: 1, z: 14 }); break;
    }
  };

  V.setWorld = function (w) {
    W = w; parts.length = 0; texts.length = 0; knackShow = null; hurtGlow = 0;
    groundFrom = groundTo = W.season; groundMix = 1;
    cam.x = W.player.x; cam.y = W.player.y;
    build();
    const P = W.player, h = G.hash(W.seed, 77) * 1000 | 0;
    V.looks = { skin: h % 5, hair: (h >> 3) % 6, top: P.body === 'man' ? 5 : 8, legs: (h >> 5) % 6 };
  };

  /* ---------- one drawable: kind code, the thing, and the ground y it stands on ---------- */
  const list = [];
  let nList = 0;
  function push(y, k, o) { let e = list[nList]; if (!e) { e = list[nList] = { y: 0, k: 0, o: null }; } e.y = y; e.k = k; e.o = o; nList++; }
  const byY = (a, b) => a.y - b.y;

  function bubbleAt(key, x, top) { const b = G.strips['bubble_' + key]; if (b) ctx.drawImage(b.c, Math.round(x - 8), Math.round(top - 20)); }

  function drawWolf(a) {
    const x = a.x, y = a.y * 0.5, kind = a.pup ? 'pup' : 'wolf', st = a.st, moving = hyp(a.vx, a.vy) > 8;
    let pose = 'walk', fr = 0, sc = a.pup ? 0.85 : a.scale;
    if (st === 'eat' || st === 'bond') { pose = 'graze'; fr = ((clock * 7 + a.id) | 0) % 6; }
    else if (st === 'crouch') { pose = 'graze'; fr = 3; }
    else if (st === 'whelp' || st === 'wait') { pose = 'lie'; fr = 5; }
    else if (st === 'lunge') { fr = 2; }
    else if (moving) fr = ((a.odo / (4 * Math.max(0.6, sc))) | 0) % 8;
    else if (st === 'rest' && !a.pup && ((a.id + (clock / 9 | 0)) & 3) === 0) { pose = 'lie'; fr = 5; }
    const s = coatStrip(kind, pose, coatOf(a), a.dog, a.flash > 0);
    if (!s) return;
    if (a.dog) { const rw = Math.max(7, (s.right - s.left) * sc * 0.62); ctx.fillStyle = a.pup ? 'rgba(255,214,120,.26)' : 'rgba(255,200,84,.4)'; ctx.beginPath(); ctx.ellipse(x, y, rw, rw * 0.5, 0, 0, TAU); ctx.fill(); }
    G.shadow(ctx, x, y, (s.right - s.left) * sc, st === 'lunge');
    G.draw(ctx, s, fr, x, st === 'lunge' ? y - 5 : y, a.face < 0, sc);
    if (a.bub) bubbleAt(a.bub, x, y - (s.base - s.top) * sc);
    else if (a.dog && !a.pup && a.fedT > 0) bubbleAt('fed', x, y - (s.base - s.top) * sc);
  }
  function drawPrey(q) {
    const x = q.x, y = q.y * 0.5, key = q.sp === 'rabbit' ? 'rabbit' : q.kind, moving = hyp(q.vx, q.vy) > 6;
    const s0 = G.strips[key + (moving ? '_walk' : '_graze')];
    if (!s0) return;
    const s = q.flash > 0 ? G.white(s0) : s0, per = q.sp === 'rabbit' ? 5 : 4.4;
    G.shadow(ctx, x, y, s.right - s.left);
    G.draw(ctx, s, moving ? ((q.odo / per) | 0) % 8 : ((clock * 3 + q.id) | 0) % 6, x, y, q.face < 0);
  }
  const GEAR_OFF = { coat: [2, 13], bow: [12, 12], spear: [12, 7] };
  function gear(key, off, x, top, flip) {
    const g = G.strips[key]; if (!g) return;
    const s = flip ? G.flipped(g) : g, left = flip ? x + 14 - off[0] - g.w : x - 14 + off[0];
    ctx.drawImage(s.c, Math.round(left), Math.round(top + off[1]));
  }
  function drawPlayer(P) {
    const x = P.x, y = P.y * 0.5, moving = hyp(P.vx, P.vy) > 6, flip = P.face < 0;
    let pose = 'walk', fr = 0;
    if (P.dead) { pose = 'sit'; fr = 5; }
    else if (P.sitting) { pose = 'sit'; fr = Math.min(5, (P.sitT * 14) | 0); }
    else if (P.throwT > 0) { pose = 'up'; fr = Math.min(5, ((0.22 - P.throwT) / 0.22 * 6) | 0); }
    else if (moving) fr = ((P.odo / 3.2) | 0) % 8;
    let s = G.person(P.body, pose, V.looks);
    if (!s) return;
    if (P.hurtT > 0.3) s = G.white(s);
    G.shadow(ctx, x, y, 18);
    G.draw(ctx, s, fr, x, y, flip);
    const top = Math.round(y - s.base);
    if (pose !== 'sit') {
      if (P.knacks.coat) gear('gear_coat', GEAR_OFF.coat, Math.round(x), top, flip);
      if (P.knacks.bow) gear('gear_bow', GEAR_OFF.bow, Math.round(x), top, flip);
      else if (P.throwT <= 0) gear('gear_spear', GEAR_OFF.spear, Math.round(x), top, flip);
    }
    if (P.sitting && !P.dead) {
      const fx = x + (flip ? -15 : 15), fy = y + 3, f = G.strips[(clock * 5.9 | 0) & 1 ? 'fire_1' : 'fire_0'];
      G.draw(ctx, G.strips.hearth_ring, 0, fx, fy + 4);
      if (P.sitT >= D.player.fireAfter) G.draw(ctx, f, 0, fx, fy);
    }
    if (knackShow) { const K = D.knacks[knackShow.k], ic = K && G.strips[K.icon]; if (ic) G.draw(ctx, ic, 0, x, y - 52 - Math.min(10, knackShow.t * 20)); }
  }
  function drawMeat(c) {
    const x = c.x, y = c.y * 0.5, m = G.strips.item_meat;
    if (c.sp !== 'gift' && c.sp !== 'bait') {
      const key = c.sp === 'wolf' ? (c.pup ? 'pup_lie' : 'wolf_lie') : c.sp === 'rabbit' ? 'rabbit_lie' : c.kind + '_lie', s = deadStrip(key);
      if (s) G.draw(ctx, s, 5, x, y + 2, c.face < 0, c.sp === 'wolf' && !c.pup ? c.scale : 1);
    }
    for (let i = 0; i < c.n; i++) ctx.drawImage(m.c, Math.round(x - 5 + (i - (c.n - 1) / 2) * 9), Math.round(y - 10 - (i & 1) * 2 + Math.sin(clock * 3 + i + c.x) * 1.2));
  }

  /* ---------- a frame ---------- */
  V.frame = function (dt) {
    if (!W || !ctx) return;
    clock += dt;
    const P = W.player, S = V.S, w = cv.width, h = cv.height, vw = V.vw, vh = V.vh, season = W.season;
    /* the eye follows the man, a little ahead of him */
    const k = 1 - Math.exp(-dt * 6);
    cam.x += (P.x + P.vx * 0.25 - cam.x) * k; cam.y += (P.y + P.vy * 0.25 - cam.y) * k;
    if (cam.shake > 0.1) { cam.sx = (Math.random() - 0.5) * cam.shake; cam.sy = (Math.random() - 0.5) * cam.shake; cam.shake *= Math.exp(-dt * 9); } else { cam.sx = cam.sy = 0; }
    const cx = cam.x + cam.sx, cy = cam.y * 0.5 + cam.sy;
    ctx.setTransform(S, 0, 0, S, Math.round(w / 2 - cx * S), Math.round(h / 2 - cy * S));
    ctx.imageSmoothingEnabled = false;
    const x0 = cx - vw / 2, y0 = cy - vh / 2;

    /* ground: the season's own, the last one fading out under it */
    if (groundMix < 1) groundMix = Math.min(1, groundMix + dt / 7);
    const GK = i => D.SEASONS[i].ground;
    Gr.fill(ctx, GK(groundMix < 1 ? groundFrom : groundTo), x0 - 2, y0 - 2, vw + 4, vh + 4);
    if (groundMix < 1) Gr.fill(ctx, GK(groundTo), x0 - 2, y0 - 2, vw + 4, vh + 4, groundMix);
    const ds = groundMix < 0.5 ? groundFrom : groundTo;

    /* flat things on the ground: ash, the lines of wolves about to spring */
    for (const f of W.fires) { const s = G.strips[f.t < 25 ? 'ash_0' : f.t < 70 ? 'ash_1' : 'ash_2']; if (s) G.draw(ctx, s, 0, f.x, f.y * 0.5 + 4); }
    for (const a of W.wolves) {
      if (a.dead || (a.st !== 'crouch' && a.st !== 'lunge')) continue;
      const t = a.st === 'crouch' ? 1 - a.tt / WO.crouch : 1, nx = -a.ly * 5, ny = a.lx * 5, ex = a.x + a.lx * a.ll, ey = a.y + a.ly * a.ll;
      ctx.fillStyle = 'rgba(190,52,40,' + (0.14 + 0.3 * t).toFixed(2) + ')';
      ctx.beginPath(); ctx.moveTo(a.x + nx, (a.y + ny) * 0.5); ctx.lineTo(ex + nx * 0.3, (ey + ny * 0.3) * 0.5); ctx.lineTo(ex - nx * 0.3, (ey - ny * 0.3) * 0.5); ctx.lineTo(a.x - nx, (a.y - ny) * 0.5); ctx.fill();
    }
    if (!P.dead) {
      if (P.sitting) {
        const fx = P.x + P.face * 15, fy = (P.y + 6) * 0.5, lit = P.sitT >= D.player.fireAfter;
        ctx.fillStyle = 'rgba(255,170,70,' + (lit ? 0.1 : 0.04) + ')'; ctx.beginPath(); ctx.ellipse(fx, fy, D.player.burnR, D.player.burnR * 0.5, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,190,90,.5)'; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.lineDashOffset = -clock * 6;
        ctx.beginPath(); ctx.ellipse(fx, fy, D.player.burnR, D.player.burnR * 0.5, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      } else {
        const r = W.reach, ready = P.spearT <= 0.15;
        ctx.fillStyle = 'rgba(255,243,196,.05)'; ctx.beginPath(); ctx.ellipse(P.x, P.y * 0.5, r, r * 0.5, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(42,28,22,.35)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(P.x, P.y * 0.5, r, r * 0.5, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,243,196,' + (ready ? 0.95 : 0.55) + ')'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]); ctx.lineDashOffset = -clock * 5;
        ctx.beginPath(); ctx.ellipse(P.x, P.y * 0.5, r, r * 0.5, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    for (const g of W.gifts) {
      if (g.gone) continue;
      const r = 9 + Math.sin(clock * 6) * 2;
      ctx.strokeStyle = 'rgba(255,217,90,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(g.x, g.y * 0.5, r, r * 0.5, 0, 0, TAU); ctx.stroke();
    }

    /* everything that stands, sorted by where its feet are */
    nList = 0;
    const gx0 = x0 - 90, gx1 = x0 + vw + 90, gy0 = (y0 - 20) * 2, gy1 = (y0 + vh + 150) * 2;
    for (let cyi = Math.floor(gy0 / CELL); cyi <= Math.floor(gy1 / CELL); cyi++) for (let cxi = Math.floor(gx0 / CELL); cxi <= Math.floor(gx1 / CELL); cxi++) {
      const c = cells.get(cxi + 64 + (cyi + 64) * 256); if (!c) continue;
      for (const o of c) if (o.x > gx0 && o.x < gx1 && o.y > gy0 && o.y < gy1) push(o.y, 0, o);
    }
    const vis = o => o.x > gx0 && o.x < gx1 && o.y > gy0 && o.y < gy1;
    for (const d of W.dens) if (vis(d)) push(d.y - 6, 8, d);
    for (const b of W.burrows) if (vis(b)) push(b.y - 8, 9, b);
    for (const b of W.bones) if (vis(b)) push(b.y - 4, 6, b);
    for (const c of W.meat) if (!c.gone && vis(c)) push(c.y - 2, 4, c);
    for (const g of W.gifts) if (!g.gone && vis(g)) push(g.y, 5, g);
    for (const a of W.wolves) if (!a.dead && vis(a)) push(a.y, 1, a);
    for (const q of W.prey) if (!q.dead && vis(q)) push(q.y, 2, q);
    push(P.y, 3, P);
    const sl = list.slice(0, nList).sort(byY);
    for (let i = 0; i < sl.length; i++) {
      const e = sl[i], o = e.o;
      switch (e.k) {
        case 0: {
          if (o.got !== ds + 1 || !o.cur) { o.cur = decorStrip(o, ds); o.got = ds + 1; }
          if (o.cur) G.draw(ctx, o.cur, 0, o.x, o.y * 0.5, (o.v & 4) !== 0 && o.kind !== 'tree', o.kind === 'crag' ? 1.5 : 1);
          break;
        }
        case 1: drawWolf(o); break;
        case 2: drawPrey(o); break;
        case 3: drawPlayer(o); break;
        case 4: drawMeat(o); break;
        case 5: ctx.drawImage(G.strips.item_meat.c, Math.round(o.x - 5), Math.round(o.y * 0.5 - 6)); break;
        case 6: { ctx.globalAlpha = clamp(1.5 - o.t / D.meat.bones * 1.5, 0, 1); G.draw(ctx, G.strips.bones, 0, o.x, o.y * 0.5 + 3); ctx.globalAlpha = 1; break; }
        case 8: G.draw(ctx, G.strips.prop_den, 0, o.x, o.y * 0.5 + 6); break;
        case 9: G.draw(ctx, G.strips[ds === 3 ? 'prop_peek' : 'prop_burrow'], 0, o.x, o.y * 0.5 + 4); break;
      }
    }

    /* spears in the air */
    for (const s of W.spears) {
      const m = hyp(s.vx, s.vy) || 1, len = s.bow ? 8 : 13, ux = s.vx / m, uy = s.vy / m * 0.5, x = s.x, y = s.y * 0.5 - 14;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#2a1c16'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - ux * len, y - uy * len); ctx.lineTo(x, y); ctx.stroke();
      ctx.strokeStyle = s.bow ? '#e8dcc0' : '#c9a36a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - ux * len, y - uy * len); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = '#d9dde0'; ctx.fillRect(Math.round(x - 1), Math.round(y - 1), 2, 2);
    }

    /* dust, blood, embers, hearts */
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.g * dt;
      if (p.z < 0) { p.z = 0; p.vz = 0; p.vx *= 0.5; p.vy *= 0.5; }
      ctx.fillStyle = p.col;
      ctx.fillRect(Math.round(p.x), Math.round(p.y * 0.5 - p.z), p.s, p.s);
    }
    /* firelight */
    if (P.sitting && !P.dead && P.sitT >= D.player.fireAfter) {
      const b = G.blob(64, '255,190,90'), fx = P.x + (P.face < 0 ? -15 : 15), fl = 0.2 + Math.sin(clock * 11) * 0.03;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fl;
      ctx.drawImage(b, fx - 64, P.y * 0.5 - 38 - 8, 128, 77);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      if (Math.random() < dt * 9) puff('ember', fx, P.y + 6, 1, { v: 6, up: 46, g: -6, life: 0.9, z: 8 });
    }
    /* small words */
    ctx.font = 'bold 8px ui-monospace,Menlo,Consolas,monospace'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      t.t += dt;
      if (t.t > 1.4) { texts.splice(i, 1); continue; }
      const y = t.y * 0.5 - t.t * 18;
      ctx.globalAlpha = clamp(2.8 - t.t * 2, 0, 1);
      ctx.strokeStyle = '#2a1c16'; ctx.lineWidth = 2.5; ctx.strokeText(t.text, t.x, y);
      ctx.fillStyle = t.col; ctx.fillText(t.text, t.x, y);
    }
    ctx.globalAlpha = 1;
    if (knackShow) { knackShow.t += dt; if (knackShow.t > 3.5) knackShow = null; }

    /* over everything: winter light, snow, the red at the edges when bitten */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const wt = ds === 3 ? groundMix : ds === 2 && groundTo === 3 ? 0 : 0;
    const snowing = W.season === 3;
    if (snowing) {
      ctx.fillStyle = 'rgba(40,60,110,' + (0.13 * (groundTo === 3 ? groundMix : 1)).toFixed(3) + ')'; ctx.fillRect(0, 0, w, h);
      while (flakes.length < 70) flakes.push({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random(), p: Math.random() * TAU });
      ctx.fillStyle = 'rgba(250,252,255,.85)';
      for (const f of flakes) {
        f.y += dt * 0.09 * f.s; f.p += dt * 1.6; if (f.y > 1) { f.y = 0; f.x = Math.random(); }
        const fx = ((f.x + Math.sin(f.p) * 0.012 - cam.x / vw * 0.6) % 1 + 1) % 1, fy = ((f.y - cam.y * 0.5 / vh * 0.6) % 1 + 1) % 1, sz = Math.max(1, Math.round(S * (f.s > 1.1 ? 2 : 1)));
        ctx.fillRect((fx * w) | 0, (fy * h) | 0, sz, sz);
      }
    }
    if (hurtGlow > 0.01 || P.hp <= 3) {
      const a = Math.max(hurtGlow * 0.5, P.dead ? 0.5 : P.hp <= 3 ? 0.16 + Math.sin(clock * 5) * 0.06 : 0);
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
      g.addColorStop(0, 'rgba(150,30,24,0)'); g.addColorStop(1, 'rgba(150,30,24,' + a.toFixed(3) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      hurtGlow *= Math.exp(-dt * 2.4);
    }
    drawArrows(w, h);
  };

  /* arrows at the edge of the screen: where each den lies, in its family's colour, with its head count */
  function drawArrows(w, h) {
    const S = V.S, P = W.player, pad = 16 * S;
    ctx.font = 'bold ' + Math.round(7 * S) + 'px ui-monospace,Menlo,Consolas,monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const d of W.dens) {
      const sx = (d.x - cam.x) * S + w / 2, sy = (d.y - cam.y) * 0.5 * S + h / 2;
      if (sx > 0 && sx < w && sy > 0 && sy < h) {
        if (d.n) { ctx.lineWidth = 3; ctx.strokeStyle = '#2a1c16'; ctx.strokeText(d.name + ' · ' + d.n, sx, sy - 34 * S); ctx.fillStyle = '#fff3c4'; ctx.fillText(d.name + ' · ' + d.n, sx, sy - 34 * S); }
        continue;
      }
      const dx = sx - w / 2, dy = sy - h / 2, m = Math.max(Math.abs(dx) / (w / 2 - pad), Math.abs(dy) / (h / 2 - pad * 3.4)), ax = w / 2 + dx / m, ay = h / 2 + dy / m, an = Math.atan2(dy, dx);
      const rgb = V.coatRGB(d.n ? d.F : 0.6, d.H);
      ctx.globalAlpha = d.n ? 0.95 : 0.35;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(an);
      ctx.fillStyle = d.na >= 2 && d.hunger >= WO.hungryDen ? '#b8342a' : '#2a1c16'; ctx.beginPath(); ctx.moveTo(8 * S, 0); ctx.lineTo(-5 * S, -6 * S); ctx.lineTo(-5 * S, 6 * S); ctx.fill();
      ctx.fillStyle = 'rgb(' + rgb + ')'; ctx.beginPath(); ctx.moveTo(5.5 * S, 0); ctx.lineTo(-3.5 * S, -4 * S); ctx.lineTo(-3.5 * S, 4 * S); ctx.fill();
      ctx.restore();
      const tx = ax - Math.cos(an) * 13 * S, ty = ay - Math.sin(an) * 13 * S;
      ctx.lineWidth = 3; ctx.strokeStyle = '#2a1c16'; ctx.strokeText(String(d.n), tx, ty); ctx.fillStyle = '#fff3c4'; ctx.fillText(String(d.n), tx, ty);
      ctx.globalAlpha = 1;
    }
    ctx.textBaseline = 'alphabetic';
  }
})(window.EV = window.EV || {});
