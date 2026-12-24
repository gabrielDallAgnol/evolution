import * as THREE from 'three';
import { drawnWords, type FeatureDef, type World } from '../features';
import { landHeight } from '../world/land';

/**
 * Impact words: big drawn manga sound effects (WHAM, THUD, CRACK, BLOCK!) on the screen near what was hit.
 *
 * Drawn in 2D on one canvas over the 3D, so they stay sharp at any distance, and placed each frame from a
 * point in the world through the camera, so they stay on what was hit while the camera moves. The look is
 * all code over a bundled OFL font (Bangers; Dela Gothic One for katakana): a coloured outer outline, a
 * thick dark ink outline and a shaded fill, a slant and a turn, letters of uneven size, a pop in and a fall
 * away letter by letter, a shake on heavy hits, a burst behind the big ones, and the colours by kind.
 *
 * Combat calls `show(word, at, kind)` on this feature's api (`__GAME__.features.impactWords` in scripts); a word left empty is chosen for
 * the kind. See docs/impact-words.md. The test key (I) shows the next kind over the nearest tree or creature.
 */

export type ImpactKind = 'strike' | 'heavy' | 'block' | 'crit' | 'break' | 'growl' | 'anger' | 'grow' | 'shrink' | 'snap' | 'refuse';
/**
 * Any other part of the game draws a word through `drawnWords.draw(text, at, kind)` (features.ts), which this
 * feature listens to: it need not know this file. The last four kinds are the gift of size's (docs/size-gift.md).
 */

export interface ImpactWordsApi {
  /** Shows a word at a point in the world. An empty `word` takes the next of the kind's own words (`wordFor`). */
  show(word: string | null | undefined, at: { x: number; y: number; z: number }, kind?: ImpactKind): void;
  /** The word the kind would take next: chosen from its own list in turn, never at random. */
  wordFor(kind: ImpactKind): string;
  /** Katakana in place of the Latin words (`?katakana` starts with it on). Loads its font the first time. */
  katakana: boolean;
  /** Words on the screen now. */
  readonly count: number;
  /** The words on the screen now, oldest first, for a check to read. */
  readonly shown: Array<{ text: string; kind: ImpactKind; age: number }>;
  clear(): void;
}

const FONT_LATIN = 'ImpactBangers';
const FONT_KANA = 'ImpactDelaGothic';
const FONT_DIR = `${import.meta.env.BASE_URL}assets/fonts/`;

/** The words each kind takes, in the order it takes them. The first is the one a single hit gets. */
const WORDS: Record<ImpactKind, string[]> = {
  strike: ['WHAM', 'SMACK', 'THWACK'],
  heavy: ['THUD', 'BOOM', 'WHUMP'],
  block: ['BLOCK!', 'CLANG', 'BLOCK!', 'THUNK'],
  crit: ['KRA-KOOM!!', 'WHAM!!', 'CRASH!!'],
  break: ['CRACK', 'SNAP', 'KRAK'],
  growl: ['GRRRMBLE...', 'GRRRWL...'],
  anger: ['GRRR!', 'HMPH!', 'GRRR!'],
  grow: ['POP!', 'BWOOM', 'FWOOMP'],
  shrink: ['PIP!', 'ZWIP', 'FWIP'],
  snap: ['SNAP!', 'TWANG', 'BOING'],
  refuse: ['BZZT', 'NNGH...', 'FZZT'],
};

/** The same, in katakana (the sounds a manga would write). */
const KANA: Record<ImpactKind, string[]> = {
  strike: ['バシッ', 'ドガッ', 'バキッ'],
  heavy: ['ドン', 'ドスン', 'ズシン'],
  block: ['ガキン', 'ガッ'],
  crit: ['ドカーン!!', 'ズドン!!'],
  break: ['バキッ', 'ポキッ', 'メキッ'],
  growl: ['グゥゥ…', 'ぐうぅ…'],
  anger: ['ムカッ', 'ゴゴゴ', 'ムカッ'],
  grow: ['ボンッ', 'ムクッ'],
  shrink: ['シュン', 'キュッ'],
  snap: ['パチン', 'ビヨン'],
  refuse: ['ビリッ', 'ブブー'],
};

/** A Latin word given by name, in katakana when the switch is on. */
const LATIN_TO_KANA: Record<string, string> = {
  WHAM: 'バシッ', 'WHAM!!': 'ドカッ!!', SMACK: 'バシッ', THWACK: 'ドガッ', THUD: 'ドン', BOOM: 'ドーン', WHUMP: 'ドスン',
  'BLOCK!': 'ガキン', CLANG: 'ガキン', THUNK: 'ガッ', CRACK: 'バキッ', SNAP: 'ポキッ', KRAK: 'メキッ',
  'CRASH!!': 'ドカーン!!', 'KRA-KOOM!!': 'ズドン!!',
  'GRRR!': 'ムカッ', 'HMPH!': 'フンッ', 'SNORT!': 'フンッ', 'GRR!': 'ムカッ', WHOOSH: 'ヒュン',
  'POP!': 'ボンッ', BWOOM: 'ムクッ', FWOOMP: 'ボンッ', 'PIP!': 'シュン', ZWIP: 'キュッ', FWIP: 'シュン', 'SNAP!': 'パチン', TWANG: 'ビヨン', BOING: 'ビヨン', BZZT: 'ビリッ', 'NNGH...': 'ブブー', FZZT: 'ビリッ',
};

interface Style {
  /** Fill, top to bottom. */
  fill: [string, string];
  /** The coloured outer outline. */
  outer: string;
  /** The dark ink outline. */
  ink: string;
  /** Height of a letter, as a share of the screen's height. */
  size: number;
  /** Seconds on the screen. */
  life: number;
  /** How hard it shakes at first, as a share of the letter size. */
  shake: number;
  /** A spiked burst behind it, of this colour. */
  burst: string | null;
  /** How far it leans (skew), and how much it turns, in radians. */
  slant: number;
  turn: number;
  /** A slow wobble instead of a pop (the stomach). */
  wobble: boolean;
  /** Short ink strokes flung out round it as it lands (a heavy blow, wood breaking). */
  lines: number;
}

const INK = '#170d1c';
const STYLES: Record<ImpactKind, Style> = {
  // White for a strike, with a hot red edge: the common hit, read at a glance and gone.
  strike: { fill: ['#ffffff', '#ffe9b0'], outer: '#e8322a', ink: INK, size: 0.12, life: 0.8, shake: 0.03, burst: null, slant: 0.22, turn: 0.14, wobble: false, lines: 0 },
  // Heavier, yellower and bigger, with a shake: the boar's charge, a full swing.
  heavy: { fill: ['#fff6c4', '#ffbe2e'], outer: '#b5121b', ink: INK, size: 0.15, life: 1.0, shake: 0.09, burst: null, slant: 0.2, turn: 0.1, wobble: false, lines: 10 },
  // Blue for a block: hard and square, little lean, no shake.
  block: { fill: ['#f2fbff', '#7cc6ff'], outer: '#1546b8', ink: INK, size: 0.125, life: 0.85, shake: 0.0, burst: null, slant: 0.08, turn: 0.06, wobble: false, lines: 0 },
  // Orange for a crit: the biggest, on a white edge with a burst behind, and the hardest shake.
  crit: { fill: ['#ffe45c', '#ff5a00'], outer: '#ffffff', ink: INK, size: 0.15, life: 1.15, shake: 0.12, burst: '#ffde3b', slant: 0.24, turn: 0.16, wobble: false, lines: 14 },
  // Wood breaking: pale wood with a brown edge.
  break: { fill: ['#fff4dc', '#e9a54c'], outer: '#5e3112', ink: INK, size: 0.13, life: 0.9, shake: 0.05, burst: null, slant: 0.18, turn: 0.18, wobble: false, lines: 7 },
  // The stomach: soft lilac, small, wobbling up slowly.
  growl: { fill: ['#f7ecff', '#c79af7'], outer: '#55287f', ink: INK, size: 0.085, life: 1.8, shake: 0.0, burst: null, slant: 0.1, turn: 0.08, wobble: true, lines: 0 },
  // An animal getting mad (GRRR!, SNORT!): hot red over a dark red edge, smaller than a hit, with a tremble of rage.
  anger: { fill: ['#ffe2d6', '#ff4a2e'], outer: '#6e0a0a', ink: INK, size: 0.085, life: 1.2, shake: 0.05, burst: null, slant: 0.16, turn: 0.2, wobble: false, lines: 5 },
  // The gift of size. Its own family of colours, cool and green, so none reads as a hurt.
  // Bigger: mint over deep green, round and upright, opening out with a few strokes.
  grow: { fill: ['#f6fff0', '#86e0a0'], outer: '#12694f', ink: INK, size: 0.115, life: 0.9, shake: 0.0, burst: null, slant: 0.12, turn: 0.1, wobble: false, lines: 6 },
  // Smaller: the same family, paler and much smaller, quickly gone.
  shrink: { fill: ['#f2fdff', '#9adfe6'], outer: '#12606b', ink: INK, size: 0.08, life: 0.7, shake: 0.0, burst: null, slant: 0.12, turn: 0.12, wobble: false, lines: 0 },
  // Snapping back: amber, as the ring of an overreach, with a short tremble.
  snap: { fill: ['#fff8dc', '#f2b441'], outer: '#7a4a08', ink: INK, size: 0.095, life: 0.8, shake: 0.05, burst: null, slant: 0.2, turn: 0.16, wobble: false, lines: 5 },
  // Refused: dull violet-grey, small, a wobble that goes nowhere.
  refuse: { fill: ['#f1eef7', '#a99fc2'], outer: '#3d3357', ink: INK, size: 0.08, life: 1.0, shake: 0.06, burst: null, slant: 0.06, turn: 0.08, wobble: true, lines: 0 },
};

interface Live {
  text: string;
  kind: ImpactKind;
  style: Style;
  at: THREE.Vector3;
  age: number;
  /** Which way it leans and stands off from the point (+1 or -1), alternating so two at once do not cover each other. */
  side: number;
  /** Size of each letter, against the word's. */
  sizes: number[];
  lifts: number[];
  turns: number[];
  kana: boolean;
}

/** A number from 0 to 1 fixed by a string and an index: letters vary the same way every time the word is shown. */
function hash01(text: string, i: number): number {
  let h = 2166136261 ^ i * 16777619;
  for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const ease = (t: number) => 1 - (1 - t) * (1 - t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

export function createImpactWords(world: World): { api: ImpactWordsApi; update(dt: number): void; ready: Promise<unknown> } {
  const canvas = document.createElement('canvas');
  canvas.className = 'impact-words';
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '5' });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d')!;

  const latin = new FontFace(FONT_LATIN, `url(${FONT_DIR}Bangers-Regular.ttf)`);
  document.fonts.add(latin);
  const ready = latin.load().catch((e) => console.warn('impact words: Bangers did not load', e));
  let kanaFont: Promise<unknown> | null = null;
  const loadKana = () => {
    if (!kanaFont) {
      const f = new FontFace(FONT_KANA, `url(${FONT_DIR}DelaGothicOne-Regular.ttf)`);
      document.fonts.add(f);
      kanaFont = f.load().catch((e) => console.warn('impact words: Dela Gothic One did not load', e));
    }
    return kanaFont;
  };

  const live: Live[] = [];
  const turnOf: Record<ImpactKind, number> = { strike: 0, heavy: 0, block: 0, crit: 0, break: 0, growl: 0, anger: 0, grow: 0, shrink: 0, snap: 0, refuse: 0 };
  let flip = 1;
  let katakana = world.modes.has('katakana');
  if (katakana) void loadKana();

  const wordFor = (kind: ImpactKind) => {
    const list = (katakana ? KANA : WORDS)[kind];
    return list[turnOf[kind]++ % list.length];
  };

  const api: ImpactWordsApi = {
    show(word, at, kind = 'strike') {
      let text = word && word.trim() ? word.trim() : wordFor(kind);
      if (katakana && LATIN_TO_KANA[text.toUpperCase()]) text = LATIN_TO_KANA[text.toUpperCase()];
      const kana = /[぀-ヿ一-鿿]/.test(text);
      if (kana) void loadKana();
      const style = STYLES[kind];
      const n = [...text].length;
      // Letters of uneven size: the first is the biggest, the rest step up and down; the last of a long word
      // grows again as the sound rings out. All fixed by the word, so WHAM always looks the same WHAM.
      const sizes = [...text].map((_, i) => {
        const r = hash01(text, i);
        if (i === 0) return 1.18 + r * 0.08;
        if (i === n - 1 && n > 3) return 1.02 + r * 0.1;
        return 0.86 + r * 0.2;
      });
      const lifts = [...text].map((_, i) => (hash01(text, i + 31) - 0.5) * 0.16);
      const turns = [...text].map((_, i) => (hash01(text, i + 67) - 0.5) * 0.22);
      flip = -flip;
      live.push({ text, kind, style, at: new THREE.Vector3(at.x, at.y, at.z), age: 0, side: flip, sizes, lifts, turns, kana });
      if (live.length > 8) live.shift();
    },
    wordFor,
    get katakana() {
      return katakana;
    },
    set katakana(on: boolean) {
      katakana = on;
      if (on) void loadKana();
    },
    get count() {
      return live.length;
    },
    get shown() {
      return live.map((w) => ({ text: w.text, kind: w.kind, age: w.age }));
    },
    clear() {
      live.length = 0;
    },
  };

  const p = new THREE.Vector3();
  let shownLast = false;

  function burst(x: number, y: number, r: number, color: string, seed: string, grow: number) {
    const spikes = 18;
    ctx.beginPath();
    for (let i = 0; i <= spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const long = i % 2 === 0;
      const k = long ? 1 + hash01(seed, i) * 0.45 : 0.55 + hash01(seed, i) * 0.12;
      const rr = r * k * grow;
      const px = x + Math.cos(a) * rr * 1.45;
      const py = y + Math.sin(a) * rr * 0.85;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.lineJoin = 'miter';
    ctx.lineWidth = r * 0.07;
    ctx.strokeStyle = INK;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
  }

  function draw(w: Live, W: number, H: number) {
    const s = w.style;
    const t = w.age;
    const life = s.life;
    p.copy(w.at).project(world.camera);
    if (p.z > 1 || p.z < -1) return;
    // Size on the screen: fixed against the screen, a little smaller far off and a little bigger close.
    const dist = world.camera.position.distanceTo(w.at);
    const base = H * s.size * THREE.MathUtils.clamp(6 / Math.max(dist, 0.1), 0.8, 1.1);

    // The pop: in at nearly twice the size, past its size by a little, settled in about a tenth of a second.
    let pop: number;
    if (s.wobble) pop = 0.6 + 0.4 * ease(clamp01(t / 0.25));
    else if (t < 0.06) pop = THREE.MathUtils.lerp(1.95, 0.9, t / 0.06);
    else if (t < 0.13) pop = THREE.MathUtils.lerp(0.9, 1.0, (t - 0.06) / 0.07);
    else pop = 1 + 0.04 * (t - 0.13);
    // The fall away: the last third, letter by letter.
    const fallStart = life * (s.wobble ? 0.6 : 0.62);

    // Where: beside the point, up and out to its side, drifting up while it holds.
    let x = ((p.x + 1) / 2) * W + w.side * base * 0.55;
    let y = ((1 - p.y) / 2) * H - base * 0.9 - base * (s.wobble ? 0.5 : 0.18) * Math.min(t, fallStart);
    // The shake: hard at first, gone in a third of a second; steps of a few frames, as drawn shakes are.
    if (s.shake > 0 && t < 0.35) {
      const k = (1 - t / 0.35) ** 2 * s.shake * base * 2.2;
      const f = Math.floor(t * 40);
      x += (hash01(w.text, f) - 0.5) * k;
      y += (hash01(w.text, f + 101) - 0.5) * k;
    }
    // A flash on the first frames: the fill goes white before it takes its colour.
    const flash = t < 0.05;

    const font = w.kana ? FONT_KANA : FONT_LATIN;
    const chars = [...w.text];
    const fonts = chars.map((_, i) => `${Math.round(base * w.sizes[i] * (w.kana ? 0.82 : 1))}px "${font}", "Impact", sans-serif`);
    const widths = chars.map((c, i) => {
      ctx.font = fonts[i];
      return ctx.measureText(c).width;
    });
    const track = -base * (w.kana ? 0.02 : 0.035);
    const total = widths.reduce((a, b) => a + b, 0) + track * (chars.length - 1);

    // Kept whole on the screen: a word cut by the edge reads as a mistake.
    const margin = total * 0.55 * pop + base * 0.2;
    x = THREE.MathUtils.clamp(x, Math.min(margin, W / 2), Math.max(W - margin, W / 2));
    y = THREE.MathUtils.clamp(y, base * 0.8, H - base * 0.8);

    ctx.save();
    ctx.translate(x, y);
    const wob = s.wobble ? Math.sin(t * 7) * 0.06 : 0;
    ctx.rotate(-w.side * s.turn + wob);
    ctx.transform(1, 0, -s.slant, 1, 0, 0);
    ctx.scale(pop, pop);

    if (s.burst) {
      const grow = t < 0.08 ? 0.5 + t / 0.16 : 1 - 0.25 * clamp01((t - fallStart) / (life - fallStart));
      const fade = 1 - clamp01((t - fallStart * 0.8) / (life * 0.25));
      if (fade > 0) {
        ctx.globalAlpha = fade;
        burst(0, -base * 0.05, Math.max(total * 0.36, base * 0.8), s.burst, w.text, grow);
        ctx.globalAlpha = 1;
      }
    }

    // Impact lines: ink strokes flung out from round the word as it lands, gone in a fifth of a second.
    if (s.lines && t < 0.22) {
      const k = t / 0.22;
      ctx.strokeStyle = INK;
      ctx.lineCap = 'round';
      for (let i = 0; i < s.lines; i++) {
        const a = (i / s.lines) * Math.PI * 2 + hash01(w.text, i + 200) * 0.5;
        const rx = total * 0.55 + base * 0.25;
        const ry = base * 0.75;
        const r0 = 1 + k * 0.5;
        const r1 = r0 + 0.25 + hash01(w.text, i + 300) * 0.35 - k * 0.3;
        if (r1 <= r0) continue;
        ctx.lineWidth = base * 0.07 * (1 - k);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rx * r0, Math.sin(a) * ry * r0);
        ctx.lineTo(Math.cos(a) * rx * r1, Math.sin(a) * ry * r1);
        ctx.stroke();
      }
    }

    // Each letter's place, turn and fall. Drawn in passes so the outlines of neighbours run together as one shape.
    const placed = chars.map((c, i) => {
      let cx = -total / 2;
      for (let k = 0; k < i; k++) cx += widths[k] + track;
      cx += widths[i] / 2;
      let cy = w.lifts[i] * base;
      let turn = w.turns[i];
      let shrink = 1;
      if (s.wobble) cy += Math.sin(t * 6 + i * 0.9) * base * 0.06;
      const ft = t - fallStart - i * 0.035;
      if (ft > 0) {
        const fall = ft / Math.max(life - fallStart, 0.01);
        cy += fall * fall * base * (s.wobble ? 0.6 : 2.4);
        cx += (hash01(w.text, i + 7) - 0.5) * fall * base * 0.8;
        turn += (hash01(w.text, i + 13) - 0.5) * fall * 1.4;
        // Shrinks to nothing as it drops, rather than fading: a fading letter shows its outlines through its fill.
        shrink = 1 - clamp01(fall) ** 1.4;
      }
      return { c, cx, cy, turn, shrink, font: fonts[i], size: base * w.sizes[i] };
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    const pass = (fn: (l: (typeof placed)[number]) => void) => {
      for (const l of placed) {
        if (l.shrink <= 0.02) continue;
        ctx.save();
        ctx.translate(l.cx, l.cy);
        ctx.rotate(l.turn);
        ctx.scale(l.shrink, l.shrink);
        ctx.font = l.font;
        fn(l);
        ctx.restore();
      }
    };
    // 1. A dark drop under it all, down and away: the word stands off the picture.
    pass((l) => {
      ctx.lineWidth = l.size * 0.34;
      ctx.strokeStyle = INK;
      ctx.strokeText(l.c, l.size * 0.05, l.size * 0.07);
    });
    // 2. The coloured outer outline.
    pass((l) => {
      ctx.lineWidth = l.size * 0.3;
      ctx.strokeStyle = s.outer;
      ctx.strokeText(l.c, 0, 0);
    });
    // 3. The thick ink outline.
    pass((l) => {
      ctx.lineWidth = l.size * 0.14;
      ctx.strokeStyle = s.ink;
      ctx.strokeText(l.c, 0, 0);
    });
    // 4. The fill, light at the top and deeper below, and a shine across the top of each letter.
    pass((l) => {
      if (flash) {
        ctx.fillStyle = '#ffffff';
      } else {
        const g = ctx.createLinearGradient(0, -l.size * 0.42, 0, l.size * 0.4);
        g.addColorStop(0, s.fill[0]);
        g.addColorStop(0.45, s.fill[0]);
        g.addColorStop(0.55, s.fill[1]);
        g.addColorStop(1, s.fill[1]);
        ctx.fillStyle = g;
      }
      ctx.fillText(l.c, 0, 0);
    });
    ctx.restore();
  }

  function update(dt: number) {
    for (let i = live.length - 1; i >= 0; i--) {
      live[i].age += dt;
      if (live[i].age > live[i].style.life) live.splice(i, 1);
    }
    if (!live.length && !shownLast) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (const w of live) draw(w, W, H);
    shownLast = live.length > 0;
  }

  return { api, update, ready };
}

/** The test key, until combat calls it: I shows the next kind of word over the nearest tree or creature. */
const TEST_KEY = 'KeyP'; // (I tries the baked stretch, bakedMoves.ts TRY_KEYS: P, for "pow".)
const TEST_ORDER: ImpactKind[] = ['strike', 'heavy', 'block', 'crit', 'break', 'growl', 'anger', 'grow', 'shrink', 'snap', 'refuse'];
const CREATURES = new Set(['Boar', 'Slime', 'Horned rabbit', 'Fish', 'Songbird']);

/** The point to strike: the nearest creature (its middle, a little up), or the nearest tree's trunk at chest height, on the hero's side. */
function nearestTarget(world: World): THREE.Vector3 | null {
  const hero = world.hero;
  let best: THREE.Vector3 | null = null;
  let bestD = 30;
  const box = new THREE.Box3();
  world.scene.traverse((o) => {
    if (!CREATURES.has(o.name) || !o.visible) return;
    box.setFromObject(o);
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    const d = Math.hypot(c.x - hero.x, c.z - hero.z);
    if (d < bestD) {
      bestD = d;
      best = c.setY(THREE.MathUtils.lerp(box.min.y, box.max.y, 0.7));
    }
  });
  for (const t of world.level.trees) {
    const d = Math.hypot(t.x - hero.x, t.z - hero.z);
    if (d < bestD) {
      bestD = d;
      const k = t.radius / Math.max(d, 0.01);
      best = new THREE.Vector3(t.x + (hero.x - t.x) * k, landHeight(t.x, t.z) + 1.3, t.z + (hero.z - t.z) * k);
    }
  }
  return best;
}

export const impactWordsFeature: FeatureDef = {
  name: 'impactWords',
  create: (world) => {
    const words = createImpactWords(world);
    // Any part of the game may ask for a word (features.ts `drawnWords`); a kind not known here is drawn as a strike.
    drawnWords.drawer((text, at, kind) => words.api.show(text, at, kind in STYLES ? (kind as ImpactKind) : 'strike'));
    let next = 0;
    return {
      ready: words.ready,
      api: words.api,
      update: (step) => {
        if (step.playing && step.input.keysPressed.has(TEST_KEY)) {
          const at = nearestTarget(world);
          if (at) words.api.show(null, at, TEST_ORDER[next++ % TEST_ORDER.length]);
        }
        words.update(step.dt);
      },
    };
  },
};
