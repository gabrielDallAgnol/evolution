/**
 * The visitor: one person, the peddler, who stands by the track where it leaves the yard (docs/people.md).
 *
 * He is the pilot of a second person in the game (people/person.ts): the hero's own body in another outfit. By day he
 * stands at his post, watches the hero with head and chest when he is near, and steps out of his way. There is no
 * talk and no trade yet.
 *
 * He reacts to the gift, which is what makes the hero special in that world: told of a thing grown or shrunk within
 * his sight (features.ts `wonders`, told by the gift, which does not know him), he startles the first time (a mark !,
 * a flinch, a step back), peers the second (a mark ?, a hand to his brow), and for the house folded up or set down he
 * is astonished (a larger mark, held, and two steps back). When a thing refuses the gift in front of him he winces
 * (a sweat drop). A thing that snaps back by itself is one more wonder to him.
 *
 * Scripts: `__GAME__.features.visitor` (`person`, `state()`, `crowd(n)` for the cost run, `seen`).
 */
import * as THREE from 'three';
import { wonders, type FeatureDef, type Wonder, type World } from '../features';
import { QUALITY } from '../quality';
import { landHeight } from '../world/land';
import { blocked, HOME_X, TRACK, type Body } from '../world/level';
import { CROWD_LOOKS, PEDDLER, Person, type MarkKind } from './person';

/** Where he stands: beside the ruts, where the yard's clear ground ends and the track goes on into the trees. */
export const POST = { x: HOME_X + 13.6, z: TRACK.z + 2.3 };
/** The hours he is there. */
const DAY = { from: 6.5, to: 19.5 };
/** He comes and goes only while the hero is this far off, so that he is never seen to appear. */
const UNSEEN = 38;
/** Nearer than this he watches the hero. */
const NOTICES = 9;
/** Nearer than this he steps out of the way, this far. */
const WAY = { near: 1.25, step: 0.9 };
/** He goes no further from his post than this for the hero's sake, and walks back when left alone this long. */
const LEASH = 3.2;
const BACK_AFTER = 5;
/** How far he sees a thing change, and how far round from where his body faces (nearer than `beside`, he feels it anyhow). */
const SIGHT = { far: 17, round: 2.0, beside: 3.5 };
/** A person takes this long to answer what he sees. */
const REACTS_IN = 0.22;
/** After this long with nothing strange, the next wonder startles him again. */
const FORGETS = 90;
/** Further than this from the hero he is neither moved nor drawn. */
const ASLEEP = 60;
/** Further than this from the hero a person is drawn lightly: no ink line, no shadow cast (a third of the triangles). Nearer in light quality. */
const FULL_WITHIN = 16 * QUALITY.detailReach;
const WIND = new THREE.Vector3(0.6, 0, 0.35);

export interface VisitorApi {
  /** The peddler, once his body has come. */
  readonly person: Person | null;
  /** Whether he is at his post today, where he is, what he does and shows, and what he has seen of the gift. */
  state(): Record<string, unknown>;
  /** Every wonder told since the start, and what he made of it: for a check. */
  readonly seen: Array<{ kind: string; klass: string; far: number; saw: boolean; took: string }>;
  /**
   * Have `n` people in all by the track, for measuring what a crowd costs (scripts/runs/people-cost.js): 0 hides the
   * peddler too, 1 is the game as it is, more stand in rows beside him. Resolves to how many are there.
   */
  crowd(n: number): Promise<number>;
  /** Put him at his post again, calm, as at the start. */
  reset(): void;
}

/** For the stall (trade.ts): whether the peddler is at his post now, and the man himself. */
let peddler: (() => { here: boolean; person: Person | null }) | null = null;
export const peddlerNow = (): { here: boolean; person: Person | null } => peddler?.() ?? { here: false, person: null };

function create(world: World) {
  const { hero, level } = world;
  let person: Person | null = null;
  let here = true;
  peddler = () => ({ here: here && !!person && person.group.visible, person });
  let decided = false;
  /** Wonders he has taken in since he was last calm, and seconds since the last. */
  let wondered = 0;
  let calmFor = 0;
  let pending: { w: Wonder; in: number } | null = null;
  let alone = 0;
  /** Seconds he goes on watching the thing that changed, before the hero has his eyes again. */
  let stares = 0;
  const stare = new THREE.Vector3();
  const seen: VisitorApi['seen'] = [];
  const extras: Person[] = [];
  let hidden = false;
  const size: Body = { x: 0, y: 0, z: 0, vx: 0, vz: 0, radius: 0.22, height: 1.6 };
  const free = (x: number, z: number) => !blocked(level, x, z, landHeight(x, z), size);
  const homeYaw = Math.atan2(level.spawn.x - POST.x, level.spawn.z - POST.z);

  const ready = Person.make(PEDDLER, 7)
    .then((made) => {
      if (!made) return void console.warn('the visitor: the body could not be read, so nobody stands by the track');
      person = made;
      made.place(POST.x, POST.z, homeYaw);
      made.group.name = 'visitor';
      world.scene.add(made.group);
      made.update(0, landHeight);
    })
    .catch((e) => console.error('the visitor could not be made:', e));

  /** A step of `metres` away from a point, tried straight and then to either side; false when he is hemmed in. */
  const stepFrom = (fromX: number, fromZ: number, metres: number, speed: number): boolean => {
    if (!person) return false;
    const away = Math.atan2(person.x - fromX, person.z - fromZ);
    for (const turn of [0, 0.9, -0.9, 1.7, -1.7]) {
      const [dx, dz] = [Math.sin(away + turn), Math.cos(away + turn)];
      const [tx, tz] = [person.x + dx * metres, person.z + dz * metres];
      if (Math.hypot(tx - POST.x, tz - POST.z) > LEASH + metres || !free(tx, tz)) continue;
      person.stepBack(dx, dz, metres, speed);
      return true;
    }
    return false;
  };

  const show = (kind: MarkKind, seconds: number, big = 1) => person?.mark(kind, seconds, big);

  /** What he makes of a thing changed in front of him. */
  const take = (w: Wonder): string => {
    if (!person) return 'not there';
    stare.set(w.x, w.y, w.z);
    calmFor = 0;
    wondered++;
    // The house, folded up or set down: nothing like it has ever been seen.
    if (w.klass === 'house' && (w.kind === 'grow' || w.kind === 'shrink')) {
      show('astonish', 4.5, 1.8);
      person.act('flinch');
      stepFrom(w.x, w.z, 1.3, 1.5);
      stares = 7;
      return 'astonished';
    }
    if (wondered === 1) {
      show('startle', 1.5);
      person.act('flinch');
      stepFrom(w.x, w.z, 0.55, 1.4);
      stares = 3.5;
      return 'startled';
    }
    // The gift refused in front of him, once he knows what it is: he winces for the hero.
    if (w.kind === 'refuse') {
      show('sweat', 1.8);
      stares = 2.5;
      return 'winced';
    }
    show('ask', wondered === 2 ? 2.4 : 1.4);
    if (wondered === 2) person.act('peer');
    stares = wondered === 2 ? 6.5 : 3;
    return wondered === 2 ? 'peered' : 'wondered';
  };

  const stop = wonders.hear((w) => {
    const p = person;
    const far = p ? Math.hypot(w.x - p.x, w.z - p.z) : Infinity;
    const round = p ? Math.abs(Math.atan2(Math.sin(Math.atan2(w.x - p.x, w.z - p.z) - p.yaw), Math.cos(Math.atan2(w.x - p.x, w.z - p.z) - p.yaw))) : 9;
    const saw = !!p && here && p.group.visible && far < SIGHT.far && (round < SIGHT.round || far < SIGHT.beside);
    const entry = { kind: w.kind, klass: w.klass, far: Math.round(far * 100) / 100, saw, took: saw ? 'pending' : 'unseen' };
    seen.push(entry);
    if (seen.length > 60) seen.shift();
    // (One thing at a time: the house outdoes anything he was about to answer.)
    if (saw && (!pending || w.klass === 'house')) pending = { w: { ...w }, in: REACTS_IN };
    else if (saw) entry.took = 'missed';
  });

  const reset = () => {
    wondered = calmFor = alone = stares = 0;
    pending = null;
    seen.length = 0;
    person?.place(POST.x, POST.z, homeYaw);
    person?.watch(null);
  };

  const api: VisitorApi = {
    get person() {
      return person;
    },
    state: () => ({
      here,
      post: POST,
      farFromHero: person ? Math.hypot(hero.x - person.x, hero.z - person.z) : null,
      farFromPost: person ? Math.hypot(POST.x - person.x, POST.z - person.z) : null,
      wondered,
      stares,
      extras: extras.length,
      ...(person?.state() ?? {}),
    }),
    seen,
    crowd: async (n) => {
      hidden = n <= 0;
      while (extras.length > Math.max(0, n - 1)) extras.pop()!.remove();
      for (let i = extras.length; i < n - 1; i++) {
        const one = await Person.make(CROWD_LOOKS[(i + 1) % CROWD_LOOKS.length], 20 + i);
        if (!one) break;
        // (In rows along the track's side, a metre and a quarter apart, all facing the yard.)
        const [col, rank] = [i % 5, Math.floor(i / 5)];
        one.place(POST.x - 1.3 - col * 1.25, POST.z + 0.4 + rank * 1.1, homeYaw);
        world.scene.add(one.group);
        one.update(0, landHeight);
        extras.push(one);
      }
      return (hidden ? 0 : 1) + extras.length;
    },
    reset,
  };
  void stop;

  return {
    ready,
    api,
    update: ({ dt, hitstop }: { dt: number; hitstop: boolean }) => {
      const p = person;
      if (!p || hitstop) return;
      const far = Math.hypot(hero.x - p.x, hero.z - p.z);
      // By day only; he comes and goes while nobody is looking.
      const day = world.daytime.hour >= DAY.from && world.daytime.hour < DAY.to;
      if (day !== here && (far > UNSEEN || !decided)) {
        here = day;
        if (here) reset();
      }
      decided = true;
      const awake = here && far < ASLEEP && !hidden;
      p.group.visible = awake;
      p.detail(far < FULL_WITHIN);
      for (const one of extras) {
        one.group.visible = awake;
        one.detail(Math.hypot(hero.x - one.x, hero.z - one.z) < FULL_WITHIN);
        if (awake) one.update(dt, landHeight, WIND);
      }
      if (!awake) return;

      calmFor += dt;
      if (calmFor > FORGETS) wondered = 0;
      if (pending && (pending.in -= dt) <= 0) {
        const made = take(pending.w);
        const entry = [...seen].reverse().find((s) => s.took === 'pending');
        if (entry) entry.took = made;
        pending = null;
      }

      // What he looks at: the thing that changed, for a while; else the hero when near; else the way he faces.
      stares = Math.max(0, stares - dt);
      if (stares > 0) p.watch(stare);
      else if (far < NOTICES) p.watch(hero);
      else p.watch(null);

      // Out of the hero's way: when he comes close, a step aside from the way he is going, or straight back.
      if (far < WAY.near && !p.moving) {
        const speed = Math.hypot(hero.vx, hero.vz);
        let stepped = false;
        if (speed > 0.4) {
          // (To the side of his path that the peddler is already on.)
          const side = Math.sign((p.x - hero.x) * hero.vz - (p.z - hero.z) * hero.vx) || 1;
          const [sx, sz] = [(side * hero.vz) / speed, (-side * hero.vx) / speed];
          const [tx, tz] = [p.x + sx * WAY.step, p.z + sz * WAY.step];
          if (Math.hypot(tx - POST.x, tz - POST.z) < LEASH + WAY.step && free(tx, tz)) {
            p.stepBack(sx, sz, WAY.step, 1.3);
            stepped = true;
          }
        }
        if (!stepped) stepFrom(hero.x, hero.z, WAY.step, 1.1);
      }
      // Left alone, he walks back to his post and faces the yard again.
      const off = Math.hypot(POST.x - p.x, POST.z - p.z);
      alone = far > 4.5 && off > 0.4 && !p.moving && stares <= 0 ? alone + dt : 0;
      if (alone > BACK_AFTER) {
        p.walkTo(POST);
        alone = 0;
      } else if (!p.moving && off <= 0.4 && far >= NOTICES && stares <= 0) p.face(p.x + Math.sin(homeYaw), p.z + Math.cos(homeYaw));

      p.update(dt, landHeight, WIND, free);
    },
  };
}

/** The peddler by the track. Left out of the checks and labs that want the world quiet, and with `?nopeople`. */
export const visitorFeature: FeatureDef = {
  name: 'visitor',
  when: (world) => !world.alone && !world.modes.has('nopeople'),
  create,
};
