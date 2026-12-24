import * as THREE from 'three';
import { hitHero } from '../combat/animalCombat';
import type { Critter } from '../creatures/herd';
import { controlsHeld, drawnWords, happenings, wonders, type Feature, type FeatureDef, type World } from '../features';
import { landHeight } from '../world/land';
import type { Usable } from '../world/level';
import { heldGift } from './gift';
import { makePebble, makeTurnip, PEBBLE, TURNIP } from './giftThings';
import { sizeableCritter, sizeableObject, sizeableUsable, type OwnScale, type Shape, type Sizeable } from './sizeable';
import { solidFor, STEP_OVER, type Solid } from './solid';
import { classRank, COUNT_TOP, HOLD_TOP, REACH_TOP, type Asked, type Size, type SizeClass } from './sizing';

/**
 * The gift of size in play (docs/size-gift.md): what he aims at, the two keys, the marks, the sound, what an
 * overreach does to him, and the things of the world offered to the gift.
 *
 * - **Aim**: the nearest thing that can be sized ahead of him, within `AIM.far` metres. A soft ring lies on
 *   the ground under it: pale when it is within his reach, amber one class past (it will not hold and will
 *   stagger him), red further past (it will refuse).
 * - **Keys**: X makes it one size bigger, Z one size smaller (small, normal, big). On a touch screen, two
 *   buttons that press the same keys (touchControls.ts `KEY_BUTTONS`).
 * - **Offered**: logs, sticks and branches of the level (`level.usables`), slimes and boars (`world.herds`),
 *   and a few pebbles and turnips it lays near home.
 * - **Overreach**: the thing changes for a moment or part of the way (sizing.ts), he is struck a blow that
 *   takes no health (`hitHero`, harm 0: he reels away from the thing), and the gift is gone from him for as
 *   long as he staggers.
 * - **Training** shows as three rows of dots for a few seconds after a use: REACH, HOLD, COUNT.
 * - **Words and sounds**: a drawn word (features.ts `drawnWords`: POP!, PIP!, SNAP!, BZZT) and a sound of its own
 *   (audio.ts `sizeGrow`, `sizeShrink`, `sizeSnap`, `sizeRefuse`) for bigger, smaller, snapping back and refused.
 * - With the game paused, the reader or the book open, or a text box chosen, the keys do nothing and no ring shows.
 *
 * Scripts: `__GAME__.features.sizeGift` (`state()`, `aimed`, `press('grow' | 'shrink')`, `things`).
 */

/** The keys. Z and X were free in input.ts, bakedMoves.ts `TRY_KEYS` and every feature (24 December 2026). */
export const GROW_KEY = 'KeyX';
export const SHRINK_KEY = 'KeyZ';

/** How far ahead he can aim (to the thing's edge), and how far to the side: the cosine of the half angle of what counts as ahead. */
const AIM = { far: 4, ahead: Math.cos((55 * Math.PI) / 180) };
/** The side of a square of the grid that things which stand still are kept by, in metres, and the most such a thing reaches from its middle (a boulder made big: 1.9 m). */
const CELL = 5;
const STILL_REACH = 2.2;
/** Metres from where he starts within which the pebbles and turnips laid there are drawn. */
const LAID_SEEN = 40;
/** Seconds the dots stay after a use, and the last of them in which they fade. */
const HUD = { shown: 3.2, fade: 0.8 };
const RING = { reach: 0xf4f1e4, over: 0xf2b441, refuse: 0xd9523c };

/** What a thing of the level is to the gift, by what it is made of. Its hand point lies `rest` above the ground. */
const USABLE_SHAPES: Record<string, Shape & { ring: number }> = {
  log: { klass: 'hand', mass: 8, radius: 0.33, height: 0.224, rest: 0.112, ring: 0.42, lies: true },
  stick: { klass: 'hand', mass: 1.2, radius: 0.3, height: 0.056, rest: 0.028, ring: 0.3, lies: true },
  branch: { klass: 'hand', mass: 3, radius: 0.5, height: 0.3, rest: 0, ring: 0.5 },
};
/**
 * Creatures that take a size, by the name of their object. (The fish and the bird have not been tried: docs/size-gift.md.)
 * The rabbit is as the boar: drawn at its scale once, and its paws and bounds go by its own `scale` each frame.
 */
const CRITTERS: Record<string, { id: string; strength: number; mass: number; own: OwnScale }> = {
  Slime: { id: 'slime', strength: 1, mass: 30, own: 'all' },
  Boar: { id: 'boar', strength: 4, mass: 90, own: 'steps' },
  'Horned rabbit': { id: 'rabbit', strength: 1.5, mass: 4, own: 'steps' },
};
/** Pebbles and turnips laid near home, in metres from where he starts (east, south). */
const SCATTER: Array<['pebble' | 'turnip', number, number]> = [
  ['pebble', -1.6, 1.4], ['pebble', -2.3, 2.1], ['pebble', -0.6, 2.9], ['pebble', 1.7, 1.9], ['pebble', 2.6, -1.2],
  ['turnip', -1.9, 3.2], ['turnip', 0.8, 3.6], ['turnip', 2.9, 2.6],
];

export interface Aimed {
  id: string;
  klass: SizeClass;
  living: boolean;
  /** Metres from him to its middle. */
  far: number;
  /** Classes past his reach: 0 or less is within it, 1 an overreach, 2 or more refused. */
  past: number;
}

export interface SizeGiftApi {
  /** What the aim has cost so far: things weighed, and how many are offered that roam, stand still, and have a solid part. */
  counts(): { looked: number; roaming: number; still: number; solids: number };
  /** What he aims at now, or null. */
  readonly aimed: Aimed | null;
  /** Ask as the key does: one size bigger or smaller for what is aimed at. The gift's answer, or null when nothing was asked. */
  press(way: 'grow' | 'shrink'): Asked | null;
  /** Every thing offered now: its id, class, size and scale, what it weighs now, and how many blockers it has in the level (0: stepped over). */
  readonly things: Array<{ id: string; klass: SizeClass; living: boolean; size: Size; scale: number; x: number; z: number; mass: number; radius: number; height: number; blockers: number }>;
  /** Aim, training, the last answer, seconds the gift is still gone, whether the dots show, and the classes sized so far. */
  state(): Record<string, unknown>;
  /** The last answer, and how many blows of overreach met him. */
  readonly last: (Asked & { id: string; size: Size }) | null;
}

/**
 * How another part of the game offers a thing of its own to the gift (a thing built small: smallBuild.ts), and takes
 * it back. `ring`: the ring's radius at normal size (0: by the thing's own radius). `at`: where it is on the ground.
 * `here`: it can be aimed at now. `top`: how high over the land it stands (on a bench). `solid`, `yaw`: solid.ts.
 * `before`: asked just before the gift is, with the size wanted: the thing may make ready (a toy hops down from a
 * bench), or say `false`: there is no room for it, the gift is not asked, and he is told by the word and the sound.
 * `still`: it never moves (a tree, a boulder, a bush): it is then looked at by the aim only while he is near it, and
 * the hundreds of its kind cost a frame nothing (a grid of `CELL` metres; docs/size-gift.md, "The cost of the gift unused").
 */
export interface GiftOffers {
  offer(thing: Sizeable, ring: number, at: () => { x: number; z: number }, here?: () => boolean, more?: { solid?: Solid; yaw?: () => number; top?: () => number; before?: (to: Size) => boolean; still?: boolean }): void;
  withdraw(id: string): void;
}
let offers: GiftOffers | null = null;
/** The offers of the game now running; null where the gift is not in play. */
export const giftOffers = (): GiftOffers | null => offers;
let aimedId: string | null = null;
/** The id of the thing he aims at this frame, or null: for a part that draws a mark of its own for its thing (houseGift.ts). */
export const aimedNow = (): string | null => aimedId;

const NEXT: Record<'grow' | 'shrink', Record<Size, Size | null>> = {
  grow: { small: 'normal', normal: 'big', big: null },
  shrink: { big: 'normal', normal: 'small', small: null },
};

function create(world: World) {
  const held = heldGift();
  if (!held) throw new Error('the gift feature must come before sizeGift in featureList.ts');
  const { gift, sizeables } = held;

  /** `solid`: its part in the level's blockers while it stands high enough to be in the way (solid.ts); `yaw`: which way it lies. */
  type Offered = { thing: Sizeable; ring: number; at: () => { x: number; z: number }; here: () => boolean; solid?: Solid; yaw?: () => number; top?: () => number; before?: (to: Size) => boolean };
  const offered = new Map<string, Offered>();
  /** Those that move about or come and go (loose things, creatures, the house, a room): each is looked at by the aim every frame. */
  const roaming = new Map<string, Offered>();
  /** Those that stand still for good (the land), by the square of ground they stand on: only the squares near him are looked at. */
  const squares = new Map<number, Offered[]>();
  const squareOf = (x: number, z: number) => (Math.floor(x / CELL) + 4096) * 8192 + Math.floor(z / CELL) + 4096;
  /** Those with a solid part to keep in the level (solid.ts). */
  const solids: Offered[] = [];
  const offer = (thing: Sizeable, ring: number, at: Offered['at'], here: Offered['here'] = () => true, { still, ...more }: Pick<Offered, 'solid' | 'yaw' | 'top' | 'before'> & { still?: boolean } = {}) => {
    const o: Offered = { thing, ring, at, here, ...more };
    offered.set(sizeables.add(thing).id, o);
    if (still) {
      const p = at();
      const key = squareOf(p.x, p.z);
      const list = squares.get(key);
      if (list) list.push(o);
      else squares.set(key, [o]);
    } else roaming.set(thing.id, o);
    if (o.solid) solids.push(o);
  };
  const withdraw = (id: string) => {
    const o = offered.get(id);
    if (!o) return;
    o.solid?.remove();
    sizeables.remove(id);
    offered.delete(id);
    if (!roaming.delete(id)) {
      const p = o.at();
      const list = squares.get(squareOf(p.x, p.z));
      if (list?.includes(o)) list.splice(list.indexOf(o), 1);
    }
    if (o.solid) solids.splice(solids.indexOf(o), 1);
  };
  offers = { offer: (thing, ring, at, here, more) => void offer(thing, ring, at, here, more), withdraw };
  const _axis = new THREE.Vector3();
  /** Which way a thing's own x lies on the ground, as a turn about the upright. */
  const lieOf = (object: THREE.Object3D) => {
    object.updateWorldMatrix(true, false);
    _axis.set(1, 0, 0).transformDirection(object.matrixWorld);
    return Math.atan2(-_axis.z, _axis.x);
  };

  // ----- Pebbles and turnips near home -----
  const laid = new THREE.Group();
  laid.name = 'Gift_Laid';
  world.scene.add(laid);
  SCATTER.forEach(([kind, dx, dz], i) => {
    const [x, z] = [world.level.spawn.x + dx, world.level.spawn.z + dz];
    const shape = kind === 'pebble' ? PEBBLE : TURNIP;
    const object = kind === 'pebble' ? makePebble() : makeTurnip();
    object.position.set(x, landHeight(x, z) + (shape.rest ?? 0), z);
    object.rotation.y = i * 2.4;
    object.traverse((o) => (o.castShadow = true));
    laid.add(object);
    const thing = sizeableObject(`${kind} ${i + 1}`, object, shape);
    offer(thing, 0.16, () => object.position, undefined, { solid: solidFor(world.level, thing) });
  });

  // ----- Things of the level and creatures, kept in step with what is there -----
  const usables = new Map<Usable, string>();
  const critters = new Map<Critter, string>();
  let made = 0;
  /** (Kept from frame to frame, so that none is made each frame.) */
  const about = new Set<Critter>();
  const lying = new Set<Usable>();
  const sync = () => {
    lying.clear();
    for (const u of world.level.usables) {
      lying.add(u);
      if (usables.has(u) || u.kind !== 'carry' || !u.object) continue;
      const shape = USABLE_SHAPES[u.material ?? 'log'];
      if (!shape) continue; // (the door, the ladder: they lean on the house, and nothing says where they stand)
      const id = `${u.material ?? 'log'} ${++made}`;
      const thing = sizeableUsable(id, u, shape);
      usables.set(u, id);
      // (In his arms the game places it: it is not stood on the ground, and not aimed at.)
      // (Where the level has it, and not its object's place, which is his arms' once he has carried it.)
      offer(thing, shape.ring, () => u, () => !u.taken && u.object!.visible, { solid: solidFor(world.level, thing, shape.lies), yaw: () => lieOf(u.object!) });
    }
    for (const [u, id] of usables) {
      const thing = offered.get(id)?.thing as (Sizeable & { grounded: boolean }) | undefined;
      if (thing) thing.grounded = !u.taken;
      if (!lying.has(u)) {
        withdraw(id);
        usables.delete(u);
      }
    }
    about.clear();
    for (const herd of world.herds) {
      for (const one of herd.list) {
        about.add(one);
        const kind = CRITTERS[one.object.name];
        if (!kind || critters.has(one)) continue;
        const id = `${kind.id} ${++made}`;
        critters.set(one, id);
        offer(sizeableCritter(id, one, { klass: 'creature', ...kind }), 0, () => one.body, () => one.object.visible);
      }
    }
    for (const [one, id] of critters) {
      if (about.has(one)) continue;
      withdraw(id);
      critters.delete(one);
    }
  };

  // ----- The mark: a soft ring on the ground under what he aims at -----
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: RING.reach, transparent: true, opacity: 0, depthWrite: false, fog: true }),
  );
  ring.name = 'Gift_Aim';
  ring.renderOrder = 2;
  ring.visible = false;
  world.scene.add(ring);
  let ringShown = 0;

  // ----- The dots: REACH, HOLD, COUNT, for a few seconds after a use -----
  const dots = document.createElement('div');
  dots.id = 'gift-dots';
  Object.assign(dots.style, { position: 'fixed', left: '50%', bottom: 'calc(18px + env(safe-area-inset-bottom))', transform: 'translateX(-50%)', pointerEvents: 'none', zIndex: '3', opacity: '0', display: 'grid', gap: '5px', justifyItems: 'center' });
  document.body.appendChild(dots);
  const ROWS: Array<{ key: 'reach' | 'hold' | 'count'; from: number; top: number; colour: string }> = [
    { key: 'reach', from: 0, top: REACH_TOP, colour: '#f4f1e4' },
    { key: 'hold', from: 0, top: HOLD_TOP, colour: '#9fd0e8' },
    { key: 'count', from: 1, top: COUNT_TOP, colour: '#f2c46b' },
  ];
  let dotsFor = 0;
  let dotsDrawn = '';
  const drawDots = () => {
    const t = gift.training;
    // (Drawn again only when a dot would change: a twentieth of a level.)
    const key = ROWS.map((r) => Math.round(t[r.key] * 20)).join();
    if (key === dotsDrawn) return;
    dotsDrawn = key;
    dots.innerHTML = ROWS.map((r) => {
      let row = '';
      for (let i = r.from; i < r.top; i++) {
        // A dot is a level gained; the one he is on fills as he trains.
        const fill = Math.min(1, Math.max(0, t[r.key] - i));
        row += `<i style="width:7px;height:7px;border-radius:50%;box-shadow:0 0 0 1px ${r.colour}99;background:linear-gradient(to top, ${r.colour} ${Math.round(fill * 100)}%, transparent ${Math.round(fill * 100)}%)"></i>`;
      }
      return `<div style="display:flex;gap:5px">${row}</div>`;
    }).join('');
  };

  // ----- Aiming -----
  let aimed: Aimed | null = null;
  const aim = (): Aimed | null => {
    const hero = world.hero;
    const face = world.facing();
    const reach = Math.floor(gift.training.reach + 1e-9);
    let best: Aimed | null = null;
    let bestScore = Infinity;
    const weigh = (o: Offered) => {
      looked++;
      if (!o.here()) return;
      const p = o.at();
      const [dx, dz] = [p.x - hero.x, p.z - hero.z];
      const far = Math.hypot(dx, dz);
      const edge = far - o.thing.radius - hero.radius;
      if (edge > AIM.far) return;
      // (Something he stands against is ahead of him whichever way he is turned a little.)
      const ahead = far < 0.05 ? 1 : (dx * face.x + dz * face.y) / far;
      if (ahead < (edge < 0.25 ? 0 : AIM.ahead)) return;
      // Nearest first; a thing off to the side counts as up to 1.5 m further than one straight ahead.
      const score = Math.max(0, edge) + (1 - ahead) * 3.3;
      if (score < bestScore) {
        bestScore = score;
        best = { id: o.thing.id, klass: o.thing.klass, living: o.thing.living, far, past: classRank(o.thing.klass) - reach };
      }
    };
    for (const o of roaming.values()) weigh(o);
    // What stands still: only the squares of ground within his aim. (Until round 3 every tree of the woods was weighed every frame.)
    const out = AIM.far + STILL_REACH + hero.radius;
    const [x0, x1, z0, z1] = [Math.floor((hero.x - out) / CELL), Math.floor((hero.x + out) / CELL), Math.floor((hero.z - out) / CELL), Math.floor((hero.z + out) / CELL)];
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const list = squares.get((ix + 4096) * 8192 + iz + 4096);
        if (list) for (let i = 0; i < list.length; i++) weigh(list[i]);
      }
    }
    return best;
  };
  /** How many things the aim has weighed since the start: for a check of what a frame costs. */
  let looked = 0;

  // ----- Asking -----
  /** Seconds the gift is still gone from him, after an overreach. */
  let lost = 0;
  let last: SizeGiftApi['last'] = null;
  let blows = 0;
  const firsts = new Set<SizeClass>();
  /** Every word and sound of the gift so far, for a check: an agent can neither see nor hear. */
  const told: Array<{ id: string; word: string; sound: string }> = [];
  /** How near he is to a thing, 1 beside it to 0 at 25 m: what happens far off is neither heard nor drawn. */
  const nearTo = (p: { x: number; z: number }) => Math.min(1, Math.max(0, 1.15 - Math.hypot(p.x - world.hero.x, p.z - world.hero.z) / 22));
  const SOUNDS = { grow: 'sizeGrow', shrink: 'sizeShrink', snap: 'sizeSnap', refuse: 'sizeRefuse' } as const;
  /** The drawn word over a thing and the sound with it: `grow`, `shrink`, `snap` (back by itself) or `refuse`. */
  const tell = (o: Offered, kind: keyof typeof SOUNDS) => {
    const p = o.at();
    // (Whoever stands near may have seen it: features.ts `wonders`.)
    wonders.tell({ kind, klass: o.thing.klass, x: p.x, y: landHeight(p.x, p.z) + (o.top?.() ?? 0), z: p.z });
    const near = nearTo(p);
    if (near <= 0) return;
    world.audio[SOUNDS[kind]](near);
    drawnWords.draw(null, { x: p.x, y: landHeight(p.x, p.z) + (o.top?.() ?? 0) + Math.max(0.35, o.thing.height), z: p.z }, kind);
    told.push({ id: o.thing.id, word: kind, sound: SOUNDS[kind] });
    if (told.length > 40) told.shift();
  };
  const press = (way: 'grow' | 'shrink'): Asked | null => {
    if (lost > 0 || !aimed) return null;
    const o = offered.get(aimed.id);
    if (!o) return null;
    const to = NEXT[way][gift.sizeOf(aimed.id)];
    if (!to) return null; // (as big, or as small, as a thing gets)
    if (o.before && !o.before(to)) {
      // No room for it where it is (a toy on a bench with nowhere to hop down to): not asked, and nothing learnt.
      tell(o, 'refuse');
      const no: Asked = { kind: 'refused', holds: 0, stagger: 0, dropped: [] };
      last = { ...no, id: aimed.id, size: to };
      return no;
    }
    const answer = sizeables.ask(aimed.id, to);
    if (!answer) return null;
    last = { ...answer, id: aimed.id, size: to };
    dotsFor = HUD.shown;
    // The word and the sound: bigger, smaller, or refused. (What snaps back by itself says so when it does: `update`.)
    tell(o, answer.kind === 'refused' ? 'refuse' : way);
    for (const id of answer.dropped) {
      const gone = offered.get(id);
      if (gone) tell(gone, 'snap');
    }
    if ((answer.kind === 'done' || answer.kind === 'overreach') && !firsts.has(o.thing.klass)) {
      firsts.add(o.thing.klass);
      happenings.tell({ kind: 'first', what: `sized a ${o.thing.klass}` });
    }
    if (answer.stagger > 0) {
      lost = answer.stagger;
      if (answer.kind === 'overreach' || answer.kind === 'refused') {
        // He reels away from the thing. No health is taken: it is the gift that struck back, not the thing.
        const p = o.at();
        const [dx, dz] = [world.hero.x - p.x, world.hero.z - p.z];
        const far = Math.hypot(dx, dz) || 1;
        const landed = hitHero({ from: 'gift', x: world.hero.x, y: world.hero.y + 1.1, z: world.hero.z, dx: dx / far, dz: dz / far, harm: 0, throws: false, quiet: true });
        if (landed === 'hit') blows++;
      }
    }
    return answer;
  };

  const typing = () => {
    const el = document.activeElement;
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
  };

  const api: SizeGiftApi = {
    counts: () => ({ looked, roaming: roaming.size, still: offered.size - roaming.size, solids: solids.length }),
    get aimed() {
      return aimed;
    },
    press: (way) => {
      aimed = aim();
      return press(way);
    },
    get things() {
      return [...offered].map(([id, o]) => ({ id, klass: o.thing.klass, living: o.thing.living, size: gift.sizeOf(id), scale: o.thing.scale, x: o.at().x, z: o.at().z, mass: o.thing.mass, radius: o.thing.radius, height: o.thing.height, blockers: o.solid?.parts.length ?? 0 }));
    },
    get last() {
      return last;
    },
    state: () => ({
      aimed,
      training: { ...gift.training },
      last,
      lost,
      blows,
      dots: dotsFor > 0,
      ring: ring.visible ? { x: ring.position.x, y: ring.position.y, z: ring.position.z, radius: ring.scale.x, colour: (ring.material as THREE.MeshBasicMaterial).color.getHex() } : null,
      firsts: [...firsts],
      told: told.slice(),
      held: gift.held.map((c) => ({ id: c.id, size: c.size, left: c.left })),
    }),
  };

  const feature: Feature = {
    api,
    hideInMirror: [ring],
    update: ({ dt, playing, hitstop, input }: { dt: number; playing: boolean; hitstop: boolean; input: { keysPressed: ReadonlySet<string> } }) => {
      sync();
      // The pebbles and turnips are drawn only while he is near where they lie: from the cave, 55 m off, their 17 small
      // meshes still cost 34 draws a frame, and took full quality over its budget there (docs/size-gift.md, "Parts of the land").
      laid.visible = Math.hypot(world.hero.x - world.level.spawn.x, world.hero.z - world.level.spawn.z) < LAID_SEEN;
      if (!hitstop) lost = Math.max(0, lost - dt);
      // His to use only in play with the controls his own: not on the title, with the reader or the book open, or
      // while he types. (Paused, no feature is updated at all.)
      const free = playing && !controlsHeld(feature) && !typing();
      aimed = free ? aim() : null;
      aimedId = aimed?.id ?? null;
      if (free) {
        if (input.keysPressed.has(GROW_KEY)) press('grow');
        else if (input.keysPressed.has(SHRINK_KEY)) press('shrink');
      }
      // A thing going back by itself (its hold ran out, or it was past his reach) snaps. (One that made room for another did when it was dropped.)
      for (const e of held.events) {
        if (e.what !== 'back' || e.why !== 'time') continue;
        const o = offered.get(e.id);
        if (o) tell(o, 'snap');
      }

      // What stands high enough is in the way, as wide as it is now (solid.ts).
      for (const s of solids) {
        if (!s.solid) continue;
        // (Low enough to step over, which is every thing nobody has made big: nothing to place, and nothing is asked
        // of the land or of the thing's matrices. So a frame with the gift unused costs a comparison a thing.)
        if (s.thing.height < STEP_OVER) {
          if (s.solid.parts.length > 0) s.solid.update(0, 0, 0, 0, false);
          continue;
        }
        const p = s.at();
        s.solid.update(p.x, p.z, landHeight(p.x, p.z) + (s.top?.() ?? 0), s.yaw?.() ?? 0, s.here());
      }

      // The ring: under the thing, as wide as it is now, fading in and out; dim while the gift is gone from him.
      const o = aimed ? offered.get(aimed.id) : null;
      ringShown = Math.min(1, Math.max(0, ringShown + (o ? dt : -dt) / 0.18));
      if (o && aimed) {
        const p = o.at();
        const r = (o.ring || o.thing.radius * 1.25) * (o.ring ? o.thing.scale : 1) + 0.06;
        ring.position.set(p.x, landHeight(p.x, p.z) + (o.top?.() ?? 0) + 0.035, p.z);
        ring.scale.set(r, 1, r);
        (ring.material as THREE.MeshBasicMaterial).color.setHex(aimed.past <= 0 ? RING.reach : aimed.past === 1 ? RING.over : RING.refuse);
      }
      (ring.material as THREE.MeshBasicMaterial).opacity = ringShown * (lost > 0 ? 0.14 : 0.42);
      ring.visible = ringShown > 0;

      // The dots, while a use is fresh; they follow the training as a hold runs out.
      if (dotsFor > 0) {
        dotsFor = Math.max(0, dotsFor - dt);
        drawDots();
        dots.style.opacity = String(Math.min(1, dotsFor / HUD.fade) * 0.85);
      }
    },
  };
  return feature;
}

export const sizeGiftFeature: FeatureDef = {
  name: 'sizeGift',
  when: (world) => !world.alone,
  create,
};
