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
