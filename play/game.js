/* Sprites: loading Eden's strips, and making new looks from them in code
   (scale, flip, recolour, silhouette, outline). No new art is drawn by hand; every
   variant here is computed from a strip that already exists. The recolour rules
   (people's clothes, the ramps for plants and rocks) follow Eden's own. */
(function (EV) {
  'use strict';
  const G = (EV.gfx = {});
  const strips = (G.strips = {});
  const cache = {};

  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, w | 0);
    c.height = Math.max(1, h | 0);
    return c;
  }
  G.mk = mk;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hex = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16));
  G.hex = hex;
  const hash = (a, b) => { let n = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  G.hash = hash;

  /* Eden draws these smaller than their files, so a deer is not taller than a person. */
  const SCALE = { deer: 0.74, doe: 0.74, fawn: 0.74, cow: 0.8, bull: 0.82, calf: 0.8, wolf: 0.82, pup: 0.8, rabbit: 0.78, kit: 0.76 };

  /* The opaque box of a strip, so feet can be put on the ground. */
  function measure(s) {
    const d = s.c.getContext('2d').getImageData(0, 0, s.c.width, s.c.height).data;
    const W = s.c.width, H = s.c.height;
    let bot = 0, top = H, left = s.w, right = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (d[(y * W + x) * 4 + 3] > 40) {
          if (y + 1 > bot) bot = y + 1;
          if (y < top) top = y;
          const fx = x % s.w;
          if (fx < left) left = fx;
          if (fx + 1 > right) right = fx + 1;
        }
      }
    }
    s.base = bot || H;
    s.top = Math.min(top, s.base - 1);
    s.left = Math.min(left, s.w - 1);
    s.right = Math.max(right, s.left + 1);
    return s;
  }
  function strip(c, w, h, n) { return measure({ c, w, h, n, f: null, base: h, top: 0, left: 0, right: w }); }
  G.strip = strip;

  /* Smooth shrink, then harden the edge again so it stays pixel art (Eden's own way). */
  function shrunk(s, f) {
    const w = Math.max(2, Math.round(s.w * f)), h = Math.max(2, Math.round(s.h * f));
    const c = mk(w * s.n, h), x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    for (let i = 0; i < s.n; i++) x.drawImage(s.c, i * s.w, 0, s.w, s.h, i * w, 0, w, h);
    const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 110 ? 255 : 0;
    x.putImageData(im, 0, 0);
    return strip(c, w, h, s.n);
  }

  G.load = function (base, onProgress) {
    /* a packed build carries the pictures in one script (tools/pack.js) */
    const pack = window.EV_PACK;
    return (pack ? Promise.resolve(pack.manifest) : fetch(base + 'manifest.json').then(r => r.json())).then(man => {
      const keys = Object.keys(man);
      let done = 0;
      return Promise.all(keys.map(k => new Promise(res => {
        const m = man[k], im = new Image();
        const fin = () => { done++; if (onProgress) onProgress(done / keys.length); res(); };
        im.onload = () => {
          const c = mk(im.width, im.height);
          c.getContext('2d').drawImage(im, 0, 0);
          let s = strip(c, m.w, m.h, m.frames);
          const kind = k.split('_')[0];
          if (SCALE[kind] && /_(walk|graze|lie)$/.test(k)) s = shrunk(s, SCALE[kind]);
          strips[k] = s;
          fin();
        };
        im.onerror = fin;
        im.src = pack ? pack.files[m.file] : base + m.file;
      })));
    });
  };

  /* A strip mirrored frame by frame, so frame i of the flipped strip is frame i of the original. */
  G.flipped = function (s) {
    if (s.f) return s.f;
    const c = mk(s.c.width, s.c.height), x = c.getContext('2d');
    for (let i = 0; i < s.n; i++) {
      x.save();
      x.translate(i * s.w + s.w, 0);
      x.scale(-1, 1);
      x.drawImage(s.c, i * s.w, 0, s.w, s.h, 0, 0, s.w, s.h);
      x.restore();
    }
    s.f = { c, w: s.w, h: s.h, n: s.n, f: s, base: s.base, top: s.top, left: s.w - s.right, right: s.w - s.left };
    return s.f;
  };

  /* A named variant of a strip made by a per-pixel function fn(r,g,b,a,out,x,y), x within the frame. Cached. */
  G.variant = function (key, name, fn) {
    const id = key + '|' + name;
    if (cache[id]) return cache[id];
    const s = typeof key === 'string' ? strips[key] : key;
    if (!s) return null;
    const c = mk(s.c.width, s.c.height), x = c.getContext('2d');
    const im = s.c.getContext('2d').getImageData(0, 0, c.width, c.height);
    const d = im.data, out = [0, 0, 0, 0], W = c.width;
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      if (d[i + 3] === 0) continue;
      fn(d[i], d[i + 1], d[i + 2], d[i + 3], out, (p % W) % s.w, (p / W) | 0);
      d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2]; d[i + 3] = out[3];
    }
    x.putImageData(im, 0, 0);
    const v = { c, w: s.w, h: s.h, n: s.n, f: null, base: s.base, top: s.top, left: s.left, right: s.right };
    if (typeof key === 'string') cache[id] = v;
    return v;
  };

  const lum = (r, g, b) => r * 0.299 + g * 0.587 + b * 0.114;
  const dark = (r, g, b) => r + g + b < 150;
  G.lum = lum;

  function hsv(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) {
      if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return [h, mx ? d / mx : 0, mx / 255];
  }

  /* Pixel functions. Outline pixels (very dark) are kept so the drawing still reads as Eden's. */
  G.fx = {
    solid: (R, Gc, B) => (r, g, b, a, o) => { o[0] = R; o[1] = Gc; o[2] = B; o[3] = a; },
    /* multiply each channel and add, as Eden does for coats: m = [mr, mg, mb, ar, ag, ab] */
    coat: (m) => (r, g, b, a, o) => {
      if (dark(r, g, b) || (r > 200 && g > 150 && b < 110)) { o[0] = r; o[1] = g; o[2] = b; o[3] = a; return; }
      o[0] = clamp(r * m[0] + (m[3] || 0), 0, 255); o[1] = clamp(g * m[1] + (m[4] || 0), 0, 255); o[2] = clamp(b * m[2] + (m[5] || 0), 0, 255); o[3] = a;
    },
    /* lightness onto a ramp of colours, dark to light: [[r,g,b],...]; the outline stays */
    ramp: (ramp) => (r, g, b, a, o) => {
      if (dark(r, g, b)) { o[0] = r; o[1] = g; o[2] = b; o[3] = a; return; }
      const t = clamp((lum(r, g, b) - 50) / 190, 0, 0.999) * (ramp.length - 1);
      const i = t | 0, f = t - i, p = ramp[i], q = ramp[i + 1];
      o[0] = p[0] + (q[0] - p[0]) * f; o[1] = p[1] + (q[1] - p[1]) * f; o[2] = p[2] + (q[2] - p[2]) * f; o[3] = a;
    },
    /* a corpse: greyed and dimmed (Eden's dead look) */
    grey: () => (r, g, b, a, o) => {
      const l = 0.3 * r + 0.55 * g + 0.15 * b;
      o[0] = (r * 0.4 + l * 0.6) * 0.78; o[1] = (g * 0.4 + l * 0.6) * 0.78; o[2] = (b * 0.4 + l * 0.6) * 0.8; o[3] = a;
    },
    fade: (k) => (r, g, b, a, o) => { o[0] = r; o[1] = g; o[2] = b; o[3] = a * k; },
  };

  /* People. The files are in key colours (red top, blue legs, brown hair, tan skin); each person gets their own. */
  const SKIN = [[238, 200, 164], [218, 172, 132], [190, 140, 102], [154, 108, 78], [116, 80, 60]];
  const HAIR = [[58, 42, 36], [96, 64, 42], [146, 96, 50], [200, 166, 90], [156, 66, 42], [34, 32, 38]];
  const TOP = [[172, 62, 52], [198, 152, 72], [72, 104, 152], [98, 130, 76], [204, 192, 164], [124, 88, 62], [122, 72, 112], [72, 132, 126], [178, 98, 58], [132, 132, 130]];
  const LEGS = [[88, 74, 62], [62, 78, 112], [112, 102, 86], [72, 92, 72], [142, 122, 92], [54, 54, 62]];
  const REF = { top: 0.72, legs: 0.74, skin: 0.8, hair: 0.3 };
  G.PAL = { SKIN, HAIR, TOP, LEGS };
  function part(t, r, g, b, ref, o, a) {
    const f = clamp(Math.max(r, g, b) / 255 / ref, 0.5, 1.35);
    o[0] = Math.min(255, t[0] * f); o[1] = Math.min(255, t[1] * f * (f < 1 ? 0.97 : 1)); o[2] = Math.min(255, t[2] * f * (f < 1 ? 1.06 : 0.98)); o[3] = a;
  }
  /* body: 'man' | 'woman' | 'child'; pose: 'walk' | 'up' | 'sit'; looks: {skin, hair, top, legs} indexes, hairRGB optional (grey) */
  G.person = function (body, pose, looks) {
    const key = body + '_' + pose, s = strips[key];
    if (!s) return null;
    const id = [looks.skin, looks.hair, looks.top, looks.legs, looks.grey ? 1 : 0].join('.');
    const headRows = Math.round(s.h * (body === 'woman' ? 0.5 : 0.36));
    const sk = SKIN[looks.skin % SKIN.length], ha = looks.grey ? [184, 184, 178] : HAIR[looks.hair % HAIR.length];
    const tp = looks.topRGB || TOP[looks.top % TOP.length], lg = LEGS[looks.legs % LEGS.length];
    return G.variant(key, 'dress' + id + (looks.topRGB ? looks.topRGB.join('_') : ''), (r, g, b, a, o, x, y) => {
      const c = hsv(r, g, b), h = c[0], sa = c[1], v = c[2];
      if (v < 0.16) { o[0] = r; o[1] = g; o[2] = b; o[3] = a; return; }
      if ((h < 14 || h > 338) && sa > 0.5) return part(tp, r, g, b, REF.top, o, a);
      if (h > 185 && h < 255 && sa > 0.35) return part(lg, r, g, b, REF.legs, o, a);
      if (h >= 8 && h < 45 && sa > 0.18 && sa < 0.7 && v > 0.52) return part(sk, r, g, b, REF.skin, o, a);
      if ((h < 50 || h > 338) && v <= 0.52 && sa > 0.15 && (y - s.top) < headRows) return part(ha, r, g, b, REF.hair, o, a);
      o[0] = r; o[1] = g; o[2] = b; o[3] = a;
    });
  };

  /* Plants and rocks from the borrowed tileset: lightness onto one of Eden's ramps, six tones, plus the 1 px outline. */
  const R5 = a => a.map(hex);
  const RAMP = (G.RAMP = {
    spring: R5(['#b8d86e', '#8cbf52', '#62983f', '#3c6b33', '#1f3a26']),
    plain: R5(['#a4c964', '#78a84a', '#55863c', '#356030', '#1f3a26']),
    dry: R5(['#c2c063', '#9a9a48', '#74783a', '#4f552c', '#2c3020']),
    gold: R5(['#f2cf5e', '#dba23a', '#b3742b', '#7c4b22', '#4a2a1c']),
    red: R5(['#ee9a50', '#cf6a34', '#a2452a', '#6f2c22', '#4a2a1c']),
    frost: R5(['#c9d6c0', '#a3b39a', '#7d8f78', '#56665a', '#2c3530']),
    rock: R5(['#c9c6b8', '#a39f90', '#7d796d', '#56534c', '#2c2a28']),
    wet: R5(['#b4b8b0', '#8e938c', '#6c716c', '#4a4f4c', '#26292a']),
    pine: R5(['#609866', '#457850', '#2e573e', '#1d3a2c', '#14261f']),
    tree: R5(['#9ac758', '#6da042', '#487634', '#2c4f28', '#1d3422']),
    bark: R5(['#9c6e4c', '#7d523a', '#5e3a2c', '#402620', '#2b1a16']),
    blossom: R5(['#fbe4e8', '#f0bec8', '#d48ea0', '#a06074', '#4a2836']),
    snow: R5(['#f6f9fc', '#e3ebf5', '#cddaea', '#9fb4c8', '#3a4652']),
  });
  /* key, name, leaf ramp (or the only ramp), bark ramp or null, scale */
  G.mapped = function (key, name, ramp, bark, f) {
    const id = key + '|map|' + name;
    if (cache[id]) return cache[id];
    let s = strips[key];
    if (!s) return null;
    if (f && f !== 1) s = f < 1 ? shrunk(s, f) : s;
    const w = s.w, h = s.h, src = s.c.getContext('2d').getImageData(0, 0, w, h).data;
    const c = mk(w + 2, h + 2), x = c.getContext('2d'), im = x.createImageData(w + 2, h + 2), d = im.data;
    const kind = new Uint8Array(w * h), L = new Float32Array(w * h), ls = [[], []];
    for (let p = 0; p < w * h; p++) {
      if (src[p * 4 + 3] === 0) continue;
      const r = src[p * 4], g = src[p * 4 + 1], b = src[p * 4 + 2];
      const leaf = !bark || (g > r + 4 && g >= b - 8);
      kind[p] = leaf ? 1 : 2; L[p] = lum(r, g, b); ls[leaf ? 0 : 1].push(L[p]);
    }
    const range = a => { if (!a.length) return [0, 255]; a.sort((p, q) => p - q); return [a[(a.length * 0.04) | 0], a[(a.length * 0.96) | 0]]; };
    const rg = [range(ls[0]), range(ls[1])];
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      const p = y * w + xx; if (!kind[p]) continue;
      const k = kind[p] - 1, rp = k ? bark : ramp, lo = rg[k][0], hi = rg[k][1];
      let t = clamp((hi - L[p]) / Math.max(1, hi - lo), 0, 1); t = Math.round(t * 5) / 5;
      const kk = t * 3, j = Math.min(2, kk | 0), fr = kk - j, o = ((y + 1) * (w + 2) + xx + 1) * 4;
      d[o] = rp[j][0] * (1 - fr) + rp[j + 1][0] * fr; d[o + 1] = rp[j][1] * (1 - fr) + rp[j + 1][1] * fr; d[o + 2] = rp[j][2] * (1 - fr) + rp[j + 1][2] * fr; d[o + 3] = 255;
    }
    const at = (xx, y) => (xx < 0 || y < 0 || xx >= w || y >= h ? 0 : kind[y * w + xx]);
    for (let y = -1; y <= h; y++) for (let xx = -1; xx <= w; xx++) {
      if (at(xx, y)) continue;
      const k = at(xx, y + 1) || at(xx - 1, y) || at(xx + 1, y) || at(xx, y - 1);
      if (!k) continue;
      const oc = (k === 2 && bark ? bark : ramp)[4], o = ((y + 1) * (w + 2) + xx + 1) * 4;
      d[o] = oc[0]; d[o + 1] = oc[1]; d[o + 2] = oc[2]; d[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    const v = strip(c, w + 2, h + 2, 1);
    cache[id] = v;
    return v;
  };

  /* Adds a 1 px outline of a colour around every frame (for a chosen one, a marked beast). */
  G.outlined = function (s, name, R, Gc, B) {
    const id = 'ol|' + name + '|' + R + '.' + Gc + '.' + B;
    if (s._ol && s._ol[id]) return s._ol[id];
    const w2 = s.w + 2, h2 = s.h + 2, c = mk(w2 * s.n, h2), x = c.getContext('2d');
    const sil = G.variant(s, 'sil', G.fx.solid(R, Gc, B));
    for (let i = 0; i < s.n; i++) {
      const ox = i * w2 + 1;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) x.drawImage(sil.c, i * s.w, 0, s.w, s.h, ox + dx, 1 + dy, s.w, s.h);
      x.drawImage(s.c, i * s.w, 0, s.w, s.h, ox, 1, s.w, s.h);
    }
    const v = { c, w: w2, h: h2, n: s.n, f: null, base: s.base + 1, top: s.top, left: s.left, right: s.right + 2 };
    (s._ol = s._ol || {})[id] = v;
    return v;
  };

  /* All-white copy of a strip for the flash when something is struck. */
  G.white = function (s) {
    if (s._w) return s._w;
    s._w = G.variant(s, 'w', G.fx.solid(255, 250, 235));
    return s._w;
  };

  /* Draw frame i of a strip with its feet at (x, y). sc scales about the feet. */
  G.draw = function (ctx, s, i, x, y, flip, sc) {
    if (!s) return;
    const t = flip ? G.flipped(s) : s;
    const f = ((i % t.n) + t.n) % t.n;
    if (sc && sc !== 1) {
      const w = Math.round(t.w * sc), h = Math.round(t.h * sc);
      ctx.drawImage(t.c, f * t.w, 0, t.w, t.h, Math.round(x - w / 2), Math.round(y - t.base * sc), w, h);
    } else {
      ctx.drawImage(t.c, f * t.w, 0, t.w, t.h, Math.round(x - t.w / 2), Math.round(y - t.base), t.w, t.h);
    }
  };

  /* Eden's soft light blob: used for fire glow, and dark ones for cloud shadow. */
  G.blob = function (r, rgb) {
    const id = 'blob|' + r + '|' + rgb;
    if (cache[id]) return cache[id];
    const c = mk(r * 2, r * 2), x = c.getContext('2d');
    const g = x.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, 'rgba(' + rgb + ',1)'); g.addColorStop(0.55, 'rgba(' + rgb + ',.55)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2);
    cache[id] = c;
    return c;
  };

  /* The flat three-row oval Eden puts under every creature. */
  G.shadow = function (ctx, x, y, w, lifted) {
    ctx.fillStyle = lifted ? 'rgba(20,30,20,.2)' : 'rgba(20,30,20,.34)';
    const sw = Math.max(4, Math.round(w * 0.62)), x0 = Math.round(x - sw / 2), y0 = Math.round(y);
    ctx.fillRect(x0 + 2, y0 - 3, sw - 4, 1); ctx.fillRect(x0, y0 - 2, sw, 3); ctx.fillRect(x0 + 2, y0 + 1, sw - 4, 1);
  };
})(typeof globalThis !== 'undefined' ? (globalThis.EV = globalThis.EV || {}) : (window.EV = window.EV || {}));

/* Input: one direction to walk in, from keys, from a held mouse, or from a thumb anywhere on the screen.
   The game needs nothing else to be played; taps on cards are plain DOM buttons. */
(function (EV) {
  'use strict';
  const I = (EV.input = { x: 0, y: 0, active: false, stick: null, tap: null });
  const keys = {};
  let el = null;
  let ptr = null;

  const KEYMAP = {
    ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r',
    ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd',
  };

  function fromKeys() {
    const x = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
    const y = (keys.d ? 1 : 0) - (keys.u ? 1 : 0);
    if (!x && !y) return false;
    const m = Math.hypot(x, y);
    I.x = x / m; I.y = y / m;
    return true;
  }

  I.update = function () {
    if (fromKeys()) { I.active = true; return; }
    if (ptr && ptr.moved) {
      const dx = ptr.x - ptr.ox, dy = ptr.y - ptr.oy;
      const m = Math.hypot(dx, dy);
      const dead = 6, full = 46;
      if (m > dead) {
        const k = Math.min(1, (m - dead) / (full - dead));
        I.x = dx / m * k; I.y = dy / m * k; I.active = true;
        /* the stick's root follows a thumb that has gone far, so turning back is always a short move */
        if (m > full * 1.5) { ptr.ox = ptr.x - dx / m * full * 1.5; ptr.oy = ptr.y - dy / m * full * 1.5; }
        I.stick = { ox: ptr.ox, oy: ptr.oy, x: ptr.x, y: ptr.y };
        return;
      }
    }
    I.stick = ptr ? { ox: ptr.ox, oy: ptr.oy, x: ptr.x, y: ptr.y } : null;
    I.x = 0; I.y = 0; I.active = false;
  };

  I.attach = function (target) {
    el = target;
    window.addEventListener('keydown', e => {
      const k = KEYMAP[e.code];
      if (k) { keys[k] = true; e.preventDefault(); }
      if (I.onKey) I.onKey(e);
    });
    window.addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; ptr = null; });
    el.addEventListener('pointerdown', e => {
      /* a second finger while the first one steers is a tap of its own */
      if (ptr) { if (e.pointerId !== ptr.id) I.tap = { x: e.clientX, y: e.clientY }; return; }
      ptr = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, moved: false, t: performance.now() };
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      e.preventDefault();
    });
    el.addEventListener('pointermove', e => {
      if (!ptr || e.pointerId !== ptr.id) return;
      ptr.x = e.clientX; ptr.y = e.clientY;
      if (Math.hypot(ptr.x - ptr.ox, ptr.y - ptr.oy) > 6) ptr.moved = true;
    });
    const up = e => {
      if (!ptr || e.pointerId !== ptr.id) return;
      if (!ptr.moved && performance.now() - ptr.t < 350) I.tap = { x: e.clientX, y: e.clientY };
      ptr = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
  };

  I.clear = function () { for (const k in keys) keys[k] = false; ptr = null; I.x = 0; I.y = 0; I.active = false; I.stick = null; };
})(typeof globalThis !== 'undefined' ? (globalThis.EV = globalThis.EV || {}) : (window.EV = window.EV || {}));

/* Sound, all made in code (no files), in the manner of Eden's sound: filtered noise beds, a bell and a
   pluck. Added here for an action game: a pool of struck-noise channels, a wolf's howl, and a slow
   tune on the five notes Eden's cues already use, which tightens as the valley gets hungrier. */
(function (EV) {
  'use strict';
  const S = (EV.sound = { on: true, tension: 0, fire: 0, wind: 0.2 });
  const AC = window.AudioContext || window.webkitAudioContext;
  const KEY = 'evolution.sound';
  try { S.on = localStorage.getItem(KEY) !== 'off'; } catch (e) { /* private mode */ }
  let ac = null, g = null, quiet = null, last = {}, hitN = 0, ev = { note: 0, pop: 0, howl: 0 }, idx = 5, flick = 1, gust = 0.5, gustT = 0.5, gustAt = 0, step = 0, stepAt = 0;
  const R = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const PENTA = [164.81, 196.0, 220.0, 246.94, 293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.26];
  const STEP = [659.26, 783.99, 880, 987.77, 1174.66, 1318.51];

  /* iPhones mute WebAudio with the silent switch unless a media element is playing */
  function session() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not there */ }
    if (!quiet) {
      const n = 2205, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
      w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, 22050, true); v.setUint32(28, 44100, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
      let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
      quiet = document.createElement('audio');
      quiet.setAttribute('playsinline', ''); quiet.loop = true; quiet.preload = 'auto';
      quiet.src = 'data:audio/wav;base64,' + btoa(s);
    }
    if (quiet.paused) { const p = quiet.play(); if (p && p.catch) p.catch(() => {}); }
  }

  function unlock() {
    if (!AC || !S.on) return;
    session();
    if (!ac) {
      try { ac = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ac = new AC(); } catch (e2) { return; } }
    }
    if (ac.state !== 'running' && !document.hidden) {
      const p = ac.resume(); if (p && p.catch) p.catch(() => {});
      try { const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0); } catch (e) { /* fine */ }
    }
    build();
  }

  function build() {
    if (g || !ac) return;
    const gain = (v, to) => { const n = ac.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const filt = (type, f, q, to) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; };
    const pan = to => { const n = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); n.connect(to); return n; };
    const loop = (buf, rate, off) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, off); return s; };
    const white = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), wd = white.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    const brown = ac.createBuffer(1, ac.sampleRate * 6, ac.sampleRate), bd = brown.getChannelData(0);
    let b = 0, pk = 0;
    for (let i = 0; i < bd.length; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; bd[i] = b; }
    const d0 = bd[0], d1 = bd[bd.length - 1];
    for (let i = 0; i < bd.length; i++) { bd[i] -= d0 + (d1 - d0) * i / (bd.length - 1); pk = Math.max(pk, Math.abs(bd[i])); }
    for (let i = 0; i < bd.length; i++) bd[i] *= 0.9 / (pk || 1);
    const o = { gain, filt, pan };
    o.master = gain(S.on ? 0.8 : 0);
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
    o.master.connect(comp); comp.connect(ac.destination);
    o.amb = gain(1, o.master); o.cue = gain(0.9, o.master);
    o.musF = filt('lowpass', 2200, 0.5, gain(0.55, o.master)); o.mus = o.musF;
    const wA = loop(white, 1, 0), wB = loop(white, 0.913, 1.7), br = loop(brown, 1, 0);
    /* fire: a low roar, a hiss, and pops */
    o.fire = gain(0, o.amb); o.fireBed = gain(0.5, o.fire);
    br.connect(filt('lowpass', 650, 0.7, o.fireBed)); wA.connect(filt('highpass', 3200, 0.7, gain(0.035, o.fire)));
    o.pop = gain(0, o.fire); o.popF = filt('bandpass', 2500, 1.4, o.pop); wA.connect(o.popF);
    /* wind with gusts */
    o.wind = gain(0, o.amb); o.windF = filt('bandpass', 420, 0.6, o.wind); br.connect(o.windF);
    wB.connect(filt('bandpass', 1400, 0.9, gain(0.02, o.wind)));
    /* six struck-noise channels, so hits can overlap without making nodes */
    o.hit = [];
    for (let k = 0; k < 6; k++) { const e = gain(0, o.cue), f = filt('bandpass', 2000, 1.4, e); wA.connect(f); o.hit.push({ f, e }); }
    /* a drone under the tune */
    o.drone = gain(0, o.mus); o.droneF = filt('bandpass', 164.81, 12, o.drone); br.connect(o.droneF);
    o.drone2 = gain(0, o.mus); o.drone2F = filt('bandpass', 246.94, 12, o.drone2); br.connect(o.drone2F);
    g = o;
    setInterval(tick, 100);
  }

  const aimed = {};
  function aim(k, prm, v, tau) { if (aimed[k] !== undefined && Math.abs(aimed[k] - v) < 1e-4) return; aimed[k] = v; prm.setTargetAtTime(v, ac.currentTime, tau); }

  function bell(t, f, a, dec, att, to) {
    for (const [m, k] of [[1, 1], [2, 0.22], [3, 0.07]]) {
      const s = ac.createOscillator(), e = ac.createGain();
      s.type = 'sine'; s.frequency.value = f * m;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a * k, t + att); e.gain.exponentialRampToValueAtTime(0.0001, t + dec / m);
      s.connect(e); e.connect(to || g.cue); s.start(t); s.stop(t + dec / m + 0.05);
    }
  }
  function pluck(t, f, a, dec, to) {
    const s = ac.createOscillator(), lp = ac.createBiquadFilter(), e = ac.createGain();
    s.type = 'triangle'; s.frequency.value = f; lp.type = 'lowpass';
    lp.frequency.setValueAtTime(f * 5, t); lp.frequency.exponentialRampToValueAtTime(f * 1.2, t + dec * 0.6);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    s.connect(lp); lp.connect(e); e.connect(to || g.cue); s.start(t); s.stop(t + dec + 0.05);
  }
  function strike(t, freq, a, tau) {
    const c = g.hit[hitN++ % g.hit.length];
    c.f.frequency.setValueAtTime(freq, t); c.e.gain.setValueAtTime(a, t); c.e.gain.setTargetAtTime(0, t + 0.002, tau);
  }
  function howl(t, f0, a) {
    const len = R(1.6, 2.4), p = g.pan(g.cue), lp = g.filt('lowpass', 1400, 1, p), e = g.gain(0, lp);
    if (p.pan) p.pan.value = R(-0.8, 0.8);
    const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 5.5; vg.gain.value = f0 * 0.012; vib.connect(vg); vib.start(t); vib.stop(t + len + 0.1);
    for (const [m, k] of [[1, 1], [2, 0.3], [3, 0.1]]) {
      const s = ac.createOscillator(), f = s.frequency, pg = g.gain(k, e);
      s.type = 'sine'; f.setValueAtTime(f0 * 0.62 * m, t); f.exponentialRampToValueAtTime(f0 * m, t + 0.45); f.setValueAtTime(f0 * m, t + len * 0.6); f.exponentialRampToValueAtTime(f0 * 0.8 * m, t + len);
      vg.connect(f); s.connect(pg); s.start(t); s.stop(t + len + 0.1);
    }
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a, t + 0.3); e.gain.setValueAtTime(a, t + len * 0.65); e.gain.exponentialRampToValueAtTime(0.0001, t + len);
  }

  /* every tenth of a second: steer the beds and lay down the next third of a second of events */
  function tick() {
    if (!ac || !g || ac.state !== 'running') return;
    const now = ac.currentTime, end = now + 0.3, T = clamp(S.tension, 0, 1), paused = S.paused ? 0.25 : 1;
    aim('amb', g.amb.gain, paused, 0.5);
    flick += (R(0.75, 1.1) - flick) * 0.3;
    g.fireBed.gain.setTargetAtTime(0.5 * flick, now, 0.08);
    aim('fire', g.fire.gain, clamp(S.fire, 0, 1) * 0.7, 0.25);
    if (now > gustAt) { gustT = R(0.1, 1); gustAt = now + R(2, 7); }
    gust += (gustT - gust) * 0.06;
    const wl = clamp(S.wind + 0.5 * T, 0, 1);
    g.wind.gain.setTargetAtTime(wl * 0.4 * (0.55 + 0.45 * gust), now, 0.4);
    g.windF.frequency.setTargetAtTime(Math.round(260 + 520 * gust * (0.6 + 0.4 * wl)), now, 0.5);
    if (S.fire > 0.02) {
      if (ev.pop < now) ev.pop = now + R(0.01, 0.1);
      while (ev.pop < end) {
        const big = Math.random() < 0.12, t = ev.pop;
        g.popF.frequency.setValueAtTime(big ? R(900, 1800) : R(1800, 5200), t);
        g.pop.gain.setValueAtTime(big ? R(0.4, 0.75) : R(0.08, 0.35), t); g.pop.gain.setTargetAtTime(0, t + 0.002, big ? 0.016 : R(0.003, 0.008));
        const q = Math.random(); ev.pop += q < 0.2 ? R(0.008, 0.03) : q < 0.9 ? R(0.05, 0.3) : R(0.3, 0.9);
      }
    }
    /* the tune */
    if (S.music !== false) {
      aim('musF', g.musF.frequency, Math.round(2200 + 3800 * T), 1);
      aim('dr', g.drone.gain, 0.1 + 0.1 * T, 1.5); aim('dr2', g.drone2.gain, 0.05 + 0.12 * T, 1.5);
      aim('dr2f', g.drone2F.frequency, T > 0.6 ? 233.08 : 246.94, 2);
      if (ev.note < now) ev.note = now + 0.05;
      while (ev.note < end) {
        const beat = 60 / (54 + 50 * T) / 2;
        if (Math.random() > 0.42 - 0.3 * T) {
          idx = clamp(idx + [-2, -1, -1, 1, 1, 2][(Math.random() * 6) | 0], 0, 10);
          let f = PENTA[idx]; if (T > 0.7 && (idx === 1 || idx === 6)) f *= 0.8909;
          pluck(ev.note, f, 0.05, 1.3 - 0.9 * T, g.mus);
          if (Math.random() < 0.12) bell(ev.note, f * 2, 0.025, 2.4, 0.04, g.mus);
        }
        if (T > 0.5) pluck(ev.note, 164.81, 0.09 * T, 0.18, g.mus);
        ev.note += beat * (Math.random() < 0.2 ? 2 : 1);
      }
    }
    if (S.howls > 0) {
      if (ev.howl < now) ev.howl = now + R(4, 10);
      if (ev.howl < end) { const f0 = R(380, 520); howl(ev.howl, f0, 0.035 + 0.03 * T); if (Math.random() < 0.5) howl(ev.howl + R(0.3, 0.8), f0 * 0.75, 0.03); ev.howl += R(8, 25) / (0.3 + T + Math.min(1, S.howls / 40)); }
    }
  }

  /* one-shot sounds the game asks for by name; each kind is throttled so a horde cannot flood the phone */
  const GAP = { hit: 0.04, kill: 0.06, hurt: 0.15, take: 0.03, throw: 0.05, eat: 0.08, bark: 0.1, yelp: 0.1 };
  S.play = function (kind, v) {
    if (!ac || !g || ac.state !== 'running' || !S.on) return false;
    const now = ac.currentTime, t = now + 0.02;
    if (GAP[kind] && last[kind] && now - last[kind] < GAP[kind]) return false;
    last[kind] = now;
    switch (kind) {
      case 'hit': strike(t, R(1500, 2800), R(0.2, 0.35), 0.01); pluck(t, R(220, 280), 0.09, 0.09); break;
      case 'kill': strike(t, R(900, 1800), R(0.4, 0.7), 0.016); pluck(t, 392, 0.08, 0.16); pluck(t + 0.045, 293.66, 0.06, 0.2); break;
      case 'hurt': strike(t, R(500, 900), 0.6, 0.03); pluck(t, 220, 0.14, 0.25); pluck(t, 233.08, 0.1, 0.25); break;
      case 'throw': strike(t, R(3200, 4200), 0.12, 0.02); break;
      case 'miss': strike(t, R(700, 1000), 0.1, 0.02); break;
      case 'take':
        if (now - stepAt > 0.6) step = 0; else if (now - stepAt < 0.35) step = Math.min(STEP.length - 1, step + 1);
        stepAt = now; pluck(t, STEP[step], 0.07, 0.22); break;
      case 'eat': strike(t, R(600, 900), 0.2, 0.03); strike(t + 0.09, R(500, 800), 0.16, 0.03); break;
      case 'bark': pluck(t, R(300, 360), 0.1, 0.07); strike(t, R(900, 1300), 0.25, 0.012); break;
      case 'yelp': pluck(t, R(700, 900), 0.08, 0.12); break;
      case 'bond': bell(t, 659.26, 0.11, 1.6, 0.012); bell(t + 0.17, 987.77, 0.09, 2.1, 0.012); bell(t + 0.34, 1318.51, 0.07, 2.6, 0.012); bell(t, 164.81, 0.06, 2.4, 0.04); break;
      case 'idea': bell(t, 659.26, 0.11, 1.6, 0.012); bell(t + 0.17, 987.77, 0.09, 2.1, 0.012); break;
      case 'first': bell(t, 587.33, 0.07, 1.3, 0.04); break;
      case 'bright': pluck(t, 784, 0.1, 0.4); pluck(t + 0.05, 1174.7, 0.06, 0.45); break;
      case 'born': pluck(t, 880, 0.06, 0.3); pluck(t + 0.08, 1174.66, 0.05, 0.3); pluck(t + 0.16, 1318.51, 0.05, 0.4); break;
      case 'bred': pluck(t, 233.08, 0.09, 0.5); pluck(t + 0.12, 174.61, 0.09, 0.7); break;
      case 'lost': bell(t, 293.66, 0.08, 1.8, 0.03); bell(t + 0.25, 220, 0.08, 2.4, 0.03); break;
      case 'howl': howl(t, v || R(380, 520), 0.06); break;
      case 'season': bell(t, 493.88, 0.07, 2.2, 0.05); bell(t + 0.3, 659.26, 0.06, 2.6, 0.05); break;
      case 'end': bell(t, 329.63, 0.1, 3, 0.05); bell(t + 0.4, 246.94, 0.1, 3.4, 0.05); bell(t + 0.8, 164.81, 0.12, 4, 0.05); break;
      default: pluck(t, 587.33, 0.09, 0.25);
    }
    return true;
  };

  S.toggle = function () {
    S.on = !S.on;
    try { localStorage.setItem(KEY, S.on ? 'on' : 'off'); } catch (e) { /* private mode */ }
    if (S.on) { unlock(); if (g) g.master.gain.setTargetAtTime(0.8, ac.currentTime, 0.05); if (ac) { const p = ac.resume(); if (p && p.then) p.then(() => S.play('pluck')); } }
    else {
      if (quiet) quiet.pause();
      try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch (e) { /* not there */ }
      if (g) g.master.gain.setTargetAtTime(0, ac.currentTime, 0.04);
      if (ac) setTimeout(() => { if (!S.on) ac.suspend(); }, 250);
    }
    return S.on;
  };
  S.info = () => ({ on: S.on, state: ac ? ac.state : 'none', built: !!g, tension: S.tension, fire: S.fire });

  for (const k of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(k, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!ac) return;
    if (document.hidden) { if (quiet) quiet.pause(); ac.suspend(); }
    else if (S.on) { session(); const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
  });
})(typeof globalThis !== 'undefined' ? (globalThis.EV = globalThis.EV || {}) : (window.EV = window.EV || {}));

/* The numbers of the valley, in one place. Distances are ground pixels (the screen shows y at half),
   times are seconds. Rules that are fixed on purpose, not caused by anything in the valley, are
   marked PLANNED; docs/DESIGN.md lists them. */
(function (EV) {
  'use strict';
  const D = (EV.D = {});

  D.DT = 1 / 60;
  D.R = 1400;                       /* the valley is a round bowl this wide from its middle */
  /* PLANNED: the year. The sun is the one clock nothing in the valley causes. */
  D.YEAR = 720;
  D.SEASONS = [
    { key: 'spring', name: 'Spring', from: 0, ground: 'spring', rabbits: 6, grow: 0.05 },
    { key: 'summer', name: 'Summer', from: 150, ground: 'summer', rabbits: 18, grow: 0.085 },
    { key: 'autumn', name: 'Autumn', from: 360, ground: 'autumn', rabbits: 8, grow: 0.03 },
    { key: 'winter', name: 'Winter', from: 510, ground: 'winter', rabbits: 0, grow: 0 },
  ];

  D.player = {
    hp: 10, speed: 120, r: 8,
    pouch: 6,
    eatEvery: 24, starveEvery: 9, startMeat: 3,   /* he eats a portion this often; with an empty pouch he loses a heart this often instead */
    /* the spear flies by itself at whatever wild thing stands inside its reach; the reach is drawn on the ground */
    spear: { every: 1.3, range: 110, dmg: 4, speed: 440, r: 9 },
    takeR: 16,                      /* walking this close to meat takes it */
    fireAfter: 0.3,                 /* kneeling this long, the fire is lit */
    healEvery: 1.5, healBy: 2, giveEvery: 0.6, whelpAfter: 1.5, whelpEvery: 5, whelpR: 120,
    burnR: 60, burnEvery: 0.8,      /* what lies this near the fire is burnt to bones, one carcass at a time */
    warmR: 100, warmGrow: 3,        /* pups by the fire grow this many times as fast */
    coatHp: 4,
  };

  /* five things a wolf inherits; each is the mean of two copies, one from each parent */
  D.GENES = ['F', 'S', 'V', 'L', 'H'];
  D.gene = { noise: 0.04, jump: 1 / 10, jumpBy: 0.2 };
  D.wolf = {
    fearD: F => 30 + 200 * F,                       /* how near a man it dares come, fed */
    hGone: 0.85,                                    /* at this hunger no fear is left */
    scale: S => 0.7 + 0.9 * S,
    hp: S => 3 + 9 * S,
    bite: S => (S < 0.5 ? 1 : S < 0.8 ? 2 : 3),
    portions: S => 1 + Math.round(2 * S),
    mealsToBreed: S => (S >= 0.5 ? 2 : 1),
    speed: (V, S) => (80 + 110 * V) * (1.1 - 0.3 * S),
    litter: L => 1 + Math.round(3 * L),
    growTime: L => 12 + 16 * L,
    hunger: (S, V) => (0.7 + 0.6 * S) * (1 + 0.4 * V) / 200,   /* per second; 1 is dead */
    seekAt: 0.35,                   /* from here it looks for food */
    rushD: 45,                      /* when its fear shrinks under this it comes all the way in */
    senseMeat: 420, senseRabbit: 260, senseDeer: 320, senseMan: 700, baitR: 150,
    eatTime: 1, biteEvery: 0.8, biteR: 12, rushBoost: 1.2,
    /* coming in: it sets itself (the tell), springs in a straight line, and stands blown if it lands on grass */
    lungeFrom: 78, crouch: 0.5, lungeSpeed: 300, lungeMax: 190, lead: 0.9, spent: 1.0, again: 1.6,
    scare: 5, scareBy: 50,          /* struck and not killed, it keeps this far outside the spear's reach for a while */
    huntBoost: 1.0, huntFor: 4, huntRest: 5, deerSpeed: 150,
    farFromHome: 900,               /* a fed wolf this far from home uses the nearest den */
    gestate: 6, pupHp: 2, mealHeals: 3, pupSpeed: 0.8,
    hungryDen: 0.6,                 /* a den whose grown wolves average this hungry is called out */
    cap: 520,                       /* PLANNED: a guard for slow phones; litters wait in the den past this */
  };
  D.dog = {
    heel: F => 24 + 110 * F, guard: 70, fedFor: 40, huntAt: 0.4, begAt: 0.3, wildAt: 0.5, quitAt: 0.4,
  };
  D.dens = [
    { name: 'Pine den', a: -0.75, lean: { V: 0.2 }, hue: 0.1 },
    { name: 'Stone den', a: 0.8, lean: { S: 0.2 }, hue: 0.4 },
    { name: 'Low den', a: 2.35, lean: { F: -0.22 }, hue: 0.65 },
    { name: 'Far den', a: 3.9, lean: { L: 0.25 }, hue: 0.9 },
  ];
  D.denR = 950;
  D.founders = { F: 0.6, S: 0.4, V: 0.45, L: 0.4, sd: 0.2 };
  /* PLANNED: the year opens with three lean wolves of the Low den already near, so the first minute is not empty */
  D.opening = { den: 2, n: 3, from: 330, to: 430, h: [0.6, 0.72] };

  D.meat = { rot: 45, bones: 60 };
  D.rabbit = { hp: 1, speed: 128, walk: 26, fleeR: 95, home: 170, portions: 1, burrows: 10 };
  D.deer = { hp: 3, speed: 165, walk: 22, fleeR: 150, portions: 3, herds: 2, herd: 6 };

  /* what the man can come to know; each needs a want felt and the means in hand, and comes to him at a fire */
  D.knacks = {
    coat: { name: 'Hide coat', icon: 'knack_tanning', gear: 'gear_coat', want: 'bites', wantN: 3, means: 'hides', meansN: 3,
      say: 'Bitten once too often, and three hides in hand: a coat of wolf hide. It takes more to bring you down.' },
    thrower: { name: 'Spear-thrower', icon: 'knack_thrower', gear: 'gear_spear', want: 'misses', wantN: 8, means: 'antler', meansN: 1,
      say: 'Too many spears fell short. A hooked antler lengthens the arm: the spear reaches farther, and the ring stands back.' },
    bow: { name: 'Bow', icon: 'knack_bow', gear: 'gear_bow', needs: 'thrower', want: 'swarms', wantN: 4, means: 'sinew', meansN: 8,
      say: 'Four at once, again and again, and one arm is not enough. Sinew strung on bent wood: much quicker.' },
    rack: { name: 'Drying rack', icon: 'knack_drying_rack', want: 'left', wantN: 8, means: 'hides', meansN: 0,
      say: 'Meat left lying because the pouch was full, once too often. Dried, it packs small: the pouch holds more.' },
  };

  D.NAMES = ['Ash', 'Soot', 'Burr', 'Flint', 'Moss', 'Thorn', 'Reed', 'Ember', 'Fern', 'Sedge', 'Rook', 'Tarn', 'Bracken', 'Pip', 'Dusk', 'Hazel',
    'Kite', 'Lark', 'Nettle', 'Oat', 'Pebble', 'Rush', 'Sorrel', 'Teasel', 'Vetch', 'Wisp', 'Yarrow', 'Birch', 'Clay', 'Drift', 'Elm', 'Frost',
    'Gorse', 'Heath', 'Ivy', 'Kelp', 'Loam', 'Marl', 'Bramble', 'Cinder', 'Dapple', 'Echo', 'Fallow', 'Grit', 'Husk', 'Jet', 'Knot', 'Linden',
    'Mist', 'Nub', 'Otter', 'Pitch', 'Quill', 'Rime', 'Slate', 'Tansy', 'Umber', 'Vole', 'Willow', 'Yew'];
})(typeof globalThis !== 'undefined' ? (globalThis.EV = globalThis.EV || {}) : (window.EV = window.EV || {}));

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

/* The ground. Eden has no ground tiles: every pixel is picked from a small palette by a smooth field
   plus per-pixel noise. This is that rule, painted once into a 512 px tile for each season, which
   then repeats under the camera. The texture lives in screen pixels, so it needs no isometric warp. */
(function (EV) {
  'use strict';
  const Gr = (EV.ground = {});
  const NT = 512, seed = 7;
  const hash = (a, b) => { let n = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  let noise, noise2, tuft, blot, ready = false;

  function masks() {
    if (ready) return;
    ready = true;
    noise = new Uint8Array(NT * NT); noise2 = new Uint8Array(NT * NT); tuft = new Uint8Array(NT * NT); blot = new Uint8Array(NT * NT);
    for (let i = 0; i < NT * NT; i++) { noise[i] = (hash(i, 17) * 256) | 0; noise2[i] = (hash(i, 91) * 256) | 0; }
    const put = (A, x, y, v) => { A[((y & (NT - 1)) * NT) | (x & (NT - 1))] = v; };
    for (let gy = 0; gy < NT; gy += 8) for (let gx = 0; gx < NT; gx += 16) {
      const h = hash(gx + seed, gy), h2 = hash(gy + 31, gx + seed);
      if (h < 0.5) {
        const x = gx + ((h2 * 12) | 0), y = gy + ((h * 10) | 0), tall = h2 > 0.5;
        put(tuft, x, y, 1); put(tuft, x + 2, y, 1); put(tuft, x + 1, y - 1, 1);
        if (tall) { put(tuft, x + 1, y - 2, 1); put(tuft, x + 3, y - 1, 1); }
        put(tuft, x, y + 1, 2); put(tuft, x + 1, y + 1, 2); put(tuft, x + 2, y + 1, 2);
      }
    }
    const Gc = 64, M = NT / Gc, cell = (x, y) => hash((x % M) + 7, (y % M) + seed * 3), sm = t => t * t * (3 - 2 * t);
    for (let y = 0; y < NT; y++) for (let x = 0; x < NT; x++) {
      const cx = (x / Gc) | 0, cy = (y / Gc) | 0, u = sm(x / Gc - cx), v = sm(y / Gc - cy);
      blot[y * NT + x] = 255 * ((cell(cx, cy) * (1 - u) + cell(cx + 1, cy) * u) * (1 - v) + (cell(cx, cy + 1) * (1 - u) + cell(cx + 1, cy + 1) * u) * v);
    }
  }
  /* colours packed for a little-endian Uint32 view of ImageData */
  const rgb = h => { const n = parseInt(h.slice(1), 16); return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
  const mulc = (c, f) => (0xff000000 | (Math.min(255, ((c >>> 16) & 255) * f) << 16) | (Math.min(255, ((c >>> 8) & 255) * f) << 8) | Math.min(255, (c & 255) * f)) >>> 0;
  const C = {
    gA: rgb('#86b24c'), gB: rgb('#79a645'), lushA: rgb('#6da247'), lushB: rgb('#5f943f'), dryA: rgb('#b9b25a'), dryB: rgb('#a7a04e'), froA: rgb('#93a67c'), froB: rgb('#86996f'),
    flowerW: rgb('#fbf4e2'), flowerY: rgb('#f3d24f'), flowerP: rgb('#e08fb8'), flowerR: rgb('#d9523f'),
    snow: rgb('#f6f9fc'), snow2: rgb('#e3ebf5'), snow3: rgb('#cddaea'), frost: rgb('#dfeadf'),
    dry1: rgb('#cdb07a'), dry2: rgb('#b99a64'), earth1: rgb('#a5825a'), earth2: rgb('#8f6f4b'),
    leafA: rgb('#cf9c3e'), leafB: rgb('#b25e34'),
  };
  /* one ground pixel from smooth fields: g grass, m moisture, fe fertility, T degrees, s snow, lf leaf litter, fl flowers */
  function pixel(px, py, F) {
    const p = ((py & (NT - 1)) * NT) | (px & (NT - 1)), n = noise[p], n2 = noise2[p], jn = (n - 128) / 255;
    const m = F.m + jn * 0.18;
    let col = m < 0.28 ? (n2 > 215 ? C.dry2 : C.dry1) : (n2 > 215 ? C.earth2 : C.earth1);
    if (F.g * 1.6 + jn * 0.22 > 0.3) {
      const patch = F.fe + jn * 0.08 > 0.72;
      if (F.T < 0) col = patch ? C.froB : C.froA; else if (m < 0.3) col = patch ? C.dryB : C.dryA; else if (m > 0.8 && F.g > 0.5) col = patch ? C.lushB : C.lushA; else col = patch ? C.gB : C.gA;
      const bl = blot[p], tf = tuft[p];
      if (bl > 168) col = mulc(col, 1.05); else if (bl < 88) col = mulc(col, 0.95);
      if (tf === 1) col = F.T < 0 ? C.frost : mulc(col, 1.17); else if (tf === 2) col = mulc(col, 0.84);
      if (F.fl > 0 && n2 < F.fl) col = n < 64 ? C.flowerW : n < 128 ? C.flowerY : n < 192 ? C.flowerP : C.flowerR;
      if (F.lf > 0 && n2 > 255 - F.lf * 40 && bl > 120) col = n > 128 ? C.leafA : C.leafB;
    }
    if (F.s > 0.012) { if (F.s * 4.5 + jn * 0.5 > 0.42) col = n2 > 240 ? C.snow3 : n2 > 190 ? C.snow2 : C.snow; else if (n2 > 220) col = C.frost; }
    return col;
  }
  /* a smooth field that wraps at the tile edge */
  const vnoise = (x, y, cells, salt) => {
    const Gc = NT / cells, cx = Math.floor(x / Gc), cy = Math.floor(y / Gc), sm = t => t * t * (3 - 2 * t), u = sm(x / Gc - cx), v = sm(y / Gc - cy);
    const c = (i, j) => hash(((i % cells) + cells) % cells + salt, ((j % cells) + cells) % cells + salt * 3);
    return (c(cx, cy) * (1 - u) + c(cx + 1, cy) * u) * (1 - v) + (c(cx, cy + 1) * (1 - u) + c(cx + 1, cy + 1) * u) * v;
  };
  const KIND = {
    spring: (F, a, b, c) => { F.m = 0.5 + a * 0.6; F.fl = 1.4; },
    summer: (F, a, b, c) => { F.m = 0.25 + a * 0.75; F.fl = 0.4; },
    autumn: (F, a, b, c) => { F.m = 0.12 + a * 0.5; F.g = 0.35 + c * 0.6; F.lf = 0.35 + b * 0.5; },
    frost: (F, a, b, c) => { F.T = -2; F.s = c * 0.1; F.m = 0.5; },
    winter: (F, a, b, c) => { F.T = -6; F.s = 0.07 + a * 0.3; F.m = 0.5; },
  };
  const tiles = {};
  Gr.tile = function (kind) {
    if (tiles[kind]) return tiles[kind];
    masks();
    const c = document.createElement('canvas'); c.width = NT; c.height = NT;
    const x = c.getContext('2d'), im = x.createImageData(NT, NT), out = new Uint32Array(im.data.buffer);
    const F = { g: 0.8, m: 0.6, fe: 0.6, T: 15, s: 0, lf: 0, fl: 0 }, set = KIND[kind] || KIND.summer;
    for (let y = 0; y < NT; y++) for (let xx = 0; xx < NT; xx++) {
      const a = vnoise(xx, y, 4, 11), b = vnoise(xx, y, 4, 29), cc = vnoise(xx, y, 8, 53);
      F.g = 0.8; F.m = 0.6; F.fe = 0.45 + b * 0.5; F.T = 15; F.s = 0; F.lf = 0; F.fl = 0;
      set(F, a, b, cc);
      out[y * NT + xx] = pixel(xx, y, F);
    }
    x.putImageData(im, 0, 0);
    tiles[kind] = c;
    return c;
  };
  const pats = new WeakMap();
  /* Fill the view with the ground of a kind; the pattern is anchored to the world, so it scrolls with it. */
  Gr.fill = function (ctx, kind, x, y, w, h, alpha) {
    const t = Gr.tile(kind);
    let m = pats.get(ctx); if (!m) { m = {}; pats.set(ctx, m); }
    if (!m[kind]) m[kind] = ctx.createPattern(t, 'repeat');
    if (alpha != null && alpha < 1) ctx.globalAlpha = alpha;
    ctx.fillStyle = m[kind];
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
  };
})(typeof globalThis !== 'undefined' ? (globalThis.EV = globalThis.EV || {}) : (window.EV = window.EV || {}));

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

/* The paper over the valley: what the hand holds, what the year is doing, what the wolves are becoming;
   and the cards before the year and after it. Plain DOM in Eden's paper and ink. */
(function (EV) {
  'use strict';
  const D = EV.D, U = (EV.ui = { on: {} });
  const $ = id => document.getElementById(id);
  const cache = {};
  let news, hint, actB, over, newsN = 0, fearT = 0, fearCtx = null;
  const coarse = () => window.matchMedia && window.matchMedia('(pointer:coarse)').matches;
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const set = (id, html) => { if (cache[id] !== html) { cache[id] = html; $(id).innerHTML = html; } };
  const clock = t => { t = Math.max(0, t | 0); return ((t / 60) | 0) + ':' + ('0' + (t % 60)).slice(-2); };
  const f2 = v => (Math.round(v * 100) / 100).toFixed(2);

  U.init = function (on) {
    U.on = on || {};
    news = $('news'); hint = $('hint'); actB = $('act'); over = $('overlay');
    $('hud').innerHTML =
      '<div class="card vit"><div id="h-hp"></div><div class="meat" id="h-meat"></div><i class="bar" id="h-belly"><b></b></i></div>' +
      '<div class="card yr"><div id="h-season"></div><i class="bar" id="h-year"><b></b></i></div>' +
      '<div class="card pop"><div class="row">Pack <b id="h-pack">0</b> · Wild <b id="h-wild">0</b></div><canvas id="h-fear" width="44" height="11"></canvas><small>bold · the wild · shy</small></div>' +
      '<div class="btns"><button id="h-pause" type="button" title="Pause (P)">II</button><button id="h-snd" type="button" title="Sound (M)">♪</button></div>';
    fearCtx = $('h-fear').getContext('2d');
    $('h-pause').onclick = () => U.on.pause && U.on.pause();
    $('h-snd').onclick = () => { if (U.on.sound) U.sound(U.on.sound()); };
    actB.onclick = e => { e.preventDefault(); if (U.on.act) U.on.act(); };
    if (EV.sound) U.sound(EV.sound.on);
  };
  U.sound = on => { const b = $('h-snd'); if (b) { b.textContent = on ? '♪' : '–'; b.style.opacity = on ? 1 : 0.6; } };
  U.reset = function () { newsN = 0; news.innerHTML = ''; fearT = 0; for (const k in cache) delete cache[k]; };

  /* how the wild wolves' Fear is spread, pale for bold and dark for shy, with a line where their fear is as long as the spear */
  function fearStrip(W) {
    const c = fearCtx, n = 11, bins = new Array(n).fill(0);
    let max = 1;
    for (const a of W.wolves) if (!a.dead && !a.dog) { const i = Math.min(n - 1, (a.F * n) | 0); bins[i]++; if (bins[i] > max) max = bins[i]; }
    c.clearRect(0, 0, 44, 11);
    for (let i = 0; i < n; i++) {
      if (!bins[i]) continue;
      const h = Math.max(1, Math.round(bins[i] / max * 10)), rgb = EV.view.coatRGB((i + 0.5) / n, 0.1);
      c.fillStyle = '#2a1c16'; c.fillRect(i * 4, 11 - h - 1, 4, h + 1);
      c.fillStyle = 'rgb(' + rgb + ')'; c.fillRect(i * 4, 11 - h, 3, h);
    }
    const fr = (W.reach - 30) / 200;
    c.fillStyle = '#b8342a'; c.fillRect(Math.round(Math.max(0, Math.min(1, fr)) * 43), 0, 1, 11);
  }

  U.update = function (W, dt, M) {
    if (!W) return;
    const P = W.player, st = W.stats;
    set('h-hp', '♥'.repeat(Math.max(0, P.hp)) + '<i>' + '♥'.repeat(Math.max(0, P.hpMax - P.hp)) + '</i>');
    set('h-meat', '<u class="on"></u>'.repeat(P.pouch) + '<u></u>'.repeat(Math.max(0, P.pouchMax - P.pouch)) + '<small>' + (P.pouch ? 'meat' : 'no meat') + '</small>');
    const belly = $('h-belly'), hungry = P.pouch <= 0;
    belly.className = 'bar' + (hungry ? ' bad' : '');
    belly.firstChild.style.width = Math.round(Math.max(0, Math.min(1, P.eatT / (hungry ? D.player.starveEvery : D.player.eatEvery))) * 100) + '%';
    const se = D.SEASONS[W.season];
    set('h-season', esc(se.name) + ' <small><span class="wide">· year ' + W.year + ' </span>· ' + clock(D.YEAR - W.t) + '<span class="wide"> to the thaw</span></small>');
    $('h-year').firstChild.style.left = 'calc(' + (Math.min(1, W.t / D.YEAR) * 100).toFixed(1) + '% - 1px)';
    if (st) { set('h-pack', st.pack.n + (st.pups ? '<small style="display:inline">+' + st.pups + '</small>' : '')); set('h-wild', String(st.wild.n)); }
    fearT -= dt;
    if (fearT <= 0) { fearT = 0.5; fearStrip(W); }

    /* what the valley says */
    while (newsN < W.news.length) {
      const it = W.news[newsN++], d = document.createElement('div');
      d.className = it.kind || ''; d.textContent = it.text; news.appendChild(d);
      while (news.children.length > 3) news.removeChild(news.firstChild);
      setTimeout(() => d.classList.add('out'), 5200); setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 5900);
    }
    if (newsN > W.news.length) newsN = W.news.length;

    /* what the one tap would do now */
    const moving = Math.hypot(P.vx, P.vy) > 6, key = coarse() ? '' : ' (Space)';
    let label, tip, cls = '';
    if (P.sitting) { label = 'Fire'; cls = 'fire'; tip = P.pouch > 1 ? 'Kneeling: what eats here is yours. Walk to stand.' : 'Kneeling: what lies by the fire burns. Walk to stand.'; }
    else if (moving) { label = 'Drop meat'; tip = P.pouch ? 'Tap' + key + ': drop a portion behind you' : 'No meat to drop'; }
    else { label = 'Kneel'; tip = 'Tap' + key + ': kneel and light a fire'; }
    if (cache.act !== label) { cache.act = label; actB.textContent = label; actB.className = cls; }
    if (cache.hint !== tip) { cache.hint = tip; hint.textContent = tip; }
    hint.style.opacity = W.t < 150 || P.sitting ? 0.9 : 0;
  };

  /* ---------- cards ---------- */
  function card(html) { over.innerHTML = '<div class="modal">' + html + '</div>'; over.classList.add('on'); document.body.classList.add('card'); return over.firstChild; }
  U.hide = function () { over.classList.remove('on'); over.innerHTML = ''; document.body.classList.remove('card', 'intro'); };

  const CREDIT = '<p class="cr">Art from Eden. The oaks, tall trees, pines, bushes, rocks, grass and logs are cropped and recoloured from Yar\'s <a href="https://opengameart.org/content/isometric-64x64-outside-tileset" target="_blank" rel="noopener">Isometric 64x64 Outside Tileset</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC-BY 3.0</a>.</p>';

  U.start = function (go, pct) {
    const m = card(
      '<h1>Evolution</h1><p>A year among wolves. Nothing here comes from a clock: every wolf after the first is the pup of two wolves that ate.</p>' +
      '<div class="laws">Who kills, eats.<br>Who eats, breeds.<br>What eats at your fire is yours.</div>' +
      '<ul><li><b>Walk</b>: drag anywhere, or WASD. The spear throws itself at whatever wild thing stands inside the ring.</li>' +
      '<li><b>Tap while walking</b> (Space): drop a portion of meat. A wolf eats it instead of you.</li>' +
      '<li><b>Tap while still</b>: kneel and light a fire. The spear is down. Meat heals you, feeds your dogs, and burns what lies near to bones.</li>' +
      '<li>A wolf takes meat lying farther from you than its fear. Hunger eats the fear. So the bold ones feed first, and breed first.</li>' +
      '<li>You eat too. An empty pouch starves you. The wolves are the danger, and the winter larder.</li></ul>' +
      '<p>Pale coats are bold. Dark coats are shy. Watch which ones you leave alive.</p>' +
      '<div class="row"><button class="go" id="c-go" type="button">' + (pct === undefined || pct >= 1 ? 'Begin the year' : 'Loading…') + '</button></div>' + CREDIT);
    const b = m.querySelector('#c-go');
    b.onclick = () => { if (b.textContent !== 'Loading…') go(); };
    return b;
  };

  U.pause = function (resume, W) {
    const m = card('<h1>Resting</h1><p>' + esc(D.SEASONS[W.season].name) + ', year ' + W.year + '. ' + clock(D.YEAR - W.t) + ' to the thaw.</p>' +
      '<p>Drag or WASD to walk. Tap or Space: drop meat while walking, kneel while still. P pauses, M mutes.</p>' +
      '<div class="row"><button class="go" id="c-go" type="button">Go on</button></div>' + CREDIT);
    m.querySelector('#c-go').onclick = resume;
  };

  const word = (v, lo, hi) => (v < 0.4 ? lo : v > 0.6 ? hi : '');
  function chart(cv, hist) {
    const c = cv.getContext('2d'), w = (cv.width = 360), h = (cv.height = 64);
    if (!hist.length) return;
    let max = 10; for (const r of hist) max = Math.max(max, r.wn, r.pn);
    const X = t => 2 + t / D.YEAR * (w - 4), Y = n => h - 3 - n / max * (h - 8);
    for (let i = 1; i < 4; i++) { c.fillStyle = 'rgba(59,43,31,.25)'; c.fillRect(Math.round(X(D.SEASONS[i].from)), 0, 1, h); }
    for (let i = 0; i < hist.length; i++) {
      const r = hist[i], x = Math.round(X(r.t)), x1 = Math.round(X(r.t + 5)) + 1, y = Math.round(Y(r.wn));
      c.fillStyle = 'rgb(' + EV.view.coatRGB(r.wn ? r.wF : 0.5, 0.1) + ')'; c.fillRect(x, y, x1 - x, h - 2 - y);
      c.fillStyle = '#2a1c16'; c.fillRect(x, y, x1 - x, 1);
      c.fillStyle = '#d99a1c'; c.fillRect(x, Math.round(Y(r.pn)), x1 - x, 2);
    }
    c.fillStyle = '#3b2b1f'; c.font = '9px ui-monospace,Menlo,Consolas,monospace'; c.fillText('wild, to ' + max, 4, 10);
  }

  U.end = function (sum, first, next, again) {
    const T = sum.tally, R = T.raised, why = sum.why, se = D.SEASONS.filter(s => sum.t >= s.from).pop();
    const head = why === 'thaw' ? 'The thaw' : why === 'starved' ? 'You starved' : 'The wolves had you';
    const lead = why === 'thaw' ? 'You saw the year out. The rabbits are up again.' : why === 'starved' ? 'There was nothing left to kill, or nothing you could reach.' : 'What bit you has eaten. It will breed.';
    const row = (a, b) => '<tr><td>' + a + '</td><td>' + b + '</td></tr>';
    const w0 = first, w1 = sum.wild;
    const drift = (k, lo, hi) => { if (!w1.n || !w0 || !w0.n) return ''; const d = w1[k] - w0[k]; return row(k === 'F' ? 'Fear' : k === 'S' ? 'Size' : k === 'V' ? 'Speed' : 'Litter', f2(w0[k]) + ' → ' + f2(w1[k]) + (Math.abs(d) >= 0.03 ? ' ' + (d < 0 ? lo : hi) : '')); };
    let dogs = '';
    for (const d of sum.dogs.slice(0, 8)) {
      const words = [word(d.F, 'bold', 'shy'), word(d.S, 'small', 'big'), word(d.V, 'slow', 'quick')].filter(Boolean).join(', ');
      dogs += '<li><span class="swatch" style="background:rgb(' + EV.view.coatRGB(d.F, d.H) + ')"></span><b>' + esc(d.name) + '</b>' + (words ? ': ' + words : '') + (d.kills ? ' · ' + d.kills + ' kills' : '') + '</li>';
    }
    const m = card(
      '<h1>' + head + '</h1><p>Year ' + sum.year + '. ' + lead + ' You lived ' + clock(sum.t) + ' of ' + clock(D.YEAR) + ', into ' + se.name.toLowerCase() + '.</p>' +
      '<h2>The year in wolves</h2><canvas id="c-chart"></canvas><small>Wild wolves through the year, coloured by their fear; the gold line is your pack.</small>' +
      '<h2>How they were raised</h2><table>' +
      row('Pups raised on meat you left lying', Math.round(R.left)) + row('Pups raised on a bite of you', Math.round(R.bite)) + row('Pups raised on their own hunting', Math.round(R.own)) + row('Pups raised on their own dead', Math.round(R.kin)) + '</table>' +
      '<h2>What they became</h2><table>' + (w1.n ? drift('F', 'bolder', 'shyer') + drift('S', 'smaller', 'bigger') + drift('V', 'slower', 'quicker') + drift('L', 'fewer pups', 'more pups') : row('No wild wolf is left', '')) + '</table>' +
      '<h2>You</h2><table>' + row('Wolves speared', T.kills) + row('Killed by your dogs', T.dogKills) + row('Times bitten', T.bitten) + row('Portions burnt at the fire', T.burnt) +
      row('Wolves that ate at your fire', T.bonded) + row('Pups born to the pack', T.born) + row('Throwbacks gone wild', T.throwbacks) + row('Dogs lost', T.dogsKilled + T.lostDogs) + '</table>' +
      (dogs ? '<h2>Your dogs</h2><ul>' + dogs + '</ul>' : '') +
      '<div class="row"><button class="go" id="c-next" type="button">Next year</button><button id="c-again" type="button">This year again</button></div>' +
      '<small>Next year\'s wolves are founded by the ones left alive' + (sum.dogs.length ? ', and two dogs cross the pass with you' : '') + '.</small>');
    chart(m.querySelector('#c-chart'), sum.hist);
    m.querySelector('#c-next').onclick = next;
    m.querySelector('#c-again').onclick = again;
  };
})(window.EV = window.EV || {});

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

