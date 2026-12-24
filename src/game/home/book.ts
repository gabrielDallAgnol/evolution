import type { Material } from '../world/level';
import { BOOKS, needsOf, partLength, PLANS, WOOD, type PartDef, type PlanDef } from './builds';

/**
 * A book open in the hero's hands: the only screen for building (docs/house-building.md).
 * Each spread is one thing to make: on the left its drawing, what it takes and how much of that
 * lies about the house; on the right its steps, numbered, each with a small drawing, as on a
 * flat-pack sheet. The drawings are made from the plan itself (builds.ts), so a new plan needs no
 * drawing of its own; a drawn one, in ink, takes its place where it exists:
 *
 *   public/assets/books/<plan>.jpg          the whole thing, on the left page
 *   public/assets/books/<plan>_step<N>.jpg   step N, on the right page
 *
 * How to have them drawn is in docs/house-building.md.
 */

export interface BookScreen {
  open: (bookId: string) => void;
  close: () => void;
  readonly isOpen: boolean;
}

export interface BookOptions {
  stock: (material: Material) => number;
  made: (plan: PlanDef) => number;
  onBuild: (plan: PlanDef) => void;
}

export const NAMES: Record<Material, [string, string]> = {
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
/** Numbers as an old book prints them in its text. */
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi'];

const INK = '#33210f';
const PALE_WOOD = '#e9dcc0';
const STICK_WOOD = '#dccdab';
const NOW = '#b4492c';

/** A plan's parts drawn as from above and to one side, the first `upTo` of them, the last of those picked out. */
export function drawing(plan: PlanDef, width: number, height: number, upTo = plan.parts.length, pickOut = false): string {
  const project = (x: number, y: number, z: number): [number, number] => [(x - z) * 0.866, (x + z) * 0.5 - y];
  const ends = (part: PartDef) => {
    const [ax, ay, az] = part.along;
    const n = Math.hypot(ax, ay, az) || 1;
    const half = partLength(part) / 2 / n;
    const [x, y, z] = part.at;
    return [project(x - ax * half, y - ay * half, z - az * half), project(x + ax * half, y + ay * half, z + az * half)];
  };
  // Fitted to the whole thing, so every step of it is drawn at one scale.
  const all = plan.parts.flatMap(ends);
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const pad = 0.14;
  const [x0, x1, y0, y1] = [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...ys) - pad, Math.max(...ys) + pad];
  const scale = Math.min(width / (x1 - x0), height / (y1 - y0));
  const shown = plan.parts.slice(0, upTo).map((part, i) => ({ part, i }));
  // The far ones first.
  shown.sort((a, b) => a.part.at[0] + a.part.at[2] - (b.part.at[0] + b.part.at[2]) || a.part.at[1] - b.part.at[1]);
  const lines = shown
    .map(({ part, i }) => {
      const [[ax, ay], [bx, by]] = ends(part);
      const r = (part.material === 'log' ? WOOD.log.radius : part.material === 'half_log' ? WOOD.half_log.radius * 0.7 : part.material === 'stick' ? WOOD.stick.side / 2 : WOOD.rail.side / 2) * scale;
      const fill = pickOut && i === upTo - 1 ? NOW : part.material === 'log' || part.material === 'half_log' ? PALE_WOOD : STICK_WOOD;
      const p = `x1="${(ax - x0) * scale}" y1="${(ay - y0) * scale}" x2="${(bx - x0) * scale}" y2="${(by - y0) * scale}"`;
      return `<line ${p} stroke="${INK}" stroke-width="${2 * r + 2.2}" stroke-linecap="round"/><line ${p} stroke="${fill}" stroke-width="${Math.max(0.5, 2 * r - 1)}" stroke-linecap="round"/>`;
    })
    .join('');
  const w = (x1 - x0) * scale;
  const h = (y1 - y0) * scale;
  // A pen's line is never quite straight: the strokes are shaken a little, as if drawn by hand.
  return `<svg class="made" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><filter id="ink"><feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="2.2"/></filter><g filter="url(#ink)">${lines}</g></svg>`;
}

const COVER_URL = `${import.meta.env.BASE_URL}assets/books/cover.jpg`;

/** A small random sequence of its own for each page, so its wear and its blots are the same every time it is opened. */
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

/**
 * The outline of a much-used leaf: its outer corners worn round, with small bits torn from its outer edges.
 * The gutter side is left straight, where the leaf goes into the binding. As a CSS polygon.
 */
const wornLeaf = (key: string, outer: 'left' | 'right', fold: 'top' | 'bottom' | null = null) => {
  const r = seeded(key);
  const fx = (px: number, fromRight: boolean) => (fromRight ? `calc(100% - ${px.toFixed(1)}px)` : `${px.toFixed(1)}px`);
  const fy = (px: number, fromBottom: boolean) => (fromBottom ? `calc(100% - ${px.toFixed(1)}px)` : `${px.toFixed(1)}px`);
  const points: string[] = [];
  /** A corner, worn into an uneven curve if it is an outer one. */
  const corner = (right: boolean, bottom: boolean, from: number) => {
    const isOuter = (outer === 'right') === right;
    if (!isOuter) return points.push(`${fx(0, right)} ${fy(0, bottom)}`);
    // A dog-eared corner: folded over along a diagonal (the flap itself is drawn by \`dogEar\`).
    if (fold && (fold === 'bottom') === bottom) {
      const [a, b] = bottom ? [[0, DOG_EAR], [DOG_EAR, 0]] : [[DOG_EAR, 0], [0, DOG_EAR]];
      return points.push(`${fx(a[0], right)} ${fy(a[1], bottom)}`, `${fx(b[0], right)} ${fy(b[1], bottom)}`);
    }
    const radius = 10 + r() * 14;
    for (let i = 0; i <= 5; i++) {
      const a = ((from + i * 18) * Math.PI) / 180;
      const d = radius * (0.85 + r() * 0.3);
      const x = radius + Math.cos(a) * d;
      const y = radius + Math.sin(a) * d;
      points.push(`${fx(Math.max(0, x), right)} ${fy(Math.max(0, y), bottom)}`);
    }
  };
  /** Bits torn from an edge, along it from `at0` to `at1` (as fractions), `n` of them. */
  const tears = (n: number, place: (t: number, depth: number) => string) => {
    const cuts = Array.from({ length: n }, () => 0.15 + r() * 0.7).sort();
    for (const t of cuts) {
      const width = 0.012 + r() * 0.02;
      const depth = 1.5 + r() * 3.5;
      points.push(place(t, 0), place(t + width * 0.4, depth), place(t + width * (0.6 + r() * 0.3), depth * (0.4 + r() * 0.4)), place(t + width, 0));
    }
  };
  const along = (t: number) => `${(t * 100).toFixed(2)}%`;
  const outerIsRight = outer === 'right';
  // Clockwise from the top left.
  corner(false, false, 180);
  tears(2, (t, d) => `${along(outerIsRight ? 0.5 + t / 2 : t / 2)} ${d.toFixed(1)}px`);
  corner(true, false, 270);
  if (outerIsRight) tears(4, (t, d) => `calc(100% - ${d.toFixed(1)}px) ${along(t)}`);
  corner(true, true, 0);
  tears(2, (t, d) => `${along(outerIsRight ? 1 - t / 2 : 0.5 - t / 2)} calc(100% - ${d.toFixed(1)}px)`);
  corner(false, true, 90);
  if (!outerIsRight) tears(4, (t, d) => `${d.toFixed(1)}px ${along(1 - t)}`);
  return `polygon(${points.join(', ')})`;
};

/** How far along each edge a dog-ear is folded over, in pixels. */
const DOG_EAR = 30;
/** The folded-over flap of a dog-eared corner: the back of the leaf, a little darker, casting a shadow on the page. */
const dogEar = (fold: 'top' | 'bottom') =>
  `<div class="dog-ear ${fold}"><div></div></div>`;

/** A blot shaped as ink falls: a ragged round drop, and a few small spatters thrown on one side. */
const blot = (r: () => number) => {
  const size = 5 + r() * 9;
  const c = 30;
  let path = '';
  const n = 11;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const d = size * (0.8 + r() * 0.35);
    path += `${i ? 'L' : 'M'}${(c + Math.cos(a) * d).toFixed(1)} ${(c + Math.sin(a) * d * (0.85 + r() * 0.2)).toFixed(1)}`;
  }
  const way = r() * Math.PI * 2;
  let spatter = '';
  for (let i = 0, k = 2 + Math.floor(r() * 4); i < k; i++) {
    const a = way + (r() - 0.5) * 1.1;
    const d = size * (1.4 + r() * 1.3);
    spatter += `<circle cx="${(c + Math.cos(a) * d).toFixed(1)}" cy="${(c + Math.sin(a) * d).toFixed(1)}" r="${(size * (0.07 + r() * 0.16)).toFixed(1)}"/>`;
  }
  return `<svg viewBox="0 0 60 60" width="60" height="60"><g filter="url(#book-bleed)" fill="${INK}"><path d="${path}Z"/>${spatter}</g></svg>`;
};

/** Two or three blots on a leaf, in its margins, where a pen was shaken or put down: never over the words. */
const blots = (key: string, outer: 'left' | 'right') => {
  const r = seeded(`${key}:blots`);
  // In the margins only: the head of the page, its outer edge, and by the gutter (never at its foot, where the words are).
  const spots: Array<[number, number]> = [
    [15 + r() * 70, 1.8 + r() * 2.2],
    [outer === 'left' ? 1 + r() * 2.5 : 96.5 + r() * 2.5, 15 + r() * 60],
    [outer === 'left' ? 96 + r() * 2.5 : 1.5 + r() * 2.5, 22 + r() * 45],
  ];
  return spots
    .filter((_, i) => i < 2 || r() < 0.6)
    .map(([x, y]) => `<span class="blot" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;opacity:${(0.55 + r() * 0.35).toFixed(2)};transform:translate(-50%,-50%) rotate(${Math.floor(r() * 360)}deg)">${blot(r)}</span>`)
    .join('');
};

/** Grain of the paper, as a tile: fine fibre and a coarser mottle, in the brown of old paper. */
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='g'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' seed='4' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.45 0 0 0 0 0.33 0 0 0 0 0.18 0 0 0 0.55 -0.05'/></filter><filter id='m'><feTurbulence type='fractalNoise' baseFrequency='0.02' numOctaves='3' seed='9' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.5 0 0 0 0 0.36 0 0 0 0 0.18 0 0 0 0.35 -0.08'/></filter><rect width='240' height='240' filter='url(#m)'/><rect width='240' height='240' filter='url(#g)'/></svg>")}")`;

/**
 * One pen and one ink for everything on the page: a drawing's darks become the page's ink, its light paper becomes
 * nothing (multiplied onto the page, white leaves the page as it is), and its washes the same ink thinned.
 */
const INK_FILTERS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <filter id="book-ink" color-interpolation-filters="sRGB">
    <feColorMatrix type="matrix" values="0.3 0.59 0.11 0 0  0.3 0.59 0.11 0 0  0.3 0.59 0.11 0 0  0 0 0 1 0"/>
    <feComponentTransfer>
      <feFuncR type="table" tableValues="0.2 0.27 0.46 0.74 0.97 1 1"/>
      <feFuncG type="table" tableValues="0.13 0.19 0.37 0.66 0.95 1 1"/>
      <feFuncB type="table" tableValues="0.06 0.1 0.25 0.53 0.9 1 1"/>
    </feComponentTransfer>
  </filter>
  <filter id="book-bleed"><feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="3.5"/><feGaussianBlur stdDeviation="0.35"/></filter>
</svg>`;

/** The edges of the leaves under a page, one under another: lighter paper and darker gaps, out to the board, on the side `way` (-1 left, 1 right). */
const LEAF_EDGES = (way: number) => {
  const r = seeded(`leaves${way}`);
  const edges: string[] = [];
  for (let i = 1; i <= 14; i++) {
    const light = i % 2 === 1;
    const shade = light ? 222 - i * 3 - r() * 8 : 165 - i * 5 - r() * 10;
    edges.push(`${way * i}px ${Math.round(i * 0.6)}px 0 rgb(${Math.round(shade)}, ${Math.round(shade * 0.86)}, ${Math.round(shade * 0.62)})`);
  }
  return edges.join(', ');
};

const STYLE = `
#book { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(20, 14, 8, 0.5); z-index: 30; font-family: 'Hoefler Text', 'Big Caslon', Baskerville, 'Palatino Linotype', Palatino, Georgia, serif; color: ${INK}; }
#book.hidden { display: none; }
#book .cover { background: #4a2f1e url(${COVER_URL}) center / cover; padding: 18px 20px; border-radius: 8px; box-shadow: 0 18px 50px rgba(0,0,0,0.55), inset 0 0 0 2px #5e3b26; perspective: 2200px; }
#book .spread { position: relative; transform-style: preserve-3d; display: grid; grid-template-columns: 1fr 1fr; width: min(940px, 90vw); height: min(600px, 82vh); }
/* The block of leaves under each page: their edges, one under another, out to the boards. */
#book .leaves { position: absolute; top: 0; bottom: 0; width: 50%; background: #d6c193; border-radius: 3px; }
#book .leaves.left { left: 0; border-radius: 16px 0 0 18px; box-shadow: ${LEAF_EDGES(-1)}; }
#book .leaves.right { right: 0; border-radius: 0 16px 18px 0; box-shadow: ${LEAF_EDGES(1)}; }
#book .dog-ear { position: absolute; right: 0; width: ${DOG_EAR}px; height: ${DOG_EAR}px; z-index: 2; filter: drop-shadow(-2px 2px 2px rgba(60, 40, 15, 0.45)); pointer-events: none; }
#book .dog-ear.bottom { bottom: 0; }
#book .dog-ear.top { top: 0; transform: scaleY(-1); }
#book .dog-ear > div { width: 100%; height: 100%; clip-path: polygon(0 0, 100% 0, 0 100%); background: linear-gradient(135deg, #c9b183, #dcc89b 70%); }
/* Old paper: yellowed, foxed, darker toward its edges and into the gutter, a thumb's grime where it is turned, and its grain. */
#book .page { position: relative; z-index: 1; padding: 30px 40px 22px; display: flex; flex-direction: column; gap: 10px; overflow: hidden;
  background:
    ${GRAIN},
    radial-gradient(circle at 18% 12%, rgba(140, 95, 40, 0.10), transparent 22%),
    radial-gradient(circle at 78% 86%, rgba(120, 80, 35, 0.12), transparent 26%),
    radial-gradient(circle at 64% 30%, rgba(150, 110, 60, 0.07), transparent 14%),
    radial-gradient(ellipse at 50% 50%, #eadcb8 52%, #d4bd8c 100%); }
#book .page.l { box-shadow: inset -30px 0 32px -18px rgba(70, 45, 20, 0.6), inset 14px 0 18px -10px rgba(110, 70, 25, 0.45), inset 0 0 60px rgba(110, 75, 35, 0.4); }
#book .page.l::after, #book .page.r::after { content: ''; position: absolute; bottom: 0; width: 120px; height: 120px; pointer-events: none; }
#book .page.l::after { left: 0; background: radial-gradient(circle at 0 100%, rgba(90, 60, 25, 0.28), transparent 70%); }
#book .page.r { box-shadow: inset 30px 0 32px -18px rgba(70, 45, 20, 0.6), inset -14px 0 18px -10px rgba(110, 70, 25, 0.45), inset 0 0 60px rgba(110, 75, 35, 0.4); }
#book .page.r::after { right: 0; background: radial-gradient(circle at 100% 100%, rgba(90, 60, 25, 0.28), transparent 70%); }
#book .page > * { position: relative; }
/* Ink that has soaked a little into the paper; everything in the one ink. */
#book .page, #book .page * { color: ${INK}; text-shadow: 0 0 0.7px rgba(51, 33, 15, 0.6); }
#book .blot { position: absolute; width: 60px; height: 60px; pointer-events: none; z-index: 0; mix-blend-mode: multiply; }
#book .running { font-size: 11px; letter-spacing: 0.22em; text-align: center; opacity: 0.75; font-variant: small-caps; text-transform: lowercase; }
#book h2 { margin: 2px 0 0; font-family: 'Big Caslon', 'Hoefler Text', Baskerville, serif; font-size: 30px; font-weight: normal; text-align: center; letter-spacing: 0.05em; }
#book .rule { text-align: center; font-size: 15px; opacity: 0.8; margin-top: -6px; }
#book .about { margin: 0; font-style: italic; font-size: 15px; line-height: 1.45; text-align: center; }
#book .picture { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; }
/* The drawings printed onto the leaf with the same ink (book-ink), their own paper gone into the page's. */
#book .picture img, #book .plate img, #book .page svg.made { filter: url(#book-ink) contrast(1.04); mix-blend-mode: multiply;
  -webkit-mask-image: radial-gradient(ellipse 74% 74% at 50% 50%, #000 66%, transparent 100%); mask-image: radial-gradient(ellipse 74% 74% at 50% 50%, #000 66%, transparent 100%); }
#book .picture img { max-height: 100%; }
#book .parts { margin: 0; font-size: 15px; line-height: 1.5; font-variant-numeric: oldstyle-nums; }
#book .parts dt { font-style: italic; text-align: center; margin-bottom: 2px; }
#book .parts dd { margin: 0; display: flex; gap: 6px; }
#book .parts dd::after { content: ''; order: 1; flex: 1; border-bottom: 1px dotted rgba(51, 33, 15, 0.5); margin-bottom: 5px; }
#book .parts dd span:last-child { order: 2; }
#book .parts .short span:last-child { font-style: italic; }
#book .made { font-size: 13px; font-style: italic; text-align: center; min-height: 1em; }
#book .plate { display: flex; justify-content: center; min-height: 0; flex: 1; }
#book .plate img { max-height: 100%; max-width: 100%; object-fit: contain; }
#book .how { margin: 0; padding: 0; list-style: none; font-size: 14px; line-height: 1.4; font-variant-numeric: oldstyle-nums; }
#book .how li { margin-bottom: 4px; text-indent: -1.2em; padding-left: 1.2em; }
#book .how b { font-weight: normal; font-variant: small-caps; letter-spacing: 0.03em; }
#book .steps { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; margin: 0; padding: 0; list-style: none; flex: 1; align-content: start; }
#book .steps li { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 12.5px; text-align: center; }
#book .folio { display: flex; justify-content: space-between; align-items: baseline; font-size: 13px; letter-spacing: 0.1em; }
/* No buttons: the leaves are turned at their corners, and what to make is written in, with the same pen. */
#book .turn { font: inherit; font-size: 20px; background: none; border: none; padding: 0 4px; cursor: pointer; opacity: 0.6; }
#book .turn:hover:not(:disabled) { opacity: 1; }
#book .turn:disabled { visibility: hidden; }
#book .build { font: inherit; font-size: 16px; font-style: italic; background: none; border: none; padding: 0; cursor: pointer; text-decoration: underline; text-decoration-style: wavy; text-decoration-thickness: 1px; text-underline-offset: 5px; }
#book .build:hover { text-decoration-style: solid; }
#book .build:disabled { opacity: 0.6; text-decoration: none; cursor: default; }
#book .hint { position: absolute; left: 0; right: 0; bottom: -40px; text-align: center; font-size: 12px; letter-spacing: 0.08em; color: rgba(245, 230, 200, 0.75); font-style: italic; }
#book .lid { position: absolute; top: -14px; bottom: -14px; left: 50%; right: -14px; transform-origin: left center; transform-style: preserve-3d; }
#book .lid > div { position: absolute; inset: 0; backface-visibility: hidden; border-radius: 0 8px 8px 0; }
#book .lid .outside { background: url(${COVER_URL}) right center / 228% 100%; box-shadow: 0 10px 30px rgba(0,0,0,0.45); display: flex; justify-content: center; }
#book .lid .outside span { margin-top: 22%; font-size: 30px; letter-spacing: 0.08em; color: #d6b464; text-shadow: 0 1px 0 rgba(30,15,5,0.8); text-align: center; line-height: 1.25; }
#book .lid .inside { background: #cdbb92; transform: rotateY(180deg); border-radius: 8px 0 0 8px; }
@media (prefers-reduced-motion: no-preference) {
  #book .opening .lid { animation: book-lid 0.95s ease-in-out 0.3s forwards; }
  #book .opening .page.l { animation: book-page 0.5s ease-out 0.75s both; }
  /* Shut, only the cover shows: the left half comes when the cover stands upright, on its way over. */
  #book .cover.opening { animation: book-reveal 0.78s linear both; }
}
@media (prefers-reduced-motion: reduce) { #book .lid { display: none; } }
@keyframes book-lid { to { transform: rotateY(-180deg); } }
@keyframes book-page { from { opacity: 0; } to { opacity: 1; } }
@keyframes book-reveal { 0%, 99% { clip-path: inset(-40px -40px -40px 50%); } 100% { clip-path: inset(-40px); } }
`;

/** Drawn pictures found so far, by file name: true when there, false when not. */
const drawn = new Map<string, boolean>();
const pictureUrl = (name: string) => `${import.meta.env.BASE_URL}assets/books/${name}.jpg`;

export function createBookScreen(root: HTMLElement, options: BookOptions): BookScreen {
  // (Written afresh each time, so a changed style is not left behind by the old one.)
  const style = document.getElementById('book-style') ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: 'book-style' }));
  style.textContent = STYLE;
  /**
   * A drawn picture if there is one, else the drawing made from the plan. Asks for it once; when it comes it takes the
   * place of the made drawing where that is shown (the page is not drawn again: that would take away the opening cover).
   */
  const picture = (name: string, made: () => string, width: number, height: number) => {
    const img = `<img src="${pictureUrl(name)}" alt="" style="max-width:${width}px;max-height:${height}px">`;
    if (drawn.get(name)) return img;
    if (!drawn.has(name)) {
      drawn.set(name, false);
      const image = new Image();
      image.onload = () => {
        drawn.set(name, true);
        for (const slot of element.querySelectorAll(`[data-picture="${name}"]`)) slot.innerHTML = img;
      };
      image.src = pictureUrl(name);
    }
    return `<span data-picture="${name}">${made()}</span>`;
  };
  const element = document.createElement('div');
  element.id = 'book';
  element.className = 'hidden';
  root.appendChild(element);

  let bookId = '';
  let page = 0;
  let isOpen = false;

  const render = () => {
    const book = BOOKS[bookId];
    const plan = PLANS[book.plans[page]];
    const needs = needsOf(plan);
    let enough = true;
    const parts = (Object.keys(needs) as Material[])
      .map((m) => {
        const need = needs[m]!;
        const have = Math.min(options.stock(m), need);
        if (have < need) enough = false;
        const name = NAMES[m][need > 1 ? 1 : 0];
        return `<dd class="${have < need ? 'short' : ''}"><span>${WORDS[need] ?? need} ${name}</span><span>${have} of ${need}</span></dd>`;
      })
      .join('');
    const made = options.made(plan);
    // The right-hand page: the owner's drawing of the parts pulled apart, and the steps by its numbers.
    // Without one, the steps as small drawings made from the plan.
    const steps = plan.parts.map((part, i) => `<li>${drawing(plan, 120, 70, i + 1, true)}<span><b>${i + 1}</b> ${part.say}</span></li>`).join('');
    const how = plan.howTo
      ? `<div class="plate">${picture(`${plan.id}_parts`, () => `<ul class="steps">${steps}</ul>`, 420, 360)}</div><ol class="how">${plan.howTo.map((line) => `<li>${line.replace(/^([\d–]+\.)/, '<b>$1</b>')}</li>`).join('')}</ol>`
      : `<ul class="steps">${steps}</ul>`;
    const leaf = page * 2 + 1;
    const build = plan.wall ? '<button class="build" disabled>To be hung on a wall: not yet</button>' : `<button class="build" data-act="build">${enough ? 'Make it here' : 'Mark a place for it'}</button>`;
    const key = `${bookId}:${plan.id}`;
    // Some leaves have been dog-eared, at the top or the foot of their outer corner.
    const ear = seeded(`${key}:ear`)();
    const fold = ear < 0.3 ? 'bottom' : ear < 0.55 ? 'top' : null;
    element.innerHTML = `${INK_FILTERS}
      <div class="cover"><div class="spread">
        <div class="leaves left"></div><div class="leaves right"></div>
        <div class="page l" style="clip-path:${wornLeaf(`${key}:l`, 'left')}">${blots(`${key}:l`, 'left')}
          <div class="running">${book.title}</div>
          <h2>${plan.title}</h2>
          <div class="rule">❦</div>
          <p class="about">${plan.about}</p>
          <div class="picture">${picture(plan.id, () => drawing(plan, 300, 200), 380, 300)}</div>
          <dl class="parts"><dt>Of wood</dt>${parts}</dl>
          <div class="made">${made ? `Made ${made === 1 ? 'once' : `${WORDS[made] ?? made} times`}.` : ''}</div>
          <div class="folio"><button class="turn" data-act="back" ${page === 0 ? 'disabled' : ''} aria-label="Turn back">☙</button><span>${ROMAN[leaf] ?? leaf}</span><span style="width:28px"></span></div>
        </div>
        <div class="page r" style="clip-path:${wornLeaf(`${key}:r`, 'right', fold)}">${blots(`${key}:r`, 'right')}
          <div class="running">How it is made</div>
          ${how}
          <div class="folio"><span style="width:28px"></span>${build}<span>${ROMAN[leaf + 1] ?? leaf + 1}</span><button class="turn" data-act="next" ${page >= book.plans.length - 1 ? 'disabled' : ''} aria-label="Turn on">❧</button></div>
        </div>
        ${fold ? dogEar(fold) : ''}
        <div class="hint">E closes the book · ← → turn the leaves · Enter makes it</div>
      </div></div>`;
  };

  const turn = (by: number) => {
    const count = BOOKS[bookId].plans.length;
    const next = Math.min(count - 1, Math.max(0, page + by));
    if (next !== page) {
      page = next;
      render();
    }
  };
  const build = () => {
    const plan = PLANS[BOOKS[bookId].plans[page]];
    if (plan.wall) return;
    close();
    options.onBuild(plan);
  };

  const onKey = (e: KeyboardEvent) => {
    if (!isOpen) return;
    if (e.code === 'ArrowRight') turn(1);
    else if (e.code === 'ArrowLeft') turn(-1);
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') build();
    else return;
    e.preventDefault();
  };
  element.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest('button')?.dataset.act;
    if (act === 'back') turn(-1);
    else if (act === 'next') turn(1);
    else if (act === 'close') close();
    else if (act === 'build') build();
  });

  const open = (id: string) => {
    if (!BOOKS[id]) return;
    if (id !== bookId) page = 0;
    bookId = id;
    isOpen = true;
    render();
    // Shut, it shows its front cover; the cover swings back over the spine, and the pages are there.
    const spread = element.querySelector('.spread')!;
    const lid = document.createElement('div');
    lid.className = 'lid';
    lid.innerHTML = `<div class="outside"><span>${BOOKS[id].title.replace(' ', '<br>')}</span></div><div class="inside"></div>`;
    lid.addEventListener('animationend', () => lid.remove());
    spread.appendChild(lid);
    spread.classList.add('opening');
    element.querySelector('.cover')!.classList.add('opening');
    element.classList.remove('hidden');
    window.addEventListener('keydown', onKey);
  };
  const close = () => {
    isOpen = false;
    element.classList.add('hidden');
    window.removeEventListener('keydown', onKey);
  };

  return {
    open,
    close,
    get isOpen() {
      return isOpen;
    },
  };
}
