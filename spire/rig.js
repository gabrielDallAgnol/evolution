/* Rig trial: a puppet of separate painted parts, posed in code, drawn small, lit by the nearest torch, and scaled up without smoothing. */
(function () {
  'use strict';
  const cv = document.getElementById('cv'), ctx = cv.getContext('2d'), P = window.SPIRE_PARTS, img = {};
  const TAU = Math.PI * 2, rad = d => d * Math.PI / 180;
  /* each bone: its picture, its parent, where on the parent it hangs (fractions of the parent's picture) and its own pivot */
  const BONES = {
    hips:    { par: null,      at: [0, 0],       piv: [0.5, 0.45] },
    torso:   { par: 'hips',    at: [0.5, 0.16],  piv: [0.5, 0.9] },
    head:    { par: 'torso',   at: [0.5, 0.1],   piv: [0.52, 0.9] },
    uarm_n:  { par: 'torso',   at: [0.1, 0.24],  piv: [0.72, 0.16] },
    farm_n:  { par: 'uarm_n',  at: [0.3, 0.86],  piv: [0.5, 0.12] },
    hand_n:  { par: 'farm_n',  at: [0.5, 0.9],   piv: [0.45, 0.1] },
    uarm_f:  { par: 'torso',   at: [0.9, 0.24],  piv: [0.28, 0.16] },
    farm_f:  { par: 'uarm_f',  at: [0.7, 0.86],  piv: [0.5, 0.12] },
    hand_f:  { par: 'farm_f',  at: [0.5, 0.9],   piv: [0.55, 0.1] },
    thigh_n: { par: 'hips',    at: [0.27, 0.84], piv: [0.5, 0.14] },
    shin_n:  { par: 'thigh_n', at: [0.5, 0.86],  piv: [0.5, 0.14] },
    foot_n:  { par: 'shin_n',  at: [0.5, 0.88],  piv: [0.3, 0.14] },
    thigh_f: { par: 'hips',    at: [0.73, 0.84], piv: [0.5, 0.14] },
    shin_f:  { par: 'thigh_f', at: [0.5, 0.86],  piv: [0.5, 0.14] },
    foot_f:  { par: 'shin_f',  at: [0.5, 0.88],  piv: [0.3, 0.14] },
  };
  const ORDER = ['thigh_f', 'shin_f', 'foot_f', 'thigh_n', 'shin_n', 'foot_n', 'hips', 'torso', 'uarm_f', 'farm_f', 'uarm_n', 'farm_n', 'head'];
  const H = { x: 0, y: 0, vx: 0, vy: 0, back: false, flip: false, walk: 0, strike: 0, stance: 'sword', px: true, bones: false, t: 0 };
  const LIGHTS = [{ x: -150, y: -90, c: [255, 150, 60] }, { x: 190, y: 60, c: [70, 220, 200] }, { x: -40, y: 260, c: [255, 150, 60] }, { x: 330, y: -210, c: [255, 150, 60] }];

  /* pose: angle in degrees for each bone, plus lifts */
  function pose() {
    const a = {}, w = H.walk, s = Math.sin(w), c = Math.cos(w), mv = Math.min(1, Math.hypot(H.vx, H.vy) / 60), br = Math.sin(H.t * 2.2);
    for (const k in BONES) a[k] = 0;
    a.hipsY = -Math.abs(c) * 5 * mv + br * 1.2 * (1 - mv);
    a.torso = s * 3 * mv; a.head = -s * 2 * mv + br * 1.5 * (1 - mv);
    a.thigh_n = s * 16 * mv; a.thigh_f = -s * 16 * mv;
    a.liftN = Math.max(0, c) * mv; a.liftF = Math.max(0, -c) * mv;
    a.shin_n = -Math.max(0, c) * 22 * mv; a.shin_f = -Math.max(0, -c) * 22 * mv;
    a.uarm_n = -s * 20 * mv + 6; a.uarm_f = s * 20 * mv - 6; a.farm_n = -8 - Math.abs(s) * 10 * mv; a.farm_f = 8 + Math.abs(s) * 10 * mv;
    /* the weapon arm is the near one; the shield hangs on the far forearm */
    if (H.stance === 'shield') { a.uarm_f = 12; a.farm_f = 96; }
    if (H.stance === 'staff') { a.uarm_n = 14; a.farm_n = -30; }
    if (H.strike > 0) {
      const u = 1 - H.strike / 0.32, e = u < 0.3 ? u / 0.3 : 1, sw = u < 0.3 ? 0 : Math.min(1, (u - 0.3) / 0.25);
      if (H.stance === 'shield') { a.uarm_f = 12 - 50 * Math.sin(u * Math.PI); a.farm_f = 96 - 60 * Math.sin(u * Math.PI); a.torso += 8 * Math.sin(u * Math.PI); }
      else if (H.stance === 'staff') { a.uarm_n = 14 + 120 * e - 60 * sw; a.farm_n = -30 - 30 * e; a.head -= 6 * e; }
      else { a.uarm_n = 150 * e - 215 * sw; a.farm_n = 40 * e - 60 * sw; a.torso += 14 * e - 26 * sw; }
    }
    return a;
  }
  /* how far the hip pivot stands above the soles, measured from the parts themselves */
  const LEG = {};
  function measure() { for (const set of ['front_', 'back_']) { let y = 0; for (const k of ['thigh_n', 'shin_n', 'foot_n']) { const b = BONES[k], pp = P[set + b.par], im = P[set + k]; y += b.at[1] * pp.h - (k === 'thigh_n' ? BONES.hips.piv[1] * pp.h : BONES[b.par].piv[1] * pp.h); if (k === 'foot_n') y += (1 - b.piv[1]) * im.h - 4; } LEG[set] = y; } }
  /* draw the puppet with feet at 0,0 into any 2D context */
  function puppet(g, a) {
    const set = H.back ? 'back_' : 'front_', M = {};
    const mat = (k) => {
      if (M[k]) return M[k];
      const b = BONES[k], im = P[set + k]; let m;
      if (!b.par) m = new DOMMatrix().translate(0, -LEG[set] + a.hipsY);
      else { const pp = P[set + b.par]; m = mat(b.par).translate(b.at[0] * pp.w, b.at[1] * pp.h); }
      if (k === 'thigh_n') m = m.translate(0, -a.liftN * 7); if (k === 'thigh_f') m = m.translate(0, -a.liftF * 7);
      m = m.rotate(a[k] || 0).translate(-b.piv[0] * im.w, -b.piv[1] * im.h);
      return (M[k] = m);
    };
    const put = (k, key) => { const m = mat(k); g.save(); g.transform(m.a, m.b, m.c, m.d, m.e, m.f); g.drawImage(img[key || set + k], 0, 0); g.restore(); };
    const held = (bone, key, piv, ang, sc) => {
      const b = BONES[bone], im = P[set + bone], gi = P[key], m = mat(bone).translate(0.5 * im.w, 0.55 * im.h).rotate(ang).scale(sc || 1).translate(-piv[0] * gi.w, -piv[1] * gi.h);
      g.save(); g.transform(m.a, m.b, m.c, m.d, m.e, m.f); g.drawImage(img[key], 0, 0); g.restore();
    };
    const shieldBehind = H.stance === 'shield' && H.back;
    for (const k of ORDER) {
      if (k === 'uarm_n' && H.stance === 'shield' && !H.back) held('farm_f', 'gear_shield', [0.5, 0.5], -a.farm_f - a.uarm_f, 0.9);
      if (k === 'thigh_f' && shieldBehind) { /* seen from behind the shield is in front of the body, so drawn first */ }
      put(k);
    }
    if (shieldBehind) held('farm_f', 'gear_shield_in', [0.5, 0.5], -a.farm_f - a.uarm_f, 0.9);
    /* hands last, with what they hold */
    const w = H.stance === 'staff' ? 'gear_staff' : H.stance === 'sword' ? 'gear_sword' : 'gear_knife';
    held('hand_n', w, H.stance === 'staff' ? [0.42, 0.62] : [0.5, 0.86], H.stance === 'staff' ? 8 : -12, H.stance === 'staff' ? 1.6 : 1.15);
    put('hand_n', H.back ? 'gear_fist_f' : 'gear_fist_n'); put('hand_f');
    if (H.bones) { g.fillStyle = '#ff3b6b'; for (const k in BONES) { const b = BONES[k], im = P[set + k], p = mat(k).transformPoint(new DOMPoint(b.piv[0] * im.w, b.piv[1] * im.h)); g.fillRect(p.x - 3, p.y - 3, 6, 6); } }
  }

  /* small buffer: the puppet at a fifth of its size, hard-edged, then lit */
  const SM = 0.2, BW = 112, BH = 128, buf = document.createElement('canvas'); buf.width = BW; buf.height = BH;
  const bg = buf.getContext('2d', { willReadFrequently: true });
  function small(a, light) {
    bg.setTransform(1, 0, 0, 1, 0, 0); bg.clearRect(0, 0, BW, BH);
    bg.imageSmoothingEnabled = true; bg.imageSmoothingQuality = 'high';
    bg.setTransform(H.flip ? -SM : SM, 0, 0, SM, BW / 2, BH - 8);
    puppet(bg, a);
    const id = bg.getImageData(0, 0, BW, BH), d = id.data, al = new Uint8Array(BW * BH);
    for (let i = 0; i < BW * BH; i++) al[i] = d[i * 4 + 3] > 110 ? 1 : 0;
    const lx = Math.sign(light.dx) || 1, ly = light.dy < -20 ? -1 : 0, k = light.k, c = light.c;
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
      const i = y * BW + x, o = i * 4;
      if (!al[i]) { d[o + 3] = 0; continue; }
      /* fewer colours: snap each channel to steps, the way a small palette would */
      let r = d[o], g = d[o + 1], b = d[o + 2];
      r = Math.round(r / 24) * 24; g = Math.round(g / 24) * 24; b = Math.round(b / 24) * 24;
      /* cellar dark, then the torch on the side that faces it, and a hard rim where the edge faces it */
      const edge = (x + lx < 0 || x + lx >= BW || !al[i + lx]) || (ly && (y + ly < 0 || !al[i + ly * BW])), near2 = !edge && (x + 2 * lx >= 0 && x + 2 * lx < BW && !al[i + 2 * lx]);
      const side = 0.5 + 0.5 * lx * ((x - BW / 2) / 14), lit = Math.max(0, Math.min(1, side)) * k;
      r = r * (0.66 + 0.5 * lit * c[0] / 255); g = g * (0.68 + 0.5 * lit * c[1] / 255); b = b * (0.76 + 0.5 * lit * c[2] / 255);
      if (edge) { r += c[0] * 0.55 * k; g += c[1] * 0.55 * k; b += c[2] * 0.55 * k; } else if (near2) { r += c[0] * 0.2 * k; g += c[1] * 0.2 * k; b += c[2] * 0.2 * k; }
      d[o] = Math.min(255, r); d[o + 1] = Math.min(255, g); d[o + 2] = Math.min(255, b); d[o + 3] = 255;
    }
    /* a dark outline, one pixel, so the figure holds together */
    for (let y = 1; y < BH - 1; y++) for (let x = 1; x < BW - 1; x++) { const i = y * BW + x; if (!al[i] && (al[i - 1] || al[i + 1] || al[i - BW] || al[i + BW])) { const o = i * 4; d[o] = 22; d[o + 1] = 14; d[o + 2] = 12; d[o + 3] = 255; } }
    bg.setTransform(1, 0, 0, 1, 0, 0); bg.putImageData(id, 0, 0);
  }

  /* the cellar floor: drawn once, small */
  const TILE = 256, floor = document.createElement('canvas'); floor.width = floor.height = TILE;
  (function () {
    const g = floor.getContext('2d'); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    g.fillStyle = '#1d1a19'; g.fillRect(0, 0, TILE, TILE);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { const v = 34 + rnd() * 16 | 0; g.fillStyle = `rgb(${v + 6},${v + 2},${v})`; g.fillRect(x * 64 + (y & 1) * 32 + 1, y * 32 + 1, 62, 30); if (rnd() < 0.3) { g.fillStyle = 'rgba(60,84,50,.35)'; g.fillRect(x * 64 + (y & 1) * 32 + rnd() * 40, y * 32 + rnd() * 20, 14, 6); } }
    for (let i = 0; i < 500; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.25)' : 'rgba(120,110,100,.12)'; g.fillRect(rnd() * TILE | 0, rnd() * TILE | 0, 2, 1); }
  })();

  let S = 3, cam = { x: 0, y: 0 }, slash = null;
  function resize() { const d = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d; S = Math.max(2, Math.round(Math.min(cv.width, cv.height) / 190)); }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (frame.l || now)) / 1000); frame.l = now; H.t += dt;
    const k = input(); H.vx = k.x * 95; H.vy = k.y * 95; H.x += H.vx * dt; H.y += H.vy * dt;
    const sp = Math.hypot(H.vx, H.vy);
    if (sp > 5) { H.walk += dt * 9; if (Math.abs(k.y) > 0.35) H.back = k.y < 0; if (Math.abs(k.x) > 0.25) H.flip = k.x < 0; } else H.walk = 0;
    if (H.strike > 0) H.strike -= dt;
    cam.x += (H.x - cam.x) * Math.min(1, dt * 6); cam.y += (H.y - cam.y) * Math.min(1, dt * 6);
    const w = cv.width, h = cv.height, vw = w / S, vh = h / S, ox = Math.round(vw / 2 - cam.x), oy = Math.round(vh / 2 - cam.y * 0.6);
    ctx.setTransform(S, 0, 0, S, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = ctx.createPattern(floor, 'repeat'); ctx.save(); ctx.translate(ox, oy); ctx.scale(1, 0.6); ctx.fillRect(-ox - 4, (-oy) / 0.6 - 4, vw + 8, vh / 0.6 + 8); ctx.restore();
    ctx.fillStyle = 'rgba(8,6,10,.4)'; ctx.fillRect(0, 0, vw, vh);
    /* torches: pools of colour on the floor */
    let best = null;
    ctx.globalCompositeOperation = 'lighter';
    for (const L of LIGHTS) {
      const fx = ox + L.x, fy = oy + L.y * 0.6, fl = 0.85 + Math.sin(H.t * 9 + L.x) * 0.08, R = 120;
      const g = ctx.createRadialGradient(fx, fy, 2, fx, fy, R); g.addColorStop(0, `rgba(${L.c},${0.55 * fl})`); g.addColorStop(1, `rgba(${L.c},0)`);
      ctx.fillStyle = g; ctx.save(); ctx.translate(fx, fy); ctx.scale(1, 0.6); ctx.translate(-fx, -fy); ctx.fillRect(fx - R, fy - R, R * 2, R * 2); ctx.restore();
      const d = Math.hypot(L.x - H.x, L.y - H.y); if (!best || d < best.d) best = { d, dx: L.x - H.x, dy: L.y - H.y, c: L.c };
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const L of LIGHTS) { const fx = ox + L.x, fy = oy + L.y * 0.6, f = (H.t * 10 | 0) & 1; ctx.fillStyle = '#3b2b1f'; ctx.fillRect(fx - 1, fy - 12, 3, 12); ctx.fillStyle = `rgb(${L.c})`; ctx.fillRect(fx - 2, fy - 17 - f, 5, 6); ctx.fillStyle = '#fff6d0'; ctx.fillRect(fx - 1, fy - 15, 3, 3); }
    const light = { dx: best.dx, dy: best.dy, c: best.c, k: Math.max(0.15, 1 - best.d / 260) };
    const a = pose(), hx = ox + H.x, hy = oy + H.y * 0.6;
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(hx, hy, 13, 5, 0, 0, TAU); ctx.fill();
    if (H.px) { small(a, light); ctx.drawImage(buf, Math.round(hx - BW / 2), Math.round(hy - BH + 8)); }
    else { ctx.save(); ctx.imageSmoothingEnabled = true; ctx.translate(hx, hy); ctx.scale(H.flip ? -SM : SM, SM); puppet(ctx, a); ctx.restore(); }
    /* the stroke of the blow, and the bell's ring */
    if (H.strike > 0) {
      const u = 1 - H.strike / 0.32, dir = H.flip ? -1 : 1;
      if (H.stance === 'sword' && u > 0.3) { ctx.strokeStyle = `rgba(255,240,200,${(1 - u) * 1.3})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(hx + dir * 10, hy - 34, 30, 22, 0, dir > 0 ? -1.9 : Math.PI - 1.1, dir > 0 ? -1.9 + (u - 0.3) * 4.6 : Math.PI - 1.1 + (u - 0.3) * 4.6); ctx.stroke(); }
      if (H.stance === 'staff') { ctx.strokeStyle = `rgba(90,235,215,${1 - u})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(hx, hy - 4, u * 70, u * 42, 0, 0, TAU); ctx.stroke(); }
      if (H.stance === 'shield') { ctx.strokeStyle = `rgba(255,220,150,${1 - u})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(hx + dir * (8 + u * 14), hy - 36, 6, 20, 0, 0, TAU); ctx.stroke(); }
    }
    /* edges fall away into the dark */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.75)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  }
  /* input */
  const keys = {}; let ptr = null;
  function input() {
    let x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), y = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    if (!x && !y && ptr && ptr.m) { x = (ptr.x - ptr.ox) / 40; y = (ptr.y - ptr.oy) / 40; }
    const m = Math.hypot(x, y); return m > 1 ? { x: x / m, y: y / m } : { x, y };
  }
  const strike = () => { if (H.strike <= 0) H.strike = 0.32; };
  addEventListener('keydown', e => { keys[e.code] = 1; if (e.code === 'Space') { strike(); e.preventDefault(); } if (e.code === 'Digit1') stance('sword'); if (e.code === 'Digit2') stance('shield'); if (e.code === 'Digit3') stance('staff'); });
  addEventListener('keyup', e => { keys[e.code] = 0; });
  cv.addEventListener('pointerdown', e => { if (ptr) { strike(); return; } ptr = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, m: false, t: performance.now() }; });
  cv.addEventListener('pointermove', e => { if (ptr && e.pointerId === ptr.id) { ptr.x = e.clientX; ptr.y = e.clientY; if (Math.hypot(ptr.x - ptr.ox, ptr.y - ptr.oy) > 8) ptr.m = true; } });
  const up = e => { if (ptr && e.pointerId === ptr.id) { if (!ptr.m && performance.now() - ptr.t < 350) strike(); ptr = null; } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  function stance(s) { H.stance = s; document.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === s)); }
  document.querySelectorAll('[data-s]').forEach(b => { b.onclick = () => stance(b.dataset.s); });
  document.getElementById('px').onclick = e => { H.px = !H.px; e.target.textContent = 'Pixels: ' + (H.px ? 'on' : 'off'); };
  document.getElementById('bones').onclick = e => { H.bones = !H.bones; e.target.textContent = 'Joints: ' + (H.bones ? 'on' : 'off'); };
  window.SPIRE = { H, strike, stance };
  /* load every part, then go */
  let left = 0;
  for (const k in P) { left++; const im = new Image(); im.onload = () => { img[k] = im; if (!--left) { measure(); stance('sword'); resize(); addEventListener('resize', resize); window.done = true; requestAnimationFrame(frame); } }; im.src = P[k].src; }
})();
