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
