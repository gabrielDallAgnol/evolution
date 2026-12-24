import * as THREE from 'three';
import type { Feature, FeatureDef, World } from '../features';
import { landHeight } from '../world/land';
import { heldGift } from './gift';
import { aimedNow, giftOffers } from './sizeGift';
import type { Sizeable } from './sizeable';
import { madeRooms } from './smallBuild';
import { pocketGlow } from './pocketGlow';
import type { Blocker } from '../world/level';
import { classRank, type Change, type Size } from './sizing';

/**
 * A room in his pocket: the sixth step of the gift's journey (docs/size-gift.md, "A room in his pocket").
 *
 * A room here is the furniture he has made and grown (smallBuild.ts) that stands together: two or more pieces within
 * `NEAR` metres of him. Standing among them and facing their middle, he aims at all of them as one thing of the class
 * `room`: a small ring lies at the middle and a wide one round them all. With REACH at that class, **Z** folds them
 * up together into a bundle that rides at his left shoulder (the house rides at his right). Carrying it, a ring lies
 * ahead of him for each piece: pale where they all fit, red where one does not. **X** there sets them down as they
 * stood to one another.
 *
 * As the house, it does not run on HOLD: folded, it stays folded. One class short it shrinks for a moment and snaps
 * back, two short it shudders, and he staggers; under `FROM_REACH` it is not offered. The aim, the keys, the word, the
 * sound, the stagger and the training are sizeGift.ts's.
 *
 * Scripts: `__GAME__.features.roomGift` (`state()`).
 */

const ID = 'room';
/** The REACH from which a room is aimed at (two classes short: it shudders and refuses). */
const FROM_REACH = 4;
/** Pieces within this of him are of the room; at most `MOST` of them, the nearest. */
const NEAR = 3.5;
const MOST = 8;
/**
 * How small the pieces ride (a stool of 43 cm is 12 cm; until round 3 it was 6, and could not be seen), and how near one
 * another beside how they stood.
 */
const TOY = 0.28;
const HUDDLE = 0.11;
/** Seconds of folding up, and of setting down. */
export const ROOM_SECONDS = 0.9;
/** How far before him the nearest edge of the room is laid. */
const AHEAD = 0.9;
const SHOULDER = { side: -0.5, up: 1.42, back: 0.06 };
const COLOUR = { fits: 0xf4f1e4, not: 0xd9523c };

interface Piece {
  id: string;
  root: THREE.Object3D;
  /** Where it stood from the room's middle, how far it reaches, and where it stood. */
  dx: number;
  dz: number;
  radius: number;
  from: THREE.Vector3;
}

function create(world: World) {
  const held = heldGift();
  const offers = giftOffers();
  const rooms = madeRooms();
  if (!held || !offers || !rooms) throw new Error('the gift, sizeGift and smallBuild features must come before roomGift in featureList.ts');
  const { gift } = held;
  const { hero } = world;

  type State = 'standing' | 'folding' | 'folded' | 'growing' | 'shudder';
  let state: State = 'standing';
  let t = 0;
  let k = 1;
  /** The pieces of the room about him now (standing), or the ones folded up. */
  let near: Array<{ id: string; x: number; z: number; radius: number }> = [];
  let pieces: Piece[] = [];
  const middle = { x: 0, z: 0 };
  let spread = 0;
  const target = { x: 0, z: 0 };
  let folds = 0;
  let releases = 0;
  /** Where its middle was when it was folded up: it goes back there if he can no longer set it down (see `update`). */
  const home = { x: 0, z: 0 };
  let cameHome = 0;
  /** The last look round for the room: where he stood, when, and how many grown things there were. */
  const looked = { x: NaN, z: NaN, at: -1, grown: -1 };
  let looks = 0;

  const reach = () => Math.floor(gift.training.reach + 1e-9);
  const look = () => {
    // (Asked every frame he stands free. Short of the REACH, which is nearly all of play, nothing is made.)
    if (reach() < FROM_REACH) {
      if (near.length) near = [];
      looked.grown = -1;
      return;
    }
    // (Nor with fewer than two grown things, which is counted with nothing made; nor while he stands where he stood
    // and the same things stand: the lists below are then made three times a second and not sixty.)
    const grown = rooms.grownCount();
    if (grown < 2) {
      if (near.length) near = [];
      looked.grown = grown;
      return;
    }
    if (grown === looked.grown && Math.abs(hero.x - looked.x) + Math.abs(hero.z - looked.z) < 0.03 && clock - looked.at < 0.3) return;
    Object.assign(looked, { x: hero.x, z: hero.z, at: clock, grown });
    looks++;
    near = [];
    const all = rooms.grown();
    if (all.length < 2) return;
    near = all.filter((p) => Math.hypot(p.x - hero.x, p.z - hero.z) < NEAR).sort((a, b) => Math.hypot(a.x - hero.x, a.z - hero.z) - Math.hypot(b.x - hero.x, b.z - hero.z)).slice(0, MOST);
    if (near.length < 2) return void (near = []);
    middle.x = near.reduce((n, p) => n + p.x, 0) / near.length;
    middle.z = near.reduce((n, p) => n + p.z, 0) / near.length;
    spread = Math.max(...near.map((p) => Math.hypot(p.x - middle.x, p.z - middle.z) + p.radius));
  };
  /** The room's middle, were it set down now: its nearest edge `AHEAD` before him. */
  const ahead = () => {
    const f = world.facing();
    const far = spread + AHEAD + hero.radius;
    return { x: hero.x + f.x * far, z: hero.z + f.y * far };
  };
  const fitsAt = (x: number, z: number) => pieces.every((p) => rooms.roomAt(p.id, x + p.dx, z + p.dz));

  const thing: Sizeable = {
    id: ID,
    object: new THREE.Group(),
    klass: 'room',
    living: false,
    strength: 0,
    get scale() {
      return k;
    },
    get mass() {
      return 40 * k ** 3;
    },
    // (A point to aim at: the middle of the room. Each piece is aimed at by itself from beside it.)
    radius: 0.3,
    height: 1,
    pace: 1,
    tough: 1,
    // (Folded, it is its own: it takes no place among the things he holds, and lets go of none of them.)
    apart: true,
    setScale(to: number) {
      if (to > 0 && Number.isFinite(to)) k = to;
    },
  };
  const here = () => (state === 'folded' ? true : state === 'standing' && near.length >= 2 && hero.y < 0.05);
  const at = () => (state === 'folded' ? ahead() : middle);
  const before = (to: Size): boolean => {
    if (state === 'standing') return to === 'small' && here();
    if (state !== 'folded' || to !== 'big') return false;
    const a = ahead();
    if (!fitsAt(a.x, a.z)) return false;
    Object.assign(target, a);
    return true;
  };
  offers.offer(thing, 0, at, here, { before });

  // ----- The marks: one ring round them all where they stand, and a ring for each where they would go -----
  const material = new THREE.MeshBasicMaterial({ color: COLOUR.fits, transparent: true, opacity: 0, depthWrite: false, fog: true });
  const ringShape = new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2);
  const ring = (name: string) => {
    const mesh = new THREE.Mesh(ringShape, material);
    mesh.name = name;
    mesh.renderOrder = 2;
    mesh.visible = false;
    world.scene.add(mesh);
    return mesh;
  };
  const round = ring('Room_Round');
  const spots = Array.from({ length: MOST }, (_, i) => ring(`Room_Spot_${i}`));
  let shown = 0;

  const shoulder = new THREE.Vector3();
  const rides = new THREE.Vector3();
  const _to = new THREE.Vector3();
  const shoulderNow = (out: THREE.Vector3) => {
    const f = world.facing();
    return out.set(hero.x + f.y * SHOULDER.side - f.x * SHOULDER.back, hero.y + SHOULDER.up, hero.z - f.x * SHOULDER.side - f.y * SHOULDER.back);
  };
  const smooth = (u: number, a: number, b: number) => THREE.MathUtils.smoothstep(u, a, b);
  /** Each piece at a share `u` of the way from where it stands (`ground`, 0) to the bundle at `by` (1). */
  const place = (u: number, ground: (p: Piece) => THREE.Vector3, by: THREE.Vector3) => {
    const s = TOY ** smooth(u, 0, 1);
    for (const p of pieces) {
      p.root.scale.setScalar(s);
      p.root.position.copy(ground(p)).lerp(_to.set(by.x + p.dx * HUDDLE, by.y, by.z + p.dz * HUDDLE), smooth(u, 0.15, 1));
      // (Rising a little on the way, so that they do not go through one another.)
      p.root.position.y += 0.25 * Math.sin(Math.PI * u);
    }
  };
  let clock = 0;
  let seen: Change | null = null;
  const glow = pocketGlow(world.scene, 'Room_Glow', 0xe6f4ff);
  let glowing = 0;
  const _mid = new THREE.Vector3();
  /**
   * While the pieces are on their way down, their places are kept for them: a round thing in the level at each, which
   * eases out any body that would walk in during the 0.9 s (level.ts `moveBody`). Until round 3 room was asked when
   * X was pressed and the furniture stood 0.9 s later, on whoever had come.
   */
  let keptPlaces: Blocker[] = [];
  const keepPlaces = (x: number, z: number) => {
    for (const p of pieces) {
      const [px, pz] = [x + p.dx, z + p.dz];
      const y = landHeight(px, pz);
      keptPlaces.push({ x0: px - p.radius, x1: px + p.radius, z0: pz - p.radius, z1: pz + p.radius, y0: y, y1: y + 0.6, round: p.radius });
    }
    world.level.blockers.push(...keptPlaces);
  };
  const freePlaces = () => {
    for (const b of keptPlaces) {
      const i = world.level.blockers.indexOf(b);
      if (i >= 0) world.level.blockers.splice(i, 1);
    }
    keptPlaces = [];
  };
  const setDownAt = (x: number, z: number) => {
    Object.assign(target, { x, z });
    for (const p of pieces) p.from.set(x + p.dx, landHeight(x + p.dx, z + p.dz) + REST, z + p.dz);
    keepPlaces(x, z);
    state = 'growing';
    t = 0;
  };
  /** The pieces' own heights while the room shudders (asked past his reach). */
  let rest: Array<{ root: THREE.Object3D; y: number }> = [];

  const feature: Feature = {
    hideInMirror: [round, ...spots, glow.sprite],
    update: ({ dt, hitstop }) => {
      clock += dt;
      const step = hitstop ? 0 : dt;
      if (state === 'standing') look();

      const c = gift.changeOf(ID);
      if (c && c !== seen && c.phase === 'out') {
        const whole = !c.overreach && c.holds > 0;
        if (state === 'standing' && whole && c.size === 'small') {
          // Within his reach: every piece is lifted out of the level, and the fold is the room's own from here.
          gift.keep(ID);
          pieces = [];
          for (const p of near) {
            const root = rooms.lift(p.id);
            if (root) pieces.push({ id: p.id, root, dx: p.x - middle.x, dz: p.z - middle.z, radius: p.radius, from: root.position.clone() });
          }
          near = [];
          looked.grown = -1;
          Object.assign(home, middle);
          folds++;
          state = 'folding';
          t = 0;
        } else if (state === 'standing') {
          // Past his reach: they shrink a moment or shudder where they stand, by the gift's own scale.
          rest = [];
          for (const p of near) {
            const root = rooms.object(p.id);
            if (root) rest.push({ root, y: root.position.y });
          }
          state = 'shudder';
        } else if (state === 'folded') {
          gift.keep(ID);
          if (whole && c.size === 'big') setDownAt(target.x, target.z);
        }
        seen = gift.changeOf(ID);
        if (state !== 'shudder') k = 1;
      }

      if (state === 'shudder') {
        for (const r of rest) {
          r.root.scale.setScalar(k);
          r.root.position.y = r.y - REST * (1 - k);
        }
        if (!gift.changeOf(ID)) {
          for (const r of rest) {
            r.root.scale.setScalar(1);
            r.root.position.y = r.y;
          }
          rest = [];
          seen = null;
          k = 1;
          state = 'standing';
        }
      } else if (state === 'folding') {
        t += step;
        const u = Math.min(1, t / ROOM_SECONDS);
        place(u, (p) => p.from, shoulderNow(shoulder));
        if (u >= 1) {
          state = 'folded';
          rides.copy(shoulder);
          spread = Math.max(...pieces.map((p) => Math.hypot(p.dx, p.dz) + p.radius), 0.3);
        }
      } else if (state === 'folded' && reach() < classRank('room')) {
        // Folded up, and he can no longer set it down (what he trained is lost from this browser, or a check lowered
        // it): X would be refused for ever. So it is never lost: it goes back to where it was taken from, by itself.
        cameHome++;
        setDownAt(home.x, home.z);
      } else if (state === 'folded') {
        shoulderNow(shoulder);
        rides.lerp(shoulder, 1 - Math.exp(-12 * dt));
        rides.y += 0.015 * Math.sin(clock * 2.3) * (step > 0 ? 1 : 0);
        place(1, (p) => p.from, rides);
        rides.y = THREE.MathUtils.lerp(rides.y, shoulder.y, 0.5);
      } else if (state === 'growing') {
        t += step;
        const u = Math.min(1, t / ROOM_SECONDS);
        place(1 - u, (p) => p.from, rides);
        if (u >= 1) {
          freePlaces();
          for (const p of pieces) rooms.setDown(p.id, target.x + p.dx, target.z + p.dz);
          pieces = [];
          releases++;
          seen = null;
          world.audio.liftOrDrop(false);
          state = 'standing';
        }
      }

      // The light round the bundle while it rides, so that it reads from the game's own camera.
      glowing = Math.min(1, Math.max(0, glowing + (state === 'folded' ? dt : -dt) / 0.3));
      if (glowing > 0 && pieces.length) {
        _mid.set(0, 0, 0);
        for (const p of pieces) _mid.add(p.root.position);
        _mid.multiplyScalar(1 / pieces.length);
        _mid.y += 0.02;
        glow.set(_mid, Math.max(0.42, spread * HUDDLE * 2 + 0.36), glowing, clock);
      } else glow.set(_mid, 0, 0, clock);

      // The marks, while it is what he aims at.
      const aimed = aimedNow() === ID && (state === 'standing' || state === 'folded');
      shown = Math.min(1, Math.max(0, shown + (aimed ? dt : -dt) / 0.2));
      material.opacity = shown * 0.45;
      if (aimed && state === 'standing') {
        round.position.set(middle.x, landHeight(middle.x, middle.z) + 0.04, middle.z);
        round.scale.set(spread + 0.35, 1, spread + 0.35);
        material.color.setHex(reach() >= 5 ? COLOUR.fits : COLOUR.not);
      } else if (aimed) {
        const a = ahead();
        material.color.setHex(fitsAt(a.x, a.z) ? COLOUR.fits : COLOUR.not);
        pieces.forEach((p, i) => {
          const [x, z] = [a.x + p.dx, a.z + p.dz];
          spots[i].position.set(x, landHeight(x, z) + 0.04, z);
          spots[i].scale.set(p.radius + 0.08, 1, p.radius + 0.08);
        });
      }
      round.visible = shown > 0 && state === 'standing';
      spots.forEach((s, i) => (s.visible = shown > 0 && state === 'folded' && i < pieces.length));
    },
  };
  feature.api = {
    /** Would the folded room fit with its middle here? */
    fits: (x: number, z: number) => fitsAt(x, z),
    state: () => ({
      state,
      near: near.map((p) => p.id),
      pieces: pieces.map((p) => ({ id: p.id, x: p.root.position.x, y: p.root.position.y, z: p.root.position.z, scale: p.root.scale.x })),
      middle: { ...middle },
      spread,
      offered: here(),
      folds,
      releases,
      cameHome,
      looks,
      keptPlaces: keptPlaces.length,
      glow: glow.sprite.visible ? { across: glow.sprite.scale.x, x: glow.sprite.position.x, y: glow.sprite.position.y, z: glow.sprite.position.z } : null,
      ahead: state === 'folded' ? { ...ahead(), ok: fitsAt(ahead().x, ahead().z) } : null,
      marks: { round: round.visible, spots: spots.filter((s) => s.visible).length, colour: material.color.getHex() },
    }),
  };
  return feature;
}

/** How high a made thing's origin is over its foot (smallBuild.ts `REST`). */
const REST = 0.11;

export const roomGiftFeature: FeatureDef = {
  name: 'roomGift',
  when: (world) => !world.alone,
  create,
};
