import { controlsHeld, happenings, type Feature, type FeatureDef, type World } from '../features';
import { heldGift } from './gift';
import { CLASSES, popEase } from './sizing';

/**
 * The journey of the gift, shown (docs/size-gift.md, "The journey, shown"). His REACH goes by seven steps: a pebble,
 * things for the hand, furniture, living things, the land, a room, the house.
 *
 * - **A first is drawn large, once.** The first time his REACH covers a step (the pebble: the first time the gift
 *   changes anything), the picture is held still for a moment (`world.holdStill`, as a heavy hit holds it) and one
 *   card is drawn over it: the thing small on his hand and big beside it, and one or two words in the impact
 *   lettering. Nothing on it has to be read. Each card is shown once for a browser (`spire.journey.v1`).
 * - **A quiet page**, opened by one key (V; a button on a touch screen): the seven as pictures in a row, the ones he
 *   has reached in colour, the next as a grey shape, the rest as dots. It holds the controls while open and closes on
 *   Esc, on V, or at a touch.
 * - Each step reached is told to `happenings` (a `first`), so the reader gives its experience.
 *
 * Every picture is drawn here on a canvas, in code. Scripts: `__GAME__.features.journey` (`state()`, `open()`,
 * `close()`, `picture(step, 'card' | 'done' | 'next')`, `forget()`, `reread()`, and `quiet()` for a check of the gift's
 * own timing, which a card would hold still).
 */

export const JOURNEY_KEY = 'KeyV';
const SAVE_KEY = 'spire.journey.v1';
/** Seconds: after the step is gained before the card comes (the pop is seen first), the picture held, the card shown in all, and its fading. */
const CARD = { wait: 0.55, held: 1.3, shown: 2.5, fade: 0.4, in: 0.28 };
const FONT = '"ImpactBangers", "Impact", "Arial Black", sans-serif';
const INK = '#2a2018';
const PAPER = '#fbf3dc';

type Draw = (c: CanvasRenderingContext2D) => void;
/** One step: its word on the card, what it is told as, its colour, and its picture, drawn standing on y = 0 and about one unit tall, up being minus y. */
interface StepDef {
  word: string;
  told: string;
  colour: string;
  /** How wide the picture is beside its height. */
  wide: number;
  draw: Draw;
}

const blob = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, line = 0.035) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (line > 0) {
    c.lineWidth = line;
    c.strokeStyle = INK;
    c.stroke();
  }
};
const box = (c: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, fill: string, line = 0.035) => {
  c.beginPath();
  c.rect(x0, y0, w, h);
  c.fillStyle = fill;
  c.fill();
  if (line > 0) {
    c.lineWidth = line;
    c.strokeStyle = INK;
    c.lineJoin = 'round';
    c.stroke();
  }
};
const shape = (c: CanvasRenderingContext2D, points: number[], fill: string, line = 0.035) => {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c[i ? 'lineTo' : 'moveTo'](points[i], points[i + 1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (line > 0) {
    c.lineWidth = line;
    c.strokeStyle = INK;
    c.lineJoin = 'round';
    c.stroke();
  }
};

const stool: Draw = (c) => {
  shape(c, [-0.3, 0, -0.2, -0.5, -0.12, -0.5, -0.2, 0], '#a9713f');
  shape(c, [0.3, 0, 0.2, -0.5, 0.12, -0.5, 0.2, 0], '#a9713f');
  box(c, -0.05, -0.5, 0.1, 0.42, '#8f5d33');
  box(c, -0.4, -0.62, 0.8, 0.14, '#c98e52');
};
const table: Draw = (c) => {
  box(c, -0.55, -0.62, 0.1, 0.62, '#8f5d33');
  box(c, 0.45, -0.62, 0.1, 0.62, '#8f5d33');
  box(c, -0.68, -0.76, 1.36, 0.14, '#c98e52');
};

export const STEPS: readonly StepDef[] = [
  {
    word: 'PEBBLE!', told: 'a pebble', colour: '#8f9aa3', wide: 1.5,
    draw: (c) => {
      c.beginPath();
      c.moveTo(-0.62, 0);
      c.bezierCurveTo(-0.8, -0.5, -0.3, -0.9, 0.15, -0.82);
      c.bezierCurveTo(0.7, -0.74, 0.86, -0.3, 0.6, 0);
      c.closePath();
      c.fillStyle = '#9aa4ab';
      c.fill();
      c.lineWidth = 0.04;
      c.strokeStyle = INK;
      c.lineJoin = 'round';
      c.stroke();
      blob(c, -0.2, -0.55, 0.2, 0.1, '#c7ced2', 0);
    },
  },
  {
    word: 'IN HAND!', told: 'things for the hand', colour: '#b9783f', wide: 2,
    draw: (c) => {
      box(c, -0.85, -0.56, 1.55, 0.56, '#a9713f');
      blob(c, 0.7, -0.28, 0.17, 0.28, '#e2bd84');
      blob(c, 0.7, -0.28, 0.08, 0.14, '#c98e52', 0.02);
      c.lineWidth = 0.025;
      c.strokeStyle = '#7a4d28';
      for (const y of [-0.42, -0.26, -0.12]) {
        c.beginPath();
        c.moveTo(-0.7, y);
        c.lineTo(0.3 + y * 0.4, y);
        c.stroke();
      }
    },
  },
  { word: 'FURNITURE!', told: 'furniture', colour: '#c98e52', wide: 1.3, draw: (c) => { c.save(); c.scale(1.5, 1.5); stool(c); c.restore(); } },
  {
    word: 'ALIVE!', told: 'living things', colour: '#6fbf73', wide: 1.5,
    draw: (c) => {
      c.beginPath();
      c.moveTo(-0.7, 0);
      c.bezierCurveTo(-0.82, -0.55, -0.4, -0.95, 0, -0.95);
      c.bezierCurveTo(0.4, -0.95, 0.82, -0.55, 0.7, 0);
      c.closePath();
      c.fillStyle = '#7fd083';
      c.fill();
      c.lineWidth = 0.04;
      c.strokeStyle = INK;
      c.lineJoin = 'round';
      c.stroke();
      blob(c, -0.22, -0.5, 0.07, 0.11, INK, 0);
      blob(c, 0.22, -0.5, 0.07, 0.11, INK, 0);
      blob(c, -0.3, -0.76, 0.14, 0.07, '#c9f0c8', 0);
    },
  },
  {
    word: 'THE LAND!', told: 'the land', colour: '#4f9a55', wide: 1.2,
    draw: (c) => {
      shape(c, [-0.1, 0, -0.07, -0.5, 0.07, -0.5, 0.1, 0], '#8f5d33');
      blob(c, 0, -0.78, 0.42, 0.36, '#4f9a55');
      blob(c, -0.26, -0.56, 0.24, 0.2, '#5aa860');
      blob(c, 0.27, -0.58, 0.24, 0.2, '#468c4c');
      blob(c, -0.12, -0.9, 0.13, 0.07, '#86c98a', 0);
      c.beginPath();
      c.moveTo(0.28, 0);
      c.bezierCurveTo(0.24, -0.2, 0.5, -0.26, 0.6, 0);
      c.closePath();
      c.fillStyle = '#9aa4ab';
      c.fill();
      c.lineWidth = 0.03;
      c.stroke();
    },
  },
  {
    word: 'A ROOM!', told: 'a room', colour: '#d9a441', wide: 2.3,
    draw: (c) => {
      c.save();
      c.translate(-0.38, 0);
      c.scale(1.15, 1.15);
      table(c);
      c.restore();
      c.save();
      c.translate(0.7, 0);
      c.scale(0.9, 0.9);
      stool(c);
      c.restore();
    },
  },
  {
    word: 'HOME!', told: 'the house', colour: '#d9523c', wide: 1.5,
    draw: (c) => {
      box(c, 0.3, -1.02, 0.14, 0.3, '#9aa4ab');
      box(c, -0.58, -0.56, 1.16, 0.56, '#e2bd84');
      shape(c, [-0.74, -0.52, 0, -1.04, 0.74, -0.52], '#b5533c');
      box(c, -0.12, -0.38, 0.24, 0.38, '#8f5d33');
      box(c, 0.26, -0.4, 0.2, 0.18, '#9fd0e8');
    },
  },
];

/** His open hand, palm up, the thumb to the left: about one unit wide, the palm's top at y = 0. */
const hand: Draw = (c) => {
  const skin = '#f1c9a5';
  for (const [x, len, turn] of [[0.16, 0.34, 0.5], [0.28, 0.38, 0.62], [0.38, 0.36, 0.76], [0.45, 0.28, 0.95]] as const) {
    c.save();
    c.translate(x, 0.1);
    c.rotate(turn);
    c.beginPath();
    c.roundRect(-0.055, -len, 0.11, len, 0.05);
    c.fillStyle = skin;
    c.fill();
    c.lineWidth = 0.03;
    c.strokeStyle = INK;
    c.stroke();
    c.restore();
  }
  c.save();
  c.translate(-0.3, 0.1);
  c.rotate(-0.9);
  c.beginPath();
  c.roundRect(-0.06, -0.3, 0.12, 0.32, 0.06);
  c.fillStyle = skin;
  c.fill();
  c.lineWidth = 0.03;
  c.strokeStyle = INK;
  c.stroke();
  c.restore();
  c.beginPath();
  c.ellipse(0, 0.13, 0.4, 0.15, 0, 0, Math.PI * 2);
  c.fillStyle = skin;
  c.fill();
  c.lineWidth = 0.03;
  c.strokeStyle = INK;
  c.stroke();
  // The sleeve of the hoodie.
  shape(c, [-0.3, 0.2, 0.26, 0.2, 0.4, 0.75, -0.5, 0.75], '#5d6f8a', 0.03);
};

/** A step's picture on a canvas of its own, in colour or as a grey shape. */
function icon(step: number, size: number, shapeOnly: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(size * 2.4);
  canvas.height = Math.ceil(size * 1.3);
  const c = canvas.getContext('2d')!;
  c.translate(canvas.width / 2, size * 1.2);
  c.scale(size, size);
  STEPS[step].draw(c);
  if (shapeOnly) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#8b8577';
    c.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

/** The card of a step: the thing small on his hand and big beside it, and its word. */
export function drawCard(step: number, width = 960, height = 540): HTMLCanvasElement {
  const def = STEPS[step];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  const u = height / 540;
  c.scale(u, u);
  const [w, h] = [width / u, 540];
  // Paper, and a burst of lines from behind the big thing.
  c.fillStyle = PAPER;
  c.fillRect(0, 0, w, h);
  const [bx, by] = [w * 0.66, h * 0.56];
  c.fillStyle = def.colour;
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + 0.07;
    const wide = 0.022 + 0.018 * ((i * 7) % 5) / 4;
    c.globalAlpha = 0.16 + 0.1 * ((i * 3) % 4) / 3;
    c.beginPath();
    c.moveTo(bx + Math.cos(a) * 120, by + Math.sin(a) * 90);
    c.lineTo(bx + Math.cos(a - wide) * 1100, by + Math.sin(a - wide) * 1100);
    c.lineTo(bx + Math.cos(a + wide) * 1100, by + Math.sin(a + wide) * 1100);
    c.fill();
  }
  c.globalAlpha = 1;
  // The ground both stand on.
  const ground = h * 0.86;
  c.strokeStyle = INK;
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(w * 0.4, ground);
  c.lineTo(w * 0.95, ground);
  c.stroke();
  // Big, on the right.
  const big = Math.min(300, 400 / def.wide);
  c.save();
  c.translate(bx, ground);
  c.scale(big, big);
  def.draw(c);
  c.restore();
  // Small, on his hand, on the left: 0.4 of normal beside 2.2 is some 5.5 times.
  const small = big / 5.5;
  const [hx, hy] = [w * 0.2, h * 0.7];
  c.save();
  c.translate(hx, hy);
  c.scale(150, 150);
  hand(c);
  c.restore();
  c.save();
  c.translate(hx, hy + 6);
  c.scale(small, small);
  def.draw(c);
  c.restore();
  // From the one to the other: three strokes that widen.
  c.fillStyle = INK;
  for (let i = 0; i < 3; i++) {
    const x = w * (0.31 + 0.045 * i);
    const s = 9 + 6 * i;
    c.beginPath();
    c.moveTo(x, hy - 40 - s);
    c.lineTo(x + s * 1.3, hy - 40);
    c.lineTo(x, hy - 40 + s);
    c.closePath();
    c.fill();
  }
  // The word, in the impact lettering: turned a little, a dark outline inside a pale one.
  c.save();
  c.translate(w * 0.06, h * 0.27);
  c.rotate(-0.07);
  let px = 118;
  c.font = `${px}px ${FONT}`;
  const most = w * 0.5;
  if (c.measureText(def.word).width > most) px = Math.floor((px * most) / c.measureText(def.word).width);
  c.font = `${px}px ${FONT}`;
  c.lineJoin = 'round';
  c.lineWidth = px * 0.3;
  c.strokeStyle = PAPER;
  c.strokeText(def.word, 0, 0);
  c.lineWidth = px * 0.16;
  c.strokeStyle = INK;
  c.strokeText(def.word, 0, 0);
  c.fillStyle = def.colour;
  c.fillText(def.word, 0, 0);
  c.restore();
  // The frame of a panel.
  c.strokeStyle = INK;
  c.lineWidth = 12;
  c.strokeRect(6, 6, w - 12, h - 12);
  return canvas;
}

/** A tile of the page: a step reached (in colour), the next (a grey shape), or one still far off (a dot). */
export function drawTile(step: number, kind: 'done' | 'next' | 'later', size = 200): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  const def = STEPS[step];
  c.beginPath();
  c.roundRect(4, 4, size - 8, size - 8, size * 0.12);
  c.fillStyle = kind === 'done' ? PAPER : kind === 'next' ? '#e4dcc6' : 'rgba(228,220,198,0.16)';
  c.fill();
  c.lineWidth = kind === 'later' ? 2 : 5;
  c.strokeStyle = kind === 'done' ? def.colour : kind === 'next' ? '#8b8577' : 'rgba(228,220,198,0.4)';
  if (kind === 'next') c.setLineDash([size * 0.06, size * 0.05]);
  c.stroke();
  c.setLineDash([]);
  if (kind === 'later') {
    c.beginPath();
    c.arc(size / 2, size / 2, size * 0.05, 0, Math.PI * 2);
    c.fillStyle = 'rgba(228,220,198,0.5)';
    c.fill();
    return canvas;
  }
  const s = Math.min(size * 0.62, (size * 0.8) / def.wide);
  const pic = icon(step, s, kind === 'next');
  c.drawImage(pic, size / 2 - pic.width / 2, size * 0.8 - s * 1.2);
  return canvas;
}

export interface JourneyApi {
  /** The steps reached, the next one, whether the page is open, the card showing now (a step or null), and how many times each card was shown since the page loaded. */
  state(): { done: number[]; next: number | null; open: boolean; card: number | null; waiting: number | null; cards: number[]; told: string[] };
  open(): void;
  close(): void;
  /** A picture as drawn, for a check or a contact sheet. */
  picture(step: number, kind: 'card' | 'done' | 'next' | 'later'): HTMLCanvasElement;
  /** Forget which cards were shown (and what is kept of it). */
  forget(): void;
  /** Read again what the browser keeps, as a reload does. */
  reread(): number[];
  /** For a check that measures the gift's own timing: no step is noted and no card drawn (a card holds the picture still for over a second). */
  quiet(on?: boolean): void;
}

function create(world: World) {
  const held = heldGift();
  if (!held) throw new Error('the gift feature must come before journey in featureList.ts');
  const { gift } = held;
  const keeps = !world.modes.has('verify') && !world.modes.has('moves');
  const root = world.renderer.domElement.parentElement ?? document.body;

  // ----- Which steps he has reached, kept in the browser -----
  const done = new Set<number>();
  const read = () => {
    done.clear();
    if (!keeps) return;
    try {
      const kept = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as { done?: unknown } | null;
      if (Array.isArray(kept?.done)) for (const n of kept.done) if (Number.isInteger(n) && n >= 0 && n < STEPS.length) done.add(n as number);
    } catch {
      // Unreadable: no card has been shown.
    }
  };
  const save = () => {
    if (!keeps) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ done: [...done].sort() }));
    } catch {
      // (Storage full or switched off: the cards are then shown again another day.)
    }
  };
  try {
    if ([...world.modes.keys()].some((key) => key.includes('fresh'))) localStorage.removeItem(SAVE_KEY);
  } catch {
    // (nothing kept)
  }
  read();

  // ----- The card -----
  const card = document.createElement('div');
  card.id = 'journey-card';
  Object.assign(card.style, { position: 'fixed', inset: '0', display: 'none', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', zIndex: '40' });
  root.appendChild(card);
  let cardStep: number | null = null;
  let cardTime = 0;
  const cards = STEPS.map(() => 0);
  const told: string[] = [];
  const showCard = (step: number) => {
    const picture = drawCard(step);
    Object.assign(picture.style, { width: 'min(92vw, 124vh)', height: 'auto', borderRadius: '10px', boxShadow: '0 14px 60px rgba(0,0,0,0.55)' });
    card.replaceChildren(picture);
    card.style.display = 'flex';
    cardStep = step;
    cardTime = 0;
    cards[step]++;
    world.holdStill(CARD.held);
    world.audio.pickup();
  };
  const tendCard = (dt: number) => {
    if (cardStep === null) return;
    cardTime += dt;
    const picture = card.firstElementChild as HTMLElement | null;
    if (picture) {
      // It lands as the impact words do: from large, past its size, and settled; then it fades.
      const u = Math.min(1, cardTime / CARD.in);
      picture.style.transform = `scale(${(1.5 - 0.5 * popEase(u)).toFixed(3)}) rotate(${(-1.5 * (1 - u)).toFixed(2)}deg)`;
      picture.style.opacity = String(Math.min(1, u * 3, Math.max(0, (CARD.shown - cardTime) / CARD.fade)));
    }
    if (cardTime >= CARD.shown) {
      card.style.display = 'none';
      card.replaceChildren();
      cardStep = null;
    }
  };

  // ----- The page -----
  const page = document.createElement('div');
  page.id = 'journey-page';
  Object.assign(page.style, { position: 'fixed', inset: '0', display: 'none', alignItems: 'center', justifyContent: 'center', background: 'rgba(24,19,13,0.84)', zIndex: '39', touchAction: 'none' });
  const row = document.createElement('div');
  Object.assign(row.style, { display: 'flex', flexWrap: 'wrap', gap: 'min(2vw, 14px)', justifyContent: 'center', alignItems: 'center', maxWidth: '94vw' });
  page.appendChild(row);
  root.appendChild(page);
  let isOpen = false;
  const next = () => {
    for (let i = 0; i < STEPS.length; i++) if (!done.has(i)) return i;
    return null;
  };
  const drawPage = () => {
    const nextStep = next();
    row.replaceChildren(
      ...STEPS.map((_, i) => {
        const tile = drawTile(i, done.has(i) ? 'done' : i === nextStep ? 'next' : 'later');
        Object.assign(tile.style, { width: 'min(11.5vw, 22vh, 150px)', minWidth: '74px', height: 'auto' });
        tile.dataset.kind = done.has(i) ? 'done' : i === nextStep ? 'next' : 'later';
        return tile;
      }),
    );
  };
  // (Esc with the mouse captured is eaten by the browser, which lets the mouse go: game.ts would take that for a
  // pause. While the page is up, that news is kept from game.ts, as the reader keeps it.)
  const keepLockNews = (e: Event) => e.stopImmediatePropagation();
  const open = () => {
    if (isOpen) return;
    isOpen = true;
    window.addEventListener('pointerlockchange', keepLockNews, true);
    if (document.pointerLockElement) document.exitPointerLock();
    drawPage();
    page.style.display = 'flex';
  };
  const close = () => {
    if (!isOpen) return;
    isOpen = false;
    page.style.display = 'none';
    row.replaceChildren();
    window.removeEventListener('pointerlockchange', keepLockNews, true);
  };
  page.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    close();
  });

  // ----- Reaching a step -----
  /** The step whose card waits to be shown, and the seconds it still waits. */
  let waiting: number | null = null;
  let wait = 0;
  let started = false;
  const reach = (step: number, quiet: boolean) => {
    if (done.has(step)) return;
    done.add(step);
    save();
    if (quiet) return;
    told.push(STEPS[step].told);
    happenings.tell({ kind: 'first', what: `The gift reaches ${STEPS[step].told}` });
    // (Several at once, which only a script does: the furthest is the one drawn.)
    if (waiting === null || step > waiting) waiting = step;
    wait = CARD.wait;
  };
  // The pebble's step is the first use of the gift at all: sizeGift.ts tells each class the first time it is sized.
  let used = false;
  let quiet = false;
  happenings.hear((h) => {
    if (h.kind === 'first' && h.what.startsWith('sized a ')) used = true;
  });

  const typing = () => {
    const el = document.activeElement;
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
  };

  const api: JourneyApi = {
    state: () => ({ done: [...done].sort(), next: next(), open: isOpen, card: cardStep, waiting, cards: cards.slice(), told: told.slice() }),
    open,
    close,
    picture: (step, kind) => (kind === 'card' ? drawCard(step) : drawTile(step, kind)),
    forget: () => {
      done.clear();
      waiting = null;
      used = false;
      try {
        localStorage.removeItem(SAVE_KEY);
      } catch {
        // (nothing kept)
      }
    },
    reread: () => {
      read();
      return [...done].sort();
    },
    quiet: (on = true) => {
      quiet = on;
    },
  };

  const feature: Feature = {
    api,
    holdsControls: () => isOpen,
    update: ({ dt, playing, hitstop, input }) => {
      const level = Math.min(CLASSES.length - 1, Math.floor(gift.training.reach + 1e-9));
      if (quiet) used = false;
      else if (!started) {
        started = true;
        // What he had reached before this page was loaded with nothing kept of it (trained before the cards were made):
        // those are his already, and no card is drawn for them now.
        for (let i = 1; i <= level; i++) reach(i, true);
        if (level >= 1 || gift.training.reach > 0) reach(0, true);
      }
      // (Or seen here: a change of the gift's that reached its size. One refused, which only swells a little and snaps
      // back, holds no time and is no use of the gift: a first try at a thing far past him draws no card.)
      if (!quiet) {
        if (!done.has(0)) for (const e of held.events) if (e.what === 'out' && (gift.changeOf(e.id)?.holds ?? 0) > 0) used = true;
        if (used) reach(0, false);
        if (done.has(0) || level >= 1) for (let i = 0; i <= level; i++) reach(i, false);
      }

      // The card: once the pop that earned it has been seen, and when the picture is his to look at.
      if (waiting !== null && cardStep === null) {
        if (!hitstop) wait -= dt;
        if (wait <= 0 && playing && !isOpen && !controlsHeld(feature)) {
          showCard(waiting);
          waiting = null;
        }
      }
      tendCard(dt);

      // The page: one key opens it; the same key, or Esc, closes it.
      const keys = input.keysPressed;
      if (isOpen) {
        if (keys.has('Escape') || keys.has(JOURNEY_KEY)) close();
      } else if (keys.has(JOURNEY_KEY) && playing && !controlsHeld(feature) && !typing() && !world.house.builds.aiming) {
        open();
      }
    },
  };
  return feature;
}

export const journeyFeature: FeatureDef = {
  name: 'journey',
  when: (world) => !world.alone,
  create,
};
