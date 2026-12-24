import type { Material } from '../world/level';
import { BOOKS, needsOf, partLength, PLANS, WOOD, type PlanDef } from './builds';

/**
 * The leaves of a book, each drawn onto a canvas, for the book in 3D (bookLab.ts, LeafThrough):
 * old paper, one ink for everything, the owner's drawings printed in that ink, text in an old type,
 * blots, and each leaf's worn outline cut into its edge (transparent, which `paper.cutout` makes
 * into paper that is not there).
 *
 * In the order LeafThrough reads them: the front cover alone on the right, then each spread as a
 * left (even sheet's back) and a right page (next sheet's front), and the back cover last, alone on
 * the left. A sheet is a right page and, behind it, the next left page: the left page's outline is
 * the right page's mirrored, so both sides of one leaf are worn alike.
 */

/** A page's size in pixels: 17 × 23 cm. */
export const PAGE = { width: 1100, height: Math.round(1100 * (23 / 17)) };
export const PAGE_ASPECT = PAGE.height / PAGE.width;

const INK = [51, 33, 15] as const;
const INK_CSS = `rgb(${INK.join(',')})`;
const PAPER = '#eadcb8';
const TYPE = `'Hoefler Text', 'Big Caslon', Baskerville, 'Palatino Linotype', Palatino, Georgia, serif`;
const TITLE_TYPE = `'Big Caslon', 'Hoefler Text', Baskerville, serif`;

const NAMES: Record<Material, [string, string]> = {
  log: ['log', 'logs'],
  half_log: ['half log', 'half logs'],
  rail: ['rail', 'rails'],
  short_rail: ['short rail', 'short rails'],
  stick: ['stick', 'sticks'],
  branch: ['spruce branch', 'spruce branches'],
  door: ['door', 'doors'],
  ladder: ['ladder', 'ladders'],
  made: ['small thing', 'small things'],
};
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx'];

/** The same random numbers every time for the same key: a leaf's wear and blots never change. */
const seeded = (text: string) => {
  let a = 2166136261;
  for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const loaded = new Map<string, Promise<HTMLImageElement | null>>();
const image = (url: string) => {
  let p = loaded.get(url);
  if (!p) {
    p = new Promise((done) => {
      const img = new Image();
      img.onload = () => done(img);
      img.onerror = () => done(null);
      img.src = url;
    });
    loaded.set(url, p);
  }
  return p;
};
const asset = (name: string) => `${import.meta.env.BASE_URL}assets/books/${name}`;

// ----- Paper -----

let grain: HTMLCanvasElement | null = null;
/** Fibre and mottle, as a tile: specks a little darker and lighter than the paper, and slow blotches. */
const paperGrain = () => {
  if (grain) return grain;
  grain = document.createElement('canvas');
  grain.width = grain.height = 256;
  const g = grain.getContext('2d')!;
  const data = g.createImageData(256, 256);
  const r = seeded('grain');
  for (let i = 0; i < data.data.length; i += 4) {
    const v = r();
    const dark = v < 0.5 ? (0.5 - v) * 70 : 0;
    data.data[i] = 120;
    data.data[i + 1] = 90;
    data.data[i + 2] = 50;
    data.data[i + 3] = dark;
  }
  g.putImageData(data, 0, 0);
  return grain;
};

/** Old paper over the whole page: yellowed, foxed, darker toward its edges and toward the gutter (`gutter` -1 left, 1 right, 0 none). */
const paper = (g: CanvasRenderingContext2D, key: string, gutter: number) => {
  const { width: W, height: H } = PAGE;
  const r = seeded(`${key}:paper`);
  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);
  // Browner toward the edges.
  const edge = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.55);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(120, 82, 35, 0.42)');
  g.fillStyle = edge;
  g.fillRect(0, 0, W, H);
  // Into the gutter, a shadow where the leaf goes down into the binding.
  if (gutter) {
    const x = gutter < 0 ? 0 : W;
    const gut = g.createLinearGradient(x, 0, x - gutter * W * 0.16, 0);
    gut.addColorStop(0, 'rgba(70, 45, 18, 0.45)');
    gut.addColorStop(1, 'rgba(70, 45, 18, 0)');
    g.fillStyle = gut;
    g.fillRect(0, 0, W, H);
  }
  // Foxing: small rust-brown spots, and a few pale water stains.
  for (let i = 0; i < 14; i++) {
    const [x, y, s] = [r() * W, r() * H, 3 + r() * 16];
    const spot = g.createRadialGradient(x, y, 0, x, y, s);
    spot.addColorStop(0, `rgba(140, 90, 40, ${0.08 + r() * 0.14})`);
    spot.addColorStop(1, 'rgba(140, 90, 40, 0)');
    g.fillStyle = spot;
    g.fillRect(x - s, y - s, 2 * s, 2 * s);
  }
  for (let i = 0; i < 2; i++) {
    const [x, y, s] = [r() * W, r() * H, 80 + r() * 160];
    const stain = g.createRadialGradient(x, y, s * 0.7, x, y, s);
    stain.addColorStop(0, 'rgba(150, 110, 60, 0.03)');
    stain.addColorStop(0.9, 'rgba(130, 90, 45, 0.09)');
    stain.addColorStop(1, 'rgba(130, 90, 45, 0)');
    g.fillStyle = stain;
    g.fillRect(x - s, y - s, 2 * s, 2 * s);
  }
  g.fillStyle = g.createPattern(paperGrain(), 'repeat')!;
  g.fillRect(0, 0, W, H);
};

// ----- Ink -----

/** How a drawing's brightness becomes ink on the page: darks the ink, washes the ink thinned, its paper nothing at all. */
const INK_TABLE = [
  [0.2, 0.13, 0.06],
  [0.27, 0.19, 0.1],
  [0.46, 0.37, 0.25],
  [0.74, 0.66, 0.53],
  [0.97, 0.95, 0.9],
  [1, 1, 1],
  [1, 1, 1],
];
const inked = (img: HTMLImageElement, width: number, height: number) => {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, width, height);
  const data = g.getImageData(0, 0, width, height);
  const d = data.data;
  const n = INK_TABLE.length - 1;
  for (let i = 0; i < d.length; i += 4) {
    const l = Math.min(1, (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255);
    const k = Math.min(n - 1, Math.floor(l * n));
    const t = l * n - k;
    for (let ch = 0; ch < 3; ch++) d[i + ch] = 255 * (INK_TABLE[k][ch] + (INK_TABLE[k + 1][ch] - INK_TABLE[k][ch]) * t);
  }
  g.putImageData(data, 0, 0);
  // Its edges fade into the page, in case its paper was not even.
  g.globalCompositeOperation = 'destination-in';
  const fade = g.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.36, width / 2, height / 2, Math.max(width, height) * 0.56);
  fade.addColorStop(0, '#000');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, width, height);
  return c;
};

/** A drawing printed onto the page in its ink, fitted into the box and centred. */
const printDrawing = async (g: CanvasRenderingContext2D, url: string, x: number, y: number, w: number, h: number) => {
  const img = await image(url);
  if (!img) return false;
  const s = Math.min(w / img.width, h / img.height);
  const [dw, dh] = [Math.round(img.width * s), Math.round(img.height * s)];
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.drawImage(inked(img, dw, dh), x + (w - dw) / 2, y + (h - dh) / 2);
  g.restore();
  return true;
};

/** A blot of ink as it falls: a ragged drop, with spatter thrown to one side. */
const blot = (g: CanvasRenderingContext2D, r: () => number, x: number, y: number) => {
  const size = 9 + r() * 16;
  g.save();
  g.filter = 'blur(0.9px)';
  g.globalAlpha = 0.55 + r() * 0.35;
  g.fillStyle = INK_CSS;
  g.beginPath();
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const d = size * (0.78 + r() * 0.38);
    const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d * (0.85 + r() * 0.2)];
    if (i) g.lineTo(px, py);
    else g.moveTo(px, py);
  }
  g.fill();
  const way = r() * Math.PI * 2;
  for (let i = 0, k = 2 + Math.floor(r() * 5); i < k; i++) {
    const a = way + (r() - 0.5) * 1.1;
    const d = size * (1.4 + r() * 1.5);
    g.beginPath();
    g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, size * (0.06 + r() * 0.16), 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
};

/** Two or three blots in the page's margins (its head, its outer edge, by the gutter), never on the words. */
const blots = (g: CanvasRenderingContext2D, key: string, outer: 'left' | 'right') => {
  const { width: W, height: H } = PAGE;
  const r = seeded(`${key}:blots`);
  const spots: Array<[number, number]> = [
    [W * (0.15 + r() * 0.7), H * (0.025 + r() * 0.02)],
    [outer === 'left' ? W * (0.02 + r() * 0.03) : W * (0.95 + r() * 0.03), H * (0.15 + r() * 0.6)],
    [outer === 'left' ? W * (0.95 + r() * 0.03) : W * (0.02 + r() * 0.03), H * (0.22 + r() * 0.45)],
  ];
  spots.forEach(([x, y], i) => {
    if (i < 2 || r() < 0.6) blot(g, r, x, y);
  });
};

// ----- Type -----

const font = (size: number, { italic = false, title = false } = {}) => `${italic ? 'italic ' : ''}${size}px ${title ? TITLE_TYPE : TYPE}`;

/** Words set into lines no wider than `width`. */
const lines = (g: CanvasRenderingContext2D, text: string, width: number) => {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
};

/** Text in the one ink, a little soaked into the paper. */
const ink = (g: CanvasRenderingContext2D, draw: () => void) => {
  g.save();
  g.fillStyle = INK_CSS;
  g.strokeStyle = INK_CSS;
  g.shadowColor = 'rgba(51, 33, 15, 0.55)';
  g.shadowBlur = 1.2;
  draw();
  g.restore();
};

const smallCaps = (g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, spacing: number) => {
  g.font = font(size);
  (g as CanvasRenderingContext2D & { fontVariantCaps: string }).fontVariantCaps = 'all-small-caps';
  (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`;
  g.textAlign = 'center';
  g.fillText(text, x, y);
  (g as CanvasRenderingContext2D & { fontVariantCaps: string }).fontVariantCaps = 'normal';
  (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
};

/** The page number at its foot, and a turn mark at its outer corner. */
const folio = (g: CanvasRenderingContext2D, n: number, outer: 'left' | 'right') => {
  const { width: W, height: H } = PAGE;
  ink(g, () => {
    g.font = font(30);
    g.textAlign = 'center';
    (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '4px';
    g.fillText(ROMAN[n] ?? String(n), W / 2, H - 92);
    (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
    g.font = font(38);
    g.globalAlpha = 0.7;
    g.fillText(outer === 'left' ? '☙' : '❧', outer === 'left' ? 120 : W - 120, H - 90);
  });
};

// ----- Worn outlines -----

/**
 * A leaf worn by use, as a path on its right-hand (front) side: its two outer corners worn round
 * and frayed, small bits torn from its outer edge and its head and foot. The edge at the spine is
 * straight. Drawn mirrored for the leaf's back.
 */
const wornOutline = (g: CanvasRenderingContext2D, key: string, mirrored: boolean) => {
  const { width: W, height: H } = PAGE;
  const r = seeded(`${key}:worn`);
  const X = (x: number) => (mirrored ? W - x : x);
  const pts: Array<[number, number]> = [];
  const tears = (n: number, place: (t: number, depth: number) => [number, number]) => {
    const cuts = Array.from({ length: n }, () => 0.12 + r() * 0.76).sort();
    for (const t of cuts) {
      const width = 0.01 + r() * 0.025;
      const depth = 4 + r() * 12;
      pts.push(place(t, 0), place(t + width * 0.35, depth), place(t + width * (0.55 + r() * 0.3), depth * (0.3 + r() * 0.5)), place(t + width, 0));
    }
  };
  const corner = (cx: number, cy: number, from: number) => {
    const radius = 22 + r() * 34;
    for (let i = 0; i <= 8; i++) {
      const a = ((from + i * (90 / 8)) * Math.PI) / 180;
      const d = radius * (0.86 + r() * 0.26);
      pts.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d]);
    }
  };
  // Clockwise from the spine's top.
  pts.push([0, 0]);
  tears(2, (t, d) => [W * (0.4 + t * 0.55), d]);
  const R1 = 22 + r() * 34;
  corner(W - R1, R1, 270);
  tears(4, (t, d) => [W - d, H * t]);
  const R2 = 22 + r() * 34;
  corner(W - R2, H - R2, 0);
  tears(2, (t, d) => [W * (0.95 - t * 0.55), H - d]);
  pts.push([0, H]);
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), y) : g.moveTo(X(x), y)));
  g.closePath();
};

/** Cuts the page to its leaf's worn outline, and browns its very edge. */
const wear = (g: CanvasRenderingContext2D, sheetKey: string, side: 'front' | 'back') => {
  g.save();
  wornOutline(g, sheetKey, side === 'back');
  g.strokeStyle = 'rgba(110, 72, 28, 0.55)';
  g.lineWidth = 7;
  g.filter = 'blur(3px)';
  g.stroke();
  g.filter = 'none';
  g.globalCompositeOperation = 'destination-in';
  // (Solid: what is kept is kept as much as the fill is opaque, and the fill left over from painting was the faint grain.)
  g.fillStyle = '#000';
  g.fill();
  g.restore();
};

// ----- Pages -----

type Painter = (g: CanvasRenderingContext2D) => Promise<void> | void;
const page = async (key: string, outer: 'left' | 'right', painter: Painter) => {
  const c = document.createElement('canvas');
  c.width = PAGE.width;
  c.height = PAGE.height;
  const g = c.getContext('2d')!;
  paper(g, key, outer === 'left' ? 1 : -1);
  await painter(g);
  blots(g, key, outer);
  return c;
};

const titlePage = (title: string): Painter => (g) => {
  const { width: W, height: H } = PAGE;
  ink(g, () => {
    g.textAlign = 'center';
    g.font = font(104, { title: true });
    g.fillText(title.split(' ')[0], W / 2, H * 0.34);
    g.fillText(title.split(' ').slice(1).join(' '), W / 2, H * 0.34 + 120);
    g.font = font(52);
    g.fillText('❦', W / 2, H * 0.34 + 220);
    g.font = font(38, { italic: true });
    lines(g, 'Plain things to make from the wood of the forest, with an axe and a pair of hands.', W - 360).forEach((line, i) => g.fillText(line, W / 2, H * 0.34 + 320 + i * 54));
  });
};

/** Procedural sepia-ink isometric sketch from a plan's parts (used until a hand-drawn JPG is saved). */
const sketchPlan = (g: CanvasRenderingContext2D, plan: PlanDef, x: number, y: number, w: number, h: number, exploded: boolean) => {
  const iso = (px: number, py: number, pz: number): [number, number, number] => [
    (px - pz) * 0.866,
    (px + pz) * 0.42 - py,
    px + pz - py * 0.15,
  ];
  const items = plan.parts.map((part, idx) => {
    const len = partLength(part);
    const al = Math.hypot(...part.along) || 1;
    const [dx, dy, dz] = [part.along[0] / al, part.along[1] / al, part.along[2] / al];
    const lift = exploded ? idx * 0.045 : 0;
    const spread = exploded ? 1.28 : 1;
    const [cx, cy, cz] = [part.at[0] * spread, part.at[1] + lift, part.at[2] * spread];
    const a = iso(cx - (dx * len) / 2, cy - (dy * len) / 2, cz - (dz * len) / 2);
    const b = iso(cx + (dx * len) / 2, cy + (dy * len) / 2, cz + (dz * len) / 2);
    const thick = part.material === 'log' ? WOOD.log.radius * 1.9 : part.material === 'half_log' ? WOOD.half_log.radius * 1.65 : part.material === 'stick' ? 0.045 : WOOD.rail.side * 1.15;
    return { idx, a, b, depth: (a[2] + b[2]) / 2, thick };
  });
  let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const it of items) {
    for (const p of [it.a, it.b]) {
      minX = Math.min(minX, p[0] - it.thick);
      maxX = Math.max(maxX, p[0] + it.thick);
      minY = Math.min(minY, p[1] - it.thick);
      maxY = Math.max(maxY, p[1] + it.thick);
    }
  }
  const scale = Math.min((w - 80) / Math.max(0.2, maxX - minX), (h - 80) / Math.max(0.2, maxY - minY));
  const ox = x + w / 2 - ((minX + maxX) / 2) * scale;
  const oy = y + h / 2 - ((minY + maxY) / 2) * scale;
  items.sort((u, v) => u.depth - v.depth);
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const it of items) {
    const [x0, y0, x1, y1] = [ox + it.a[0] * scale, oy + it.a[1] * scale, ox + it.b[0] * scale, oy + it.b[1] * scale];
    const lw = Math.max(6, it.thick * scale * 0.65);
    g.strokeStyle = INK_CSS;
    g.lineWidth = lw + 5;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    g.strokeStyle = '#d9c297';
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    g.strokeStyle = 'rgba(51, 33, 15, 0.35)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    if (exploded) {
      g.fillStyle = INK_CSS;
      g.font = font(24, { italic: true });
      g.textAlign = 'center';
      g.fillText(`${it.idx + 1}`, (x0 + x1) / 2 + lw * 0.45, (y0 + y1) / 2 - lw * 0.45);
    }
  }
  g.restore();
};

const planLeft = (plan: PlanDef, book: string, n: number, stock: (m: Material) => number, made: number): Painter => async (g) => {
  const { width: W, height: H } = PAGE;
  const margin = 120;
  ink(g, () => smallCaps(g, book, W / 2, 150, 30, 8));
  ink(g, () => {
    g.textAlign = 'center';
    g.font = font(86, { title: true });
    g.fillText(plan.title, W / 2, 270);
    g.font = font(40);
    g.fillText('❦', W / 2, 335);
    g.font = font(38, { italic: true });
    lines(g, plan.about, W - 2 * margin - 40).forEach((line, i) => g.fillText(line, W / 2, 420 + i * 52));
  });
  if (!(await printDrawing(g, asset(`${plan.id}.jpg`), margin, 520, W - 2 * margin, H - 520 - 470))) {
    sketchPlan(g, plan, margin, 520, W - 2 * margin, H - 520 - 470, false);
  }
  const needs = needsOf(plan);
  ink(g, () => {
    let y = H - 400;
    g.textAlign = 'center';
    g.font = font(38, { italic: true });
    g.fillText('Of wood', W / 2, y);
    y += 62;
    for (const m of Object.keys(needs) as Material[]) {
      const need = needs[m]!;
      const have = Math.min(stock(m), need);
      g.font = font(36);
      g.textAlign = 'left';
      const name = `${WORDS[need] ?? need} ${NAMES[m][need > 1 ? 1 : 0]}`;
      g.fillText(name, margin, y);
      g.font = font(36, { italic: true });
      g.textAlign = 'right';
      const count = `${have} of ${need}`;
      g.fillText(count, W - margin, y);
      // Dotted leaders between.
      const [x0, x1] = [margin + g.measureText(name).width + 24, W - margin - g.measureText(count).width - 18];
      g.globalAlpha = 0.55;
      for (let x = x0; x < x1; x += 11) g.fillRect(x, y - 4, 3, 3);
      g.globalAlpha = 1;
      y += 54;
    }
    if (made) {
      g.textAlign = 'center';
      g.font = font(32, { italic: true });
      g.fillText(`Made ${made === 1 ? 'once' : `${WORDS[made] ?? made} times`}.`, W / 2, y + 10);
    }
  });
  folio(g, n, 'left');
};

const planRight = (plan: PlanDef, n: number): Painter => async (g) => {
  const { width: W, height: H } = PAGE;
  const margin = 110;
  ink(g, () => smallCaps(g, 'how it is made', W / 2, 150, 30, 8));
  const how = plan.howTo ?? plan.parts.map((p, i) => `${i + 1}. ${p.say}.`);
  // The steps first, from the foot up, so the drawing takes the room left above them.
  g.font = font(34);
  const set = how.map((step) => lines(g, step, W - 2 * margin - 40));
  const lineHeight = 46;
  const stepsHeight = set.reduce((h, l) => h + l.length * lineHeight + 14, 0);
  const stepsTop = H - 230 - stepsHeight;
  if (!(await printDrawing(g, asset(`${plan.id}_parts.jpg`), margin - 20, 190, W - 2 * margin + 40, stepsTop - 220))) {
    sketchPlan(g, plan, margin - 20, 190, W - 2 * margin + 40, stepsTop - 220, true);
  }
  ink(g, () => {
    let y = stepsTop;
    g.textAlign = 'left';
    for (const step of set) {
      step.forEach((line, i) => {
        g.font = font(34);
        g.fillText(line, margin + (i ? 40 : 0), y);
        y += lineHeight;
      });
      y += 14;
    }
    g.textAlign = 'center';
    g.font = font(40, { italic: true });
    const say = plan.wall ? 'To be hung on a wall: not yet' : 'Mark a place for it';
    g.fillText(say, W / 2, H - 150);
    if (!plan.wall) {
      // Underlined by hand, in a wavering line.
      const w = g.measureText(say).width;
      g.lineWidth = 2.2;
      g.beginPath();
      for (let x = -w / 2; x <= w / 2; x += 4) {
        const y2 = H - 136 + Math.sin(x / 7) * 2.2;
        if (x === -w / 2) g.moveTo(W / 2 + x, y2);
        else g.lineTo(W / 2 + x, y2);
      }
      g.stroke();
    }
  });
  folio(g, n, 'right');
};

const blank = (): Painter => () => {};

/**
 * The leather without the white it was drawn on: the binding picture's worn corners are rounded on a
 * white ground, and that white showed at the boards' corners and edges. Near-white, colourless pixels
 * become the dark of the leather's edge.
 */
export const unwhite = (g: CanvasRenderingContext2D, width: number, height: number) => {
  const data = g.getImageData(0, 0, width, height);
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    const [lo, hi] = [Math.min(d[i], d[i + 1], d[i + 2]), Math.max(d[i], d[i + 1], d[i + 2])];
    if (lo > 150 && hi - lo < 45) {
      // (The paler the pixel, the more wholly it is leather: its edge blends into the drawing.)
      const k = Math.min(1, (lo - 150) / 50);
      d[i] += (59 - d[i]) * k;
      d[i + 1] += (36 - d[i + 1]) * k;
      d[i + 2] += (22 - d[i + 2]) * k;
    }
  }
  g.putImageData(data, 0, 0);
};

/** The front of the cover: the owner's leather, its title in gold. */
export const coverFront = async (title: string) => {
  const c = document.createElement('canvas');
  c.width = PAGE.width;
  c.height = PAGE.height;
  const g = c.getContext('2d')!;
  const leather = await image(asset('cover.jpg'));
  if (leather) {
    // The front cover is the right-hand part of the binding laid open (from 56.2% across).
    const sx = leather.width * 0.562;
    g.drawImage(leather, sx, 0, leather.width - sx, leather.height, 0, 0, PAGE.width, PAGE.height);
    unwhite(g, PAGE.width, PAGE.height);
  } else {
    g.fillStyle = '#4a2f1e';
    g.fillRect(0, 0, PAGE.width, PAGE.height);
  }
  g.textAlign = 'center';
  g.font = font(96, { title: true });
  const words = title.split(' ');
  words.forEach((word, i) => {
    const y = PAGE.height * 0.3 + i * 116;
    g.fillStyle = 'rgba(25, 12, 4, 0.8)';
    g.fillText(word, PAGE.width / 2 + 2, y + 3);
    g.fillStyle = '#d6b464';
    g.fillText(word, PAGE.width / 2, y);
  });
  return c;
};
/** The back of the cover: the owner's leather, plain. */
export const coverBack = async () => {
  const c = document.createElement('canvas');
  c.width = PAGE.width;
  c.height = PAGE.height;
  const g = c.getContext('2d')!;
  const leather = await image(asset('cover.jpg'));
  if (leather) {
    g.drawImage(leather, 0, 0, leather.width * 0.437, leather.height, 0, 0, PAGE.width, PAGE.height);
    unwhite(g, PAGE.width, PAGE.height);
  }
  return c;
};
/** The inside of a board: endpaper, plain and a little darker. */
export const endpaper = (key: string) => {
  const c = document.createElement('canvas');
  c.width = PAGE.width;
  c.height = PAGE.height;
  const g = c.getContext('2d')!;
  paper(g, key, 0);
  g.fillStyle = 'rgba(120, 85, 40, 0.18)';
  g.fillRect(0, 0, PAGE.width, PAGE.height);
  return c;
};

export interface BookPagesOptions {
  stock: (material: Material) => number;
  made: (plan: PlanDef) => number;
  /** Blank leaves at the back, still to be written in. */
  blankLeaves?: number;
}

/** Every page of a book, as canvases, in LeafThrough's order (see the top of this file). */
export async function paintBook(bookId: string, options: BookPagesOptions): Promise<HTMLCanvasElement[]> {
  const book = BOOKS[bookId];
  await Promise.all([document.fonts.load(`40px 'Hoefler Text'`), document.fonts.load(`40px 'Big Caslon'`)]).catch(() => undefined);
  const pages: Array<HTMLCanvasElement> = [];
  pages.push(await coverFront(book.title));
  pages.push(endpaper(`${bookId}:inside-front`));
  pages.push(await page(`${bookId}:title`, 'right', titlePage(book.title)));
  let n = 1;
  for (const id of book.plans) {
    const plan = PLANS[id];
    n++;
    pages.push(await page(`${bookId}:${id}:l`, 'left', planLeft(plan, book.title, n, options.stock, options.made(plan))));
    n++;
    pages.push(await page(`${bookId}:${id}:r`, 'right', planRight(plan, n)));
  }
  // Leaves still blank, for what is still to come.
  // (As many as it takes for the inside of the back board to be a right-hand page: even, counting from the cover at 0.)
  for (let i = 0; i < 2 * (options.blankLeaves ?? 6) || pages.length % 2 === 1; i++) {
    pages.push(await page(`${bookId}:blank${i}`, pages.length % 2 ? 'left' : 'right', blank()));
  }
  pages.push(endpaper(`${bookId}:inside-back`));
  pages.push(await coverBack());
  // A sheet is a right page (even) and the left page behind it (odd): both cut to one worn outline.
  // The covers' boards are worn too, but less: they are leather over board.
  pages.forEach((c, i) => {
    const sheet = Math.floor(i / 2);
    wear(c.getContext('2d')!, `${bookId}:sheet${sheet}`, i % 2 ? 'back' : 'front');
  });
  return pages;
}
