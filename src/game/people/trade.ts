/**
 * The stall: the peddler's cloth of doll's-house furniture, and the one coin (docs/people.md, "The stall").
 *
 * The owner's idea of 24 December 2026: the shop the hero can use sells very small furniture, a doll's house's worth.
 * To everyone in that world they are toys. He buys one, and with his gift makes it the thing itself. So buying needs
 * no building and no new move, and what he buys is only as much use as his REACH has grown to (docs/size-gift.md).
 *
 * - A board on two crates stands beside the peddler by day, a cloth over it and four toys on it, each with its price over it (coins as a number
 *   beside a drawn coin: nothing else is written).
 * - T (a touch button, shown only at the stall) buys the toy he stands by: it is set on the ground before him as a
 *   toy built small is (gift/smallBuild.ts `layToy`), to carry home and grow.
 * - T with no toy in reach sells the nearest loose thing lying by the cloth (a log, a branch, a stick). A kind sold
 *   for the first time is worth much, and less each time after; a thing made big is another kind and worth more.
 * - The coin count shows for a few seconds when it changes. Coin buys things, never strength.
 *
 * Scripts: `__GAME__.features.trade` (`coins`, `wares()`, `buy(i)`, `sell()`, `give(n)`, `state()`, `forget()`).
 */
import * as THREE from 'three';
import { controlsHeld, drawnWords, happenings, type Feature, type FeatureDef, type World } from '../features';
import { makePart, partTurn, type PlanDef, type PlanId } from '../home/builds';
import { layToy, SMALL_PLANS } from '../gift/smallBuild';
import { SCALE } from '../gift/sizing';
import { landHeight } from '../world/land';
import type { Blocker, Material, Usable } from '../world/level';
import { peddlerNow, POST } from './visitor';

export const TRADE_KEY = 'KeyT';
const STORE = 'spire.coins.v1';
/** What he wakes with: not enough for anything, so the first thing he does at the stall is sell. */
const START_COINS = 2;
/** The cloth: toward the yard from the peddler, its size, and how many toys lie on it. */
const CLOTH = { x: POST.x - 1.25, z: POST.z + 0.15, wide: 1.5, deep: 0.6, slots: 4 };
/** How high the board is that the toys stand on. */
const TABLE = 0.62;
/** How near a toy he must stand to buy it, how near the cloth a thing must lie to be sold, and how near he must be. */
const REACH = { buy: 1.05, lies: 1.9, stands: 2.8 };
/** A toy is back on the cloth this long after it was bought (seconds of play). */
const RESTOCK = 240;
/** What a loose thing is worth at its normal size the first time, in coins. Doors, ladders and things he made are not bought. */
const WORTH: Partial<Record<Material, number>> = { log: 4, half_log: 3, rail: 2, short_rail: 2, branch: 2, stick: 1 };
/** A kind sold again is worth this share of the time before, and never less than one coin. A big thing is this many times a normal one. */
const AGAIN = 0.6;
const BIG_WORTH = 3;
const SMALL_WORTH = 0.5;
const FIRST_WORTH = 2;

interface Kept {
  version: 1;
  coins: number;
  sold: Record<string, number>;
  bought: number;
}

interface Ware {
  plan: PlanDef;
  price: number;
  model: THREE.Group;
  tag: THREE.Sprite;
  x: number;
  z: number;
  /** Seconds until it is back, 0 while it lies there. */
  gone: number;
}

export interface TradeApi {
  readonly coins: number;
  wares(): Array<{ plan: PlanId; price: number; there: boolean; x: number; z: number }>;
  /** Buy the toy in slot `i` as if he stood by it: the id of the toy laid, or why not. */
  buy(i: number): string;
  /** Sell the nearest loose thing by the cloth: what was paid, or 0. */
  sell(): number;
  give(n: number): number;
  state(): { open: boolean; coins: number; sold: Record<string, number>; bought: number; near: string | null; shown: boolean };
  /** Start again with the first coins and nothing sold (a check's, never the player's). */
  forget(): void;
}

const priceOf = (plan: PlanDef) => 3 + plan.parts.length;

function read(): Kept {
  const fresh: Kept = { version: 1, coins: START_COINS, sold: {}, bought: 0 };
  try {
    const kept = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Partial<Kept> | null;
    if (!kept || typeof kept !== 'object' || !Number.isFinite(kept.coins) || (kept.coins as number) < 0) return fresh;
    const sold: Record<string, number> = {};
    if (kept.sold && typeof kept.sold === 'object') for (const [k, n] of Object.entries(kept.sold)) if (Number.isFinite(n) && n > 0) sold[k] = Math.floor(n);
    return { version: 1, coins: Math.floor(kept.coins as number), sold, bought: Number.isFinite(kept.bought) ? Math.max(0, Math.floor(kept.bought as number)) : 0 };
  } catch {
    return fresh;
  }
}

/** A price drawn on a sprite: a coin and a number. */
function priceTag(price: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const c = canvas.getContext('2d')!;
  c.fillStyle = 'rgba(30, 24, 18, 0.62)';
  c.beginPath();
  c.roundRect(4, 8, 120, 48, 24);
  c.fill();
  c.fillStyle = '#f2c14e';
  c.strokeStyle = '#8a5a12';
  c.lineWidth = 4;
  c.beginPath();
  c.arc(36, 32, 15, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = '#fff6dc';
  c.font = 'bold 34px sans-serif';
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillText(String(price), 62, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(0.3, 0.15, 1);
  return sprite;
}

function toyModel(plan: PlanDef): THREE.Group {
  const model = new THREE.Group();
  plan.parts.forEach((part, i) => {
    const piece = makePart(part, 'oak', i);
    piece.traverse((child) => ((child as THREE.Mesh).castShadow = true));
    piece.position.set(...part.at);
    piece.quaternion.copy(partTurn(part));
    model.add(piece);
  });
  model.scale.setScalar(SCALE.small);
  return model;
}

function create(world: World) {
  const { hero, level } = world;
  let kept = read();
  const save = () => {
    try {
      localStorage.setItem(STORE, JSON.stringify(kept));
    } catch {
      // (a browser that keeps nothing: the coins last the session)
    }
  };

  // ----- The cloth and what lies on it -----
  const stall = new THREE.Group();
  stall.name = 'Stall';
  // A board on two crates, with a cloth over it: the toys stand above the grass, where they can be seen.
  const ground = landHeight(CLOTH.x, CLOTH.z);
  const wood = new THREE.MeshLambertMaterial({ color: 0x9a6b3c });
  const board = new THREE.Mesh(new THREE.BoxGeometry(CLOTH.wide, 0.05, CLOTH.deep), wood);
  board.position.set(CLOTH.x, ground + TABLE - 0.03, CLOTH.z);
  board.castShadow = board.receiveShadow = true;
  stall.add(board);
  for (const side of [-1, 1]) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.34, TABLE - 0.055, CLOTH.deep - 0.14), new THREE.MeshLambertMaterial({ color: 0x77502c }));
    crate.position.set(CLOTH.x + side * (CLOTH.wide / 2 - 0.26), ground + (TABLE - 0.055) / 2, CLOTH.z);
    crate.castShadow = true;
    stall.add(crate);
  }
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(CLOTH.wide - 0.16, 0.012, CLOTH.deep + 0.02), new THREE.MeshLambertMaterial({ color: 0x8c3b2e }));
  cloth.position.set(CLOTH.x, ground + TABLE, CLOTH.z);
  cloth.receiveShadow = true;
  for (const side of [-1, 1]) {
    // (the cloth hanging a hand's width over the front and the back edge)
    const fall = new THREE.Mesh(new THREE.BoxGeometry(CLOTH.wide - 0.16, 0.14, 0.012), cloth.material);
    fall.position.set(CLOTH.x, ground + TABLE - 0.07, CLOTH.z + side * (CLOTH.deep / 2 + 0.012));
    stall.add(fall);
  }
  stall.add(cloth);
  // The grass and ferns are cleared from under it and from where he stands to look.
  world.forest.clearGround('stall', (x, z) => Math.abs(x - CLOTH.x) < CLOTH.wide / 2 + 0.7 && Math.abs(z - CLOTH.z) < CLOTH.deep / 2 + 1.1);
  // (The smallest four first: what a beginner can soonest afford. The rest wait for a bigger stall.)
  const plans = [...SMALL_PLANS].sort((a, b) => priceOf(a) - priceOf(b)).slice(0, CLOTH.slots);
  const wares: Ware[] = plans.map((plan, i) => {
    const x = CLOTH.x + ((i + 0.5) / plans.length - 0.5) * (CLOTH.wide - 0.2);
    const z = CLOTH.z;
    const model = toyModel(plan);
    model.position.set(x, cloth.position.y + 0.012, z);
    model.rotation.y = 0.5 + i * 0.7;
    const price = priceOf(plan);
    const tag = priceTag(price);
    tag.position.set(x, cloth.position.y + plan.height * SCALE.small + 0.2, z);
    stall.add(model, tag);
    return { plan, price, model, tag, x, z, gone: 0 };
  });
  level.group.add(stall);
  /** The board stops him while the stall is there. */
  const solid: Blocker = { x0: CLOTH.x - CLOTH.wide / 2, x1: CLOTH.x + CLOTH.wide / 2, z0: CLOTH.z - CLOTH.deep / 2, z1: CLOTH.z + CLOTH.deep / 2, y0: ground, y1: ground + TABLE };
  let stands = false;

  // ----- The coin count, shown for a few seconds when it changes -----
  const purse = document.createElement('div');
  purse.id = 'coin-purse';
  purse.style.cssText =
    'position:fixed;left:50%;top:64px;transform:translateX(-50%);padding:6px 14px 6px 10px;border-radius:20px;background:rgba(30,24,18,.6);color:#fff6dc;font:600 20px system-ui,sans-serif;display:none;align-items:center;gap:8px;pointer-events:none;z-index:30;transition:opacity .4s';
  purse.innerHTML = '<span style="display:inline-block;width:18px;height:18px;border-radius:50%;background:#f2c14e;border:2px solid #8a5a12"></span><span></span>';
  document.body.appendChild(purse);
  let shownFor = 0;
  const show = () => {
    (purse.lastChild as HTMLElement).textContent = String(kept.coins);
    purse.style.display = 'flex';
    purse.style.opacity = '1';
    shownFor = 4;
  };

  // ----- Buying and selling -----
  const open = () => peddlerNow().here;
  const near = (): Ware | null => {
    let best: Ware | null = null;
    let nearest = REACH.buy;
    for (const w of wares) {
      if (w.gone > 0) continue;
      const far = Math.hypot(w.x - hero.x, w.z - hero.z);
      if (far < nearest) [best, nearest] = [w, far];
    }
    return best;
  };
  const sizeName = (u: Usable) => ((u.scale ?? 1) > 1.5 ? 'big' : (u.scale ?? 1) < 0.7 ? 'small' : 'normal');
  const offered = (): Usable | null => {
    if (Math.hypot(CLOTH.x - hero.x, CLOTH.z - hero.z) > REACH.stands) return null;
    let best: Usable | null = null;
    let nearest = REACH.lies;
    for (const u of level.usables) {
      if (u.kind !== 'carry' || u.taken || !u.object || WORTH[u.material ?? 'log'] === undefined) continue;
      const far = Math.hypot(u.x - CLOTH.x, u.z - CLOTH.z);
      if (far < nearest) [best, nearest] = [u, far];
    }
    return best;
  };
  const worth = (u: Usable): { coins: number; kind: string; first: boolean } => {
    const size = sizeName(u);
    const kind = `${u.material ?? 'log'} ${size}`;
    const times = kept.sold[kind] ?? 0;
    const base = (WORTH[u.material ?? 'log'] ?? 1) * (size === 'big' ? BIG_WORTH : size === 'small' ? SMALL_WORTH : 1);
    return { coins: Math.max(1, Math.round(base * (times === 0 ? FIRST_WORTH : AGAIN ** times))), kind, first: times === 0 };
  };
  const over = (x: number, z: number, up: number) => ({ x, y: landHeight(x, z) + up, z });
  const buy = (w: Ware): string => {
    const man = peddlerNow().person;
    if (!open()) return 'closed';
    if (w.gone > 0) return 'gone';
    if (kept.coins < w.price) {
      man?.mark('sweat', 1.4);
      drawnWords.draw(null, over(w.x, w.z, 0.5), 'refuse');
      show();
      return 'too dear';
    }
    const f = world.facing();
    const id = layToy(w.plan.id, hero.x + f.x * 0.7, hero.z + f.y * 0.7, Math.atan2(f.x, f.y));
    if (!id) return 'no toy';
    kept.coins -= w.price;
    kept.bought += 1;
    w.gone = RESTOCK;
    w.model.visible = w.tag.visible = false;
    man?.mark('coin', 1.6);
    if (kept.bought === 1) happenings.tell({ kind: 'first', what: 'bought a toy' });
    save();
    show();
    return id;
  };
  const sell = (): number => {
    if (!open()) return 0;
    const u = offered();
    if (!u) return 0;
    const { coins, kind, first } = worth(u);
    const man = peddlerNow().person;
    kept.sold[kind] = (kept.sold[kind] ?? 0) + 1;
    kept.coins += coins;
    const i = level.usables.indexOf(u);
    if (i >= 0) level.usables.splice(i, 1);
    u.taken = true;
    u.object?.removeFromParent();
    // A thing never seen before, or one grown past all sense, astonishes him; the rest is trade.
    if (first && kind.endsWith('big')) man?.mark('astonish', 3, 1.5);
    else man?.mark(first ? 'startle' : 'coin', 1.6);
    if (first) happenings.tell({ kind: 'first', what: `sold a ${kind}` });
    save();
    show();
    return coins;
  };

  // ----- A ring under the toy he could buy, and the touch button -----
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.19, 28), new THREE.MeshBasicMaterial({ color: 0xf2c14e, transparent: true, opacity: 0.8, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  stall.add(ring);
  let found: HTMLElement | null = null;
  let buttonShown: boolean | null = null;
  const button = () => (found?.isConnected ? found : (found = document.querySelector<HTMLElement>(`#touch-keys [data-code="${TRADE_KEY}"]`)));
  let nearNow: Ware | null = null;
  let canSell = false;

  const api: TradeApi = {
    get coins() {
      return kept.coins;
    },
    wares: () => wares.map((w) => ({ plan: w.plan.id, price: w.price, there: w.gone <= 0, x: w.x, z: w.z })),
    buy: (i) => (wares[i] ? buy(wares[i]) : 'no such toy'),
    sell,
    give: (n) => {
      kept.coins = Math.max(0, kept.coins + Math.floor(n));
      save();
      show();
      return kept.coins;
    },
    state: () => ({ open: open(), coins: kept.coins, sold: { ...kept.sold }, bought: kept.bought, near: nearNow?.plan.id ?? null, shown: shownFor > 0 }),
    forget: () => {
      kept = { version: 1, coins: START_COINS, sold: {}, bought: 0 };
      for (const w of wares) {
        w.gone = 0;
        w.model.visible = w.tag.visible = true;
      }
      save();
    },
  };

  const feature: Feature = {
    api,
    hideInMirror: [stall],
    update: ({ dt, playing, input }) => {
      const isOpen = open();
      stall.visible = isOpen;
      if (isOpen !== stands) {
        stands = isOpen;
        const i = level.blockers.indexOf(solid);
        if (isOpen && i < 0) level.blockers.push(solid);
        else if (!isOpen && i >= 0) level.blockers.splice(i, 1);
      }
      for (const w of wares) {
        if (w.gone > 0 && (w.gone -= dt) <= 0) w.gone = 0;
        w.model.visible = w.tag.visible = w.gone <= 0;
      }
      const free = playing && isOpen && !controlsHeld(feature);
      nearNow = free ? near() : null;
      canSell = free && !nearNow && !!offered();
      ring.visible = !!nearNow;
      if (nearNow) ring.position.set(nearNow.x, cloth.position.y + 0.008, nearNow.z);
      if (free && input.keysPressed.has(TRADE_KEY)) {
        if (nearNow) buy(nearNow);
        else sell();
      }
      if (shownFor > 0 && (shownFor -= dt) <= 0) {
        purse.style.opacity = '0';
        setTimeout(() => shownFor <= 0 && (purse.style.display = 'none'), 450);
      }
      const b = button();
      const want = !!nearNow || canSell;
      if (b && buttonShown !== want) b.style.display = (buttonShown = want) ? '' : 'none';
    },
  };
  return feature;
}

export const tradeFeature: FeatureDef = {
  name: 'trade',
  // (After the visitor in featureList.ts: the stall is the peddler's.)
  when: (world) => !world.alone && !world.modes.has('nopeople'),
  create,
};
