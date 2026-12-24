import './game.css';
import * as THREE from 'three';
import { HairCheck, hairCheckFor } from './labs/hairCheck';
import { BAKED_USES, bakedClip, bakedHold, cutMove, GAME_MOVES, MOVE_CUTS, loadBakedMove, logContact, TRY_KEYS, useSpot, type BakedMove, type UseSpot } from './hero/bakedMoves';
import { blendForHeight, chooseSeat, SEAT_HEIGHTS, sitMoveName, standMoveName, standSpot, type SeatedMove } from './hero/sitting';
import { Slime } from './creatures/slime';
import { ANIM_CLIPS_3D, HeroController3D } from '../engine3d/animator3d';
import { Particles3D, SlashRibbon3D } from '../engine3d/fx3d';
import { GearMount } from '../engine3d/gearMount';
import { createGlbLoader, loadAndToonifyGlb, setFillLight, setGlbRimLight, type ImportedGlbCharacter } from '../engine3d/glbLoader';
import { buildHeroRig3D } from '../engine3d/heroBuilder';
import { fetchAsset, loadStaticGlb, loading } from './assets';
import { HeroAudio, type SurfaceKind } from './sound/audio';
import { named } from './sound/hear';
import { ToolTurn } from './hero/toolTurn';
import { clearOfBody, softFloor } from './hero/bodyShape';
import { Equipment, PLACEHOLDER_TOOLS } from './hero/equipment';
import { eyelids } from './hero/eyelids';
import { GEAR_SETS, type GearTierId } from './hero/gearSets';
import { Input, type InputFrame } from './input';
import { addTouchControls, wantsTouchControls } from './touchControls';
import { addReportButton, PerfReport, perfNote } from './perfReport';
import { madeAheadLog, makeAhead } from './sound/foley';
import { toWarm } from './warmup';
import { QUALITY, FRAMES_PER_SECOND } from './quality';
import { measureMoves, showMoves } from './hero/heroMoves';
import { failed, runVerification, showReport } from './labs/verify';
import { startLab } from './labs/lab';
import { allLoaded, fixChance, seedOf } from './repeatable';
import { startLook } from './labs/look';
import { HeroAnimator, setClipSpeed, type Hand, type HandPoseName, type HoldStyle, type ReachSpec } from './hero/heroAnimator';
import { ownChance } from './hero/bodyLife';
import { Attention } from './hero/attention';
import { Bearing } from './hero/bearing';
import { OWN_ACTS, Restless } from './hero/restless';
import { beat, reportMiss, setReportState } from './errorReport';
import { refitSkeleton } from './hero/bodySkeleton';
import { BODY_GAIT, GAIT_SPEED, loadBodyClips } from './hero/gaitClips';
import { kneesAhead } from './hero/bodyModel';
import { carryPace, DRINK, EAT, effort, eventsBetween, massOf, newPose, planPosture, planReach, poseAt, useSeconds, type Anchors, type InteractionDef, type ReachPlan } from './hero/interaction';
import {
  ACTIONS,
  STANCES,
  TOOLS,
  freeHand,
  locomotionFor,
  postureForHeight,
  reachStandOff,
  resolveClip,
  type ActionId,
  type StanceId,
} from './hero/heroBehaviour';
import { buildLevel, groundHeight, moveBody, blocked, solidBefore, HOUSE, TRACK, type Body, type Usable } from './world/level';
import { addDaylight, setPicture, SUN_OFFSET } from './world/daylight';
import { CAMERA_DISTANCE, CAMERA_FOCUS_HEIGHT, CAMERA_FOV, FollowCamera, START_YAW } from './hero/followCamera';
import { createForest } from './world/forest';
import { happenings, makeFeatures, type Feature, type World } from './features';
import { FEATURES } from './featureList';
import { FXAA } from './picture';
import { WAKE } from './world/outcropPlace';
import { setVictim, type Blow, type Landed } from './combat/animalCombat';
import type { ImpactWordsApi } from './combat/impactWords';
import { depthAt, restHeight, shoreAt, WATER_Y } from './world/land';
import { createWater, wetGround } from './world/water';
import { createWeather } from './world/weather';
import { createDaytime } from './world/daytime';
import { RainMap } from './world/rainMap';
import { markSkin, STUFF, Wetness, type Stuff } from './world/wetness';
import { Chop, CHOP_SECONDS, CONTACT, CUT_EDGE, FREE, STRIKE } from './hero/chop';
import { StrikeAim, type StrikeTarget } from './hero/strikeAim';
import { StrikePlant } from './hero/strikePlant';
import { createHouse, forgetHouse, LADDER, type Site } from './home/house';
import { createBookScreen } from './home/book';
import type { Critter, Herd } from './creatures/herd';
import { createBirds } from './creatures/bird';
import { createBoars } from './creatures/boar';
import { createFish } from './creatures/fish';
import { createFood, type Fruit } from './world/food';
import { createWants } from './creatures/needs';
import { createRabbits, Rabbit } from './creatures/rabbit';
import { createSlimes } from './creatures/slime';
import { PALM_OUT, palmsInMove, shareOf, placesOn, type HandPair } from './hero/logHands';
import { createWoodcutting, makeLog, type WoodHit } from './home/woodcutting';

type Screen = 'title' | 'playing' | 'paused';

// Movement tuning (metres, seconds).
/**
 * How hard the hero can push off, pull up and turn about, in m/s². High enough that a key is
 * answered at once, low enough that a run has some weight: about 0.2 s to full speed or to a stop.
 */
const PUSH = { walk: 15, run: 27 };
const BRAKE = { walk: 13, run: 21 };
const TURN_ABOUT = 34;
/** Fastest the body swings round, in radians a second. */
const TURN_SPEED = 13;
/**
 * How fast a roll carries him: off fast, slower as he goes over, and slowing to a stop past 0.8 of it (OUT), where he is
 * only when nothing is asked of him. It was 6.4 m/s from its first frame to its last, and he skidded 1.02 m after it (now
 * 0.36). Slowed more he skidded less, and his feet slid back under him: the recording's own feet want 5 to 6 m/s as
 * they come down (docs/hero-moves.md).
 */
const ROLL_TOP = 6.6;
/**
 * He gathers that speed over the first tenth of it (0.06 s), from the speed he had (`from`), and makes the ground lost up
 * over the next third, so that a roll goes as far as it did: given all of it in one frame, every part of him at a walk
 * jumped 9 cm.
 */
const ROLL_GATHERS = 0.1;
const ROLL_REPAYS = 0.35;
const rollSpeed = (time01: number, from: number) => {
  const lost = 1 - THREE.MathUtils.smoothstep(time01, 0, ROLL_GATHERS);
  const repaid = ((Math.PI * ROLL_GATHERS) / (4 * ROLL_REPAYS)) * Math.sin(Math.PI * THREE.MathUtils.clamp((time01 - ROLL_GATHERS) / ROLL_REPAYS, 0, 1));
  return ROLL_TOP + (ROLL_TOP - from) * (repaid - lost) - 1.6 * THREE.MathUtils.smoothstep(time01, 0.3, 0.8) - 1.5 * THREE.MathUtils.smoothstep(time01, 0.78, 1);
};
/** Blows miss him for this long from the start of a roll, however long the roll is shown for. */
const ROLL_DODGES = 0.52;
/** When in the roll his shoulders come down on the ground, 0..1. */
const ROLL_LANDS = 0.42;
/**
 * How early he may leave a roll or a stagger for something the player asks for, 0..1 of it: once his feet are under him.
 * They are shown for longer than they hold him (animator3d.ts durations): a roll lets go after 0.52 s, as it always did,
 * and a stagger after 0.32 s for a roll and 0.40 s for anything else. (Out of a roll on the run, tried at 0.94 and at its
 * end: up on his feet by then, they were dragged 104 cm in the quarter second after; at 0.8, 50 cm.)
 */
const OUT = { roll: 0.8, hit: { roll: 0.45, act: 0.55 } };
/** Window (seconds) to remember an action press made just before the current action ends. */
const INPUT_BUFFER_SECONDS = 0.15;

// The camera and its numbers: hero/followCamera.ts.

/** Outfits to choose between (only the base, until outfits are drawn for the body at a person's proportions). */
const OUTFITS = false;

const TOUCH = wantsTouchControls();
const HINT = TOUCH
  ? 'Left thumb moves · Drag right to look · Pinch to zoom'
  : 'Click to look · Wheel to zoom · Move WASD · Run Shift · Use E · Attack J or click · Roll Space · Tool Q · Mute M · Pause Esc';

/** Soft radial ground contact shadow so the hero stays visually anchored even in diffuse light. */
function makeContactShadow(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(12, 14, 18, 0.42)');
  grad.addColorStop(0.6, 'rgba(12, 14, 18, 0.18)');
  grad.addColorStop(1, 'rgba(12, 14, 18, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -2;
  return mesh;
}

/** Start the game; `awake` goes straight into play (from the creation screen), past the title. */
export function startGame(options: { awake?: boolean } = {}): void {
  // The studio's markup shares index.html; the game replaces it on screen.
  document.getElementById('app')?.remove();
  document.getElementById('toast')?.remove();
  document.title = 'The Spire';

  // The hero's file is asked for first, so it comes while the world is being built (docs/loading.md).
  const heroFile = fetchAsset('hero/hero_master.glb');

  const root = document.createElement('div');
  root.id = 'game';
  root.innerHTML = `
    <canvas id="game-canvas"></canvas>
    <div id="game-hud" class="hidden">
      <div id="hud-place"></div>
      <div id="hud-gear"${OUTFITS ? '' : ' hidden'}>
        <div id="hud-gear-label"></div>
        <div id="hud-gear-sub"></div>
        <div id="hud-gear-pills"></div>
      </div>
      <div id="hud-prompt" class="hidden"></div>
      <div id="hud-hint">${HINT}</div>
    </div>
    <div id="title-screen" class="overlay">
      <h1>The Spire</h1>
      <p class="tagline">An old house, and the woods around it.</p>
      <p class="prompt">${TOUCH ? 'Tap to begin' : 'Press Enter'}</p>
      <a class="studio-link" href="?studio">Character studio</a>
    </div>
    <div id="pause-screen" class="overlay hidden">
      <h2>Paused</h2>
      <p class="prompt">${TOUCH ? 'Tap to resume' : 'Esc to resume'}</p>
      <a class="studio-link" href="?studio">Character studio</a>
    </div>`;
  document.body.appendChild(root);

  const canvas = root.querySelector<HTMLCanvasElement>('#game-canvas')!;
  const hud = root.querySelector<HTMLElement>('#game-hud')!;
  const hudPlace = root.querySelector<HTMLElement>('#hud-place')!;
  const hudGearLabel = root.querySelector<HTMLElement>('#hud-gear-label')!;
  const hudGearSub = root.querySelector<HTMLElement>('#hud-gear-sub')!;
  const hudGearPills = root.querySelector<HTMLElement>('#hud-gear-pills')!;
  const hudHint = root.querySelector<HTMLElement>('#hud-hint')!;
  const hudPrompt = root.querySelector<HTMLElement>('#hud-prompt')!;
  const titleScreen = root.querySelector<HTMLElement>('#title-screen')!;
  const pauseScreen = root.querySelector<HTMLElement>('#pause-screen')!;

  // `?hear` names each sound on screen as it is played.
  const audio = new URLSearchParams(location.search).has('hear') ? named(new HeroAudio(), root) : new HeroAudio();
  // (Timed: a phone stalled 3.4 s at the first touch of play, and the browser's sound starting is the first suspect.)
  const unlockAudio = (e: Event) => {
    const from = performance.now();
    audio.unlock();
    const ms = performance.now() - from;
    if (ms > 20 || !audioNoted) perfNote(`sound unlock on ${e.type}: ${Math.round(ms)} ms, ${audio.state()}`);
    audioNoted = true;
  };
  let audioNoted = false;
  // iOS lets sound start only on the end of a touch, not on its start.
  root.addEventListener('touchend', unlockAudio, { passive: true });
  window.addEventListener('keydown', unlockAudio, { passive: true });
  root.addEventListener('pointerdown', unlockAudio, { passive: true });

  // ----- Renderer, scene, light -----
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !FXAA && new URLSearchParams(location.search).get('aa') !== '0', powerPreference: 'high-performance' });
  setPicture(renderer);
  window.addEventListener('beforeunload', () => {
    renderer.forceContextLoss();
    renderer.dispose();
  });

  const scene = new THREE.Scene();
  const sky = new THREE.Color(0x8a93a6);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 60, 520);

  const keyLight = addDaylight(scene);

  // (Far enough for the mountains: see horizon.ts.)
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 16 / 9, 0.1, 7000);

  /** Most pixels drawn per point of the window. Comes down by itself when frames take too long (see `tick`). */
  let sharpness = QUALITY.sharpness;
  const resize = () => {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, sharpness));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  // ----- World -----
  const level = buildLevel({ trials: ['verify', 'lab', 'trials'].some((mode) => new URLSearchParams(location.search).has(mode)) });
  scene.add(level.group);

  /** Seconds of game time, not counting pauses: what scenery and features move by. */
  let sceneryTime = 0;
  const forest = createForest(level);

  // ----- Water and weather (see docs/water.md) -----
  const water = createWater(level);
  // (Light quality draws no mirror: it draws the world a second time. quality.ts)
  if (!QUALITY.mirror) water.parts.mirror.value = 0;
  for (const name of ['Ground', 'Forest_Floor']) wetGround((level.group.getObjectByName(name) as THREE.Mesh).material as THREE.MeshStandardMaterial, name === 'Forest_Floor');
  const modes = new URLSearchParams(location.search);
  const weather = createWeather(
    scene,
    keyLight,
    { touch: (x, z) => water.disturb(x, z, 0.1, 0.007 + Math.random() * 0.008) },
    modes.has('rain') ? 'rain' : ['verify', 'moves', 'lab', 'look', 'fair'].some((mode) => modes.has(mode)) ? 'fair' : 'changing'
  );
  const daytime = createDaytime(scene, keyLight, modes);
  const rainMap = new RainMap(scene, level.group);
  const wetness = new Wetness(rainMap, (x, y, z) => particles.spawnDrip(x, y, z));
  water.hideInMirror.push(...forest.plain, ...weather.hideInMirror);
  water.onMirror = forest.mirrored;

  // What is built is kept between visits. `?fresh` starts from the ruin again; checks neither read nor keep anything.
  const query = new URLSearchParams(location.search);
  // (A new hero is made first, by the creation screen: main.ts.)
  if (query.has('fresh')) forgetHouse();
  const house = createHouse(level, {
    save: !query.has('verify') && !query.has('moves'),
    toolModel: (id) => PLACEHOLDER_TOOLS.find((t) => t.id === id)?.build?.() ?? null,
    onHome: (slot, done) => {
      if (slot.material === 'branch') {
        particles.spawnBits(slot.home, 10, [0x4f6b40, 0x3c5a3c, 0x6b7c44], 'leaf', 0.4);
        audio.liftOrDrop(false);
      } else {
        particles.spawnBits(slot.home, 6, [0xd9b37c, 0xb98d55, 0x6b4c33], 'chip');
        audio.impact('hammer');
        triggerShake(0.06);
      }
      if (!done) return;
      particles.spawnDust(slot.home.x, slot.home.y, slot.home.z, 8, 0.9);
      audio.pickup();
      news = { text: done, time: 5 };
    },
  });
  renderer.localClippingEnabled = true; // how the house gets out of the camera's way
  // A book open in the hands: the only screen for building (docs/house-building.md).
  const book = createBookScreen(root, {
    stock: (material) => house.builds.stock(material),
    made: (plan) => house.builds.made(plan.id),
    onBuild: (plan) => house.builds.startAiming(plan.id),
  });

  // The stump and the log among the things to try.
  void (async () => {
    const [stumpOak, logOak] = await Promise.all([loadStaticGlb('land/stump_oak.glb'), loadStaticGlb('land/log_oak.glb')]);
    const oldStump = level.group.getObjectByName('Test_Stump');
    if (stumpOak && oldStump) {
      oldStump.visible = false;
      const copy = stumpOak.clone();
      copy.position.set(oldStump.position.x, 0, oldStump.position.z);
      level.group.add(copy);
    }
    const testLog = level.usables.find((u) => u.kind === 'carry' && u.object?.name === 'Test_Log');
    // Left alone if the hero already has it in their arms.
    if (logOak && testLog?.object && !testLog.taken) {
      const copy = makeLog(logOak);
      copy.position.set(testLog.x, 0.11, testLog.z);
      level.group.remove(testLog.object);
      level.group.add(copy);
      testLog.object = copy;
    }
  })();

  // ----- Hero -----
  // The built-in rig owns the weapons, shield and slash markers; the pipeline GLB (when present)
  // is the visible body and the gear is mounted on its sockets, exactly as in the studio.
  const hero = buildHeroRig3D();
  hero.weaponMeshes.sword.name = 'held:sword';
  hero.shieldMesh.name = 'shield:arm';
  const slashRibbon = new SlashRibbon3D();
  const particles = new Particles3D();
  toWarm.add(...particles.keepers());
  const contactShadow = makeContactShadow();
  const wood = createWoodcutting(level, forest, {
    chips: (point, count) => particles.spawnBits(point, count, [0xd9b37c, 0xb98d55, 0x6b4c33], 'chip'),
    leaves: (point, count, spread, colors) => particles.spawnBits(point, count, colors, 'leaf', spread),
    thud: (point, weight) => {
      particles.spawnDust(point.x, 0.1, point.z, 10, 1.5 * weight);
      audio.treeFall();
      triggerShake(0.14 * weight);
    },
    crack: () => audio.woodCrack(),
    crush: (a, b, radius) => {
      // Standing where a tree comes down is a mistake made once.
      const [dx, dz] = [b.x - a.x, b.y - a.y];
      const t = THREE.MathUtils.clamp(((body.x - a.x) * dx + (body.z - a.y) * dz) / (dx * dx + dz * dz), 0, 1);
      if (downTime < 0 && Math.hypot(a.x + dx * t - body.x, a.y + dz * t - body.z) < radius + body.radius + 0.1) knockDown();
    },
  });
  // The checks of the hero run without them: they would be in the way, and they do as they please.
  const alone = ['verify', 'moves', 'lab', 'look'].some((mode) => query.has(mode));
  // ----- Food and water, for animals and the hero (see docs/food-and-water.md) -----
  // The fruit stays on the bushes in the animation check and the lab, to eat; it is the animals' wants that are left out.
  const food = alone && !['verify', 'lab'].some((mode) => query.has(mode)) ? null : createFood(level, forest.fruitBushes);
  const wants = food && !alone ? createWants(level, food) : undefined;
  /** An animal's mouth at the water, or on a fruit. `size`: 0 a bird .. 1 a boar. */
  const mouths = (size: number) => {
    return {
      lap: (one: Critter, at: THREE.Vector3) => {
        if (shoreAt(at.x, at.z) < 0.1) water.disturb(at.x, at.z, 0.07 + 0.07 * size, 0.016 + 0.03 * size);
        audio.lap(nearness(one), size);
      },
      bite: (one: Critter & { mouth(): THREE.Vector3 }) => {
        const taken = herds.flatMap(({ herd }) => [herd.needsOf?.(one)]).find((n) => n)?.bite(() => one.mouth());
        if (!taken) return;
        audio.munch(nearness(one), size);
        if (nearness(one) > 0.1) particles.spawnBits(taken.at, 2, [0x6f8f42, 0x8aa050], 'leaf', 0.06);
      },
    };
  };
  const slimes = alone
    ? null
    : createSlimes(level, HOUSE, {
        leap: (slime) => audio.slimeHop(nearness(slime)),
        land: (slime, weight) => {
          audio.slimeLand(weight * nearness(slime));
          if (nearness(slime) > 0.2) particles.spawnDust(slime.body.x, 0, slime.body.z, 2, 0.5 + 0.4 * weight, 0x8d8a62);
        },
        ...mouths(0.5),
      }, wants);
  const rabbits = alone
    ? null
    : createRabbits(level, HOUSE, {
        land: (rabbit, weight) => {
          audio.rabbitLand(weight * nearness(rabbit));
          if (nearness(rabbit) > 0.2 && weight > 0.45) particles.spawnDust(rabbit.body.x, 0, rabbit.body.z, 2, 0.6, 0x8d8a62);
        },
        thump: (rabbit) => audio.rabbitThump(nearness(rabbit)),
        ...mouths(0.3),
      }, wants);
  const boars = alone
    ? null
    : createBoars(level, HOUSE, {
        step: (boar, weight) => {
          audio.boarStep(weight * nearness(boar));
          if (weight > 0.6 && nearness(boar) > 0.1) particles.spawnDust(boar.body.x, 0, boar.body.z, 1, 0.9, 0x8d8a62);
        },
        snort: (boar) => audio.boarSnort(Math.max(nearness(boar), 0.15)),
        skid: (boar) => {
          audio.skid('grass');
          particles.spawnDust(boar.body.x + Math.sin(boar.yaw) * 0.4, 0, boar.body.z + Math.cos(boar.yaw) * 0.4, 9, 1.4, 0x8d8a62);
          if (nearness(boar) > 0.5) triggerShake(0.06);
        },
        ...mouths(1),
      }, wants);
  const fish = alone
    ? null
    : createFish(level, {
        surface: (one, weight) => {
          // Where its nose is: a sip in one spot, or all of it coming down.
          const [x, z] = [one.body.x + Math.sin(one.yaw) * 0.1, one.body.z + Math.cos(one.yaw) * 0.1];
          water.disturb(x, z, 0.08 + 0.1 * weight, 0.03 + 0.09 * weight);
          if (weight > 0.3) particles.spawnSpray(x, WATER_Y, z, Math.round(14 * weight), 0.7 + 0.6 * weight);
          audio.fishSurface(weight, nearness(one));
        },
      });
  const birds = alone
    ? null
    : createBirds(level, HOUSE, {
        // (A song carries: it is heard from far further than a step is.)
        sing: (bird) => audio.birdSong(THREE.MathUtils.clamp(1 - Math.hypot(bird.body.x - body.x, bird.body.z - body.z) / 32, 0, 1), birds!.list.indexOf(bird)),
        flush: (bird) => audio.birdWings(nearness(bird)),
        raining: () => weather.rain > 0.15,
        ...mouths(0),
      }, wants);
  /** Every kind of creature about, and how each takes a blow. */
  /**
   * `hit`: where on each kind of animal a blow is aimed, in shares of its body's radius: how far up from where it
   * stands, and how far out from its middle toward him. (The slime's was seen in play; the rabbit's and the boar's are
   * first guesses.) With the stroke worked out for that point, it gives the ring round the animal that he strikes from.
   */
  const herds: Array<{ herd: Herd; cry: () => void; stuff: Stuff; hit: { up: number; out: number } }> = [];
  if (slimes) herds.push({ herd: slimes as unknown as Herd, cry: () => audio.slimeHurt(), stuff: STUFF.jelly, hit: { up: 1.3, out: 0.5 } });
  if (rabbits) herds.push({ herd: rabbits as unknown as Herd, cry: () => audio.rabbitHurt(), stuff: STUFF.fur, hit: { up: 0.9, out: 0.5 } });
  if (boars) herds.push({ herd: boars as unknown as Herd, cry: () => audio.boarHurt(), stuff: STUFF.fur, hit: { up: 1.2, out: 0.7 } });
  if (fish) herds.push({ herd: fish as unknown as Herd, cry: () => audio.fishSurface(0.5, 1), stuff: STUFF.scales, hit: { up: 0.7, out: 0.5 } });
  if (birds) herds.push({ herd: birds as unknown as Herd, cry: () => audio.birdWings(1), stuff: STUFF.feather, hit: { up: 0.7, out: 0.5 } });
  /** How well the hero hears a creature, 0..1. */
  const nearness = (one: Critter) => THREE.MathUtils.clamp(1 - Math.hypot(one.body.x - body.x, one.body.z - body.z) / 12, 0, 1) ** 1.5;
  const controller = new HeroController3D(hero, slashRibbon, particles);
  controller.ownTrail = false;
  slashRibbon.tint = { tip: new THREE.Color(0xe8eef5), base: new THREE.Color(0x5d7390) };
  controller.equipment = { weapon: 'sword', shield: true, vest: false, cloak: false, hood: false };
  hero.applyEquipment(controller.equipment);
  controller.setState('idle', true, 0.01);
  scene.add(hero.group, hero.clothCape.mesh, slashRibbon.mesh, particles.group, contactShadow);
  hero.skeletonHelper.visible = false;

  const gear = new GearMount(hero);
  let glb: ImportedGlbCharacter | null = null;
  let equipment: Equipment | null = null;
  /** The breeze the hero's hair moves in, metres a second (a light one; it should come from the weather). */
  const HERO_WIND = new THREE.Vector3(0.6, 0, 0.35);
  let animator: HeroAnimator | null = null;
  /** What the hero is carrying in both arms, and the point in front of the chest it rides at. */
  let carried: Usable | null = null;
  /** A young slime in his arms (BAKED_USES), and one keeping still for him to take it. */
  let carriedSlime: Slime | null = null;
  let waitingSlime: Slime | null = null;
  const carriedMaterial = () => (carried ? (carried.material ?? 'log') : null);
  /** Something just finished at the house, told for a few seconds. */
  let news = { text: '', time: 0 };
  let carryAnchor: THREE.Object3D | null = null;
  /** The swing of the axe. */
  let chop: Chop | null = null;
  /** His recorded strikes bent onto what they are aimed at (strikeAim.ts), and a target given by a check (`__GAME__.strikeTarget`). */
  let strikeAim: StrikeAim | null = null;
  let strikeTargetGiven: StrikeTarget | null = null;
  let aimBending = false;
  /** The animal in front of him within `reach`, as something to strike: the point on it and the surface's normal there. */
  const animalTarget = (reach: number, toward: THREE.Vector2): StrikeTarget | null => {
    for (const { herd, hit } of herds) {
      const one = herd.find(body.x, body.z, toward, reach);
      if (one) return strikePoint(one, hit);
    }
    return null;
  };
  /** Where on an animal a blow of his lands (the side of it that faces him, a little from above), and the way out of it there. */
  const strikePoint = (one: Critter, hit: { up: number; out: number }): StrikeTarget => {
    const [dx, dz] = [body.x - one.body.x, body.z - one.body.z];
    const far = Math.hypot(dx, dz) || 1;
    const r = one.body.radius;
    const normal = new THREE.Vector3((dx / far) * 0.82, 0.57, (dz / far) * 0.82);
    return { point: new THREE.Vector3(one.body.x, one.object.position.y + r * hit.up, one.body.z).addScaledVector(normal, r * hit.out), normal };
  };
  /**
   * A dash to where a strike at an animal is made from (the owner, 20 December 2026: "a perfect hit position for every
   * enemy ... a radius around him"). Attack pressed with the axe and an animal ahead within DASH_RANGE: the stroke is
   * worked out for the point on it (chop.ts `perfectStand`), which gives the one place on the ring round the animal,
   * on the side he is coming from, where the edge lands with nothing left for the arm to make up. He is carried there
   * at DASH_SPEED, turned to it, and the strike begins as he arrives.
   */
  const DASH_RANGE = 2.6;
  const DASH_SPEED = 9;
  /**
   * With bare hands he goes to it inside the blow: a lunge while the fist is drawn back, no dash before it. His fists
   * reach what is 0.95 m before him, and at an animal a little further he struck the air over it (64 cm short from 1.2 m).
   * (A dash first, as with the axe, was tried: some frames of a run between standing and the blow, and the hand 30 cm in one.)
   */
  const LUNGE_RANGE = 1.9;
  /** How far before the point he strikes he stands (m), and how fast he goes there at most (m/s). */
  const LUNGE_STAND = 0.5;
  const LUNGE_SPEED = 8;
  let strikeDash: { to: THREE.Vector2; face: THREE.Vector2; left: number } | null = null;
  let dashed = false;
  /** The place in the combo of the strike a dash is for. */
  let dashCombo: number | null = null;
  const _dashWay = new THREE.Vector2();
  /** Begin a dash for a strike, if there is an animal to dash to and he is not already where it is struck from. */
  const beginDash = (toward: THREE.Vector2, step: number): boolean => {
    if (dashed || !chop || !animator || !strikeAim || equipment?.held !== 'axe' || !AIM_STRIKES || strikeTargetGiven) return false;
    const target = animalTarget(DASH_RANGE, toward);
    if (!target) return false;
    const face = new THREE.Vector2(-target.normal.x, -target.normal.z).normalize();
    const yaw = Math.atan2(face.x, face.y);
    // A recorded strike (one tried with `?strike=`, or his own when they are bent, `?aim=bend`): from where its own
    // edge comes over the point. A stroke generated for the target: from where that stroke puts it.
    const tried = triedReady(step);
    const stand = tried || AIM_BENDS ? strikeAim.perfectStand(`attack${step + 1}`, tried ? tried.contact : SWING_CONTACT, target.point, yaw, controller.pos, heroYaw) : chop.perfectStand(target.point, target.normal, controller.pos, yaw, step);
    if (!stand) return false;
    if (Math.hypot(stand.x - body.x, stand.y - body.z) < 0.1) return false;
    strikeDash = { to: stand, face, left: 0.4 };
    dashCombo = step;
    bufAttack = Math.max(bufAttack, 0.5);
    return true;
  };
  /** The swing now is a stroke made for a target (chop.ts `beginAimed`), and a press made during it waits for it. */
  let aimedSwing = false;
  /** Struck at with his bare hands: the point on the animal his fist goes to (null: nothing there, or a thing in his hand). */
  let punchAt: THREE.Vector3 | null = null;
  const _fist = new THREE.Vector3();
  /**
   * What the player last asked for while he could not do it yet: another strike, or a roll. One press asks for one act,
   * the last press wins, and it is kept until he can (through a strike, a roll, a stagger, the freeze of a blow, and, a
   * roll only, lying on the ground), then spent. Only a press in the last 0.15 s used to count anywhere but in a strike,
   * and none at all in a freeze: hit, a player hammering Space got nothing (docs/hero-moves.md, "One press, one act").
   */
  let asked: 'attack' | 'roll' | null = null;
  /** When in the strike now on the next thing may begin (0..1): another strike, a roll, a walk asked for during it. */
  let swingFreeNow = 0.45;
  /** A way to move was asked for last frame, and one was newly asked for during the strike now on. */
  let moveWanted = false;
  let moveTapped = false;
  /** His feet through a recorded strike at nothing (hero/strikePlant.ts). */
  const strikePlant = new StrikePlant((x, z) => groundUnderHero(x, z));
  const plantedFeet = (dt: number) => {
    if (animator && controller.state === 'attack' && !chopSwing && !swing?.at && !triedStrikes[controller.comboStep % 3]) return strikePlant.hold(animator, dt, controller.pos, controller.vel, heroYaw);
    return strikePlant.release();
  };
  const _aimStands = new THREE.Vector3();
  /** `?aim=0`: his strikes as recorded, aimed at nothing. */
  const AIM_STRIKES = new URLSearchParams(location.search).get('aim') !== '0';
  /** `?aim=bend`: an aimed strike is his recorded strike bent onto the target (strikeAim.ts), as first built; otherwise it is generated for the target (chop.ts `beginAimed`). */
  const AIM_BENDS = new URLSearchParams(location.search).get('aim') === 'bend';
  /** Where a load rides when one hand is needed for climbing: on the right shoulder. */
  let shoulderAnchor: THREE.Object3D | null = null;
  /** The built-in sword and its slash trail show only while the sword is the tool in hand. */
  const holdTool = (id: string | null) => {
    slashRibbon.clear();
    equipment?.hold(id);
    controller.equipment.weapon = id === 'sword' || !equipment ? 'sword' : 'none';
    // The shield goes on the arm with a tool that uses it, and back on the back otherwise.
    const shieldOnArm = !equipment || equipment.usesShield(id);
    controller.equipment.shield = shieldOnArm;
    equipment?.setShieldStowed(!shieldOnArm);
    hero.applyEquipment(controller.equipment);
    // What rides on each arm is kept out of the body, and its weight steadies the arm.
    animator?.setRider('right', equipment?.heldObject() ?? null);
    animator?.setRider('left', shieldOnArm && equipment ? hero.shieldMesh : null, false);
    animator?.setLoad('right', equipment?.heldMass ?? 0);
    animator?.setLoad('left', shieldOnArm && equipment ? SHIELD_MASS : 0);
  };
  const SHIELD_MASS = 2.2;
  /** When in a change the shield sets off and arrives (0..1 of the change): taking the sword, and putting it away. */
  const SHIELD_WAY = { draw: [0.4, 0.94], stow: [0, 0.62] } as const;
  /** How much wider than a straight line the shield swings round the body at the middle of its way, in metres. */
  const SHIELD_SWING = 0.2;
  /** True while the shield is travelling between the back and the arm; how far along (0 back .. 1 arm), or null at rest. */
  let shieldOnWay = false;
  let shieldWay: number | null = null;
  /** How far the shield's place on the arm is taken from the arm as it is now (1) and not as it last rested (0). */
  let shieldLive = 0;
  /** Where the shield sat on the arm, in the torso's own space, the last time the arm held it at rest. */
  const guardPlace = new THREE.Vector3(0.24, 1.0, 0.24);
  const guardTurn = new THREE.Quaternion();
  const shieldPlace = new THREE.Vector3();
  const shieldTurn = new THREE.Quaternion();
  const _hung = { p: new THREE.Vector3(), q: new THREE.Quaternion(), tq: new THREE.Quaternion() };
  const _onArm = { p: new THREE.Vector3(), q: new THREE.Quaternion(), tq: new THREE.Quaternion() };
  const _unused = new THREE.Vector3();
  const _face = new THREE.Vector3();
  const _unused2 = new THREE.Vector3();
  const shieldTurnWorld = new THREE.Quaternion();
  /** Put the shield on the arm, on the back, or on its way between them. */
  const shieldAt = (where: 'arm' | 'back' | 'way') => {
    if (!equipment) return;
    shieldOnWay = where === 'way';
    if (!shieldOnWay) {
      shieldWay = null;
      equipment.shieldInTransit(null);
    }
    controller.equipment.shield = where === 'arm';
    equipment.setShieldStowed(where === 'back');
    hero.applyEquipment(controller.equipment);
    animator?.setRider('left', where === 'arm' ? hero.shieldMesh : null, false);
    animator?.setLoad('left', where === 'back' ? 0 : SHIELD_MASS);
  };
  /**
   * Where the shield is, `sigma` of the way from hanging on the back (0) to sitting on the
   * arm (1), in the torso's own space: it goes round the upright line through the body, by
   * the left side, swinging wide in the middle, and turns from facing back to facing front as
   * it goes. Also gives where its leading rim is, for the hand that goes with it.
   */
  const shieldArc = (sigma: number, live: number, place: THREE.Vector3, turn: THREE.Quaternion, rim: THREE.Vector3) => {
    const back = equipment?.shieldOnBack;
    if (!back || !animator) return;
    back.updateWorldMatrix(true, false);
    hero.shieldMesh.updateWorldMatrix(true, false);
    back.matrixWorld.decompose(_hung.p, _hung.q, _unused);
    hero.shieldMesh.matrixWorld.decompose(_onArm.p, _onArm.q, _unused);
    animator.worldToTorso(_hung.p, _hung.p);
    animator.worldToTorso(_onArm.p, _onArm.p);
    animator.worldToTorsoQuaternion(_hung.q, _hung.tq);
    animator.worldToTorsoQuaternion(_onArm.q, _onArm.tq);
    // Where the shield sits on the arm is taken from when the arm was last holding it at rest,
    // not from the arm as it is now: now, the arm is following the shield's rim, and a shield
    // that goes to where the arm is while the arm goes to where the shield is never settles.
    // Only once the hand has let go (`live` rising to 1) does the arm itself take over.
    _onArm.p.lerpVectors(guardPlace, _onArm.p, live);
    _onArm.tq.copy(guardTurn).slerp(_onArm.tq, live);
    // Round the upright line: the back is half a turn from the front, reached by the left.
    let fromAngle = Math.atan2(_hung.p.x, _hung.p.z);
    if (fromAngle < 0) fromAngle += Math.PI * 2;
    const toAngle = Math.atan2(_onArm.p.x, _onArm.p.z);
    const angle = THREE.MathUtils.lerp(fromAngle, toAngle, sigma);
    const out = THREE.MathUtils.lerp(Math.hypot(_hung.p.x, _hung.p.z), Math.hypot(_onArm.p.x, _onArm.p.z), sigma) + SHIELD_SWING * Math.sin(Math.PI * sigma);
    // A little lower in the middle of its way, so its top edge passes under the hair.
    place.set(Math.sin(angle) * out, THREE.MathUtils.lerp(_hung.p.y, _onArm.p.y, sigma) - 0.06 * Math.sin(Math.PI * sigma), Math.cos(angle) * out);
    turn.copy(_hung.tq).slerp(_onArm.tq, sigma);
    // The leading rim: the very edge toward the front, where the hand closes on it. (Further in
    // would put the hand under a shield that lies against the back.)
    _face.set(0, 0, 1).applyQuaternion(turn);
    rim.set(-_face.z, 0, _face.x).normalize().multiplyScalar(equipment!.shieldRadius - 0.02).add(place);
  };
  /** What the hero sets out with. Everything carried hangs on the body in plain sight, so the list is short. */
  // For now that is nothing: the axe is found, and the sword and shield wait until there is something to fight.
  // `?armed` hands it all over, and `?verify&armed` checks it too; `?verify` alone leaves sword and shield out.
  const STARTING_TOOLS = query.has('armed') ? ['sword', 'axe'] : query.has('verify') ? ['axe'] : [...house.tools];
  /**
   * How fast a swing plays for a tool of this weight, against the recorded speed. The clips
   * were recorded with the sword (1.3 kg): a pick of nearly twice that takes about a third longer.
   */
  /** How long the recorded swing is taken to last at full speed (see ANIM_CLIPS_3D). */
  const ATTACK_SECONDS = 0.46;
  /** `?strike=`: the strikes tried in place of attack1..3: each one's length, and its blow and when the next may begin (0..1). */
  const triedStrikes: ({ seconds: number; contact: number; free: number; move?: BakedMove; found?: boolean } | undefined)[] = [];
  /**
   * The tried strikes are his only with a weapon in his hand (the owner, 21 December 2026: "I should only see that
   * animation when using a weapon"). Both sets of clips are kept, and whenever what he holds changes (or a clip
   * arrives) the right one is given to the animator under the names attack1..3: the tried set with the axe, his own
   * with empty hands. `triedStrikes` is the tried set only while it is the one on, so everything that asks it (the
   * strike's length, its blow, the dash, the combo of two) follows.
   */
  const triedAll: typeof triedStrikes = [];
  const triedClips: (THREE.AnimationClip | undefined)[] = [];
  const ownStrikeClips: (THREE.AnimationClip | undefined)[] = [];
  let strikeSetOn: boolean | null = null;
  const strikeSet = () => {
    if (!animator || controller.state === 'attack') return;
    const armed = equipment?.held === 'axe' && triedClips.some((c) => c);
    if (armed === strikeSetOn) return;
    strikeSetOn = armed;
    for (let n = 0; n < 3; n++) {
      const clip = armed ? triedClips[n] : ownStrikeClips[n];
      if (clip) animator.addClip(clip);
      triedStrikes[n] = armed ? triedAll[n] : undefined;
    }
    animator.strikeAsMade = armed;
  };
  /**
   * A strike tried with `?strike=`, made ready to be aimed: its recording given to the aiming, and its blow moved from
   * where the converter marked it (the end of the hand's last burst of turning: for a slash, the end of the swing, the
   * edge over his shoulder) to when its edge is furthest ahead of him in the third of a second before that. Done at
   * its first use, when the axe is in his hand (the edge's path cannot be worked out without it).
   */
  const triedReady = (step: number) => {
    const tried = triedStrikes[step];
    if (!tried || !tried.move || !strikeAim || equipment?.held !== 'axe') return tried;
    const clip = `attack${step + 1}`;
    if (!strikeAim.has(clip)) strikeAim.setMove(clip, tried.move);
    if (!tried.found) {
      const at = strikeAim.furthestAhead(clip, Math.max(0.02, tried.contact - 0.33 / tried.seconds), tried.contact, controller.pos, heroYaw);
      if (at !== null) {
        tried.free = Math.max(at + 0.12, tried.free - (tried.contact - at));
        tried.contact = at;
        tried.found = true;
      }
    }
    return tried;
  };
  const swingRate = (kilograms: number) => THREE.MathUtils.clamp(1 / (0.62 + 0.29 * kilograms), 0.6, 1.08);
  /** How close the wrist must come to where it was sent for the hand to take or leave something, in metres. */
  const ARRIVE = 0.07;
  /** Every take and put-away, and how far off the hand was: for the animation check. */
  const takes: Array<{ what: string; cm: number; ok: boolean }> = [];
  const _wrist = new THREE.Vector3();
  /** True when a hand has come to a point in the world, near enough to take what is there. */
  /** How far a hand (or a point of it) is from a point in the world, in metres. */
  const offBy = (hand: Hand, target: THREE.Vector3, at: THREE.Vector3 | null = null) => animator?.handPoint(hand, at, _wrist)?.distanceTo(target) ?? 0;
  const arrived = (what: string, hand: Hand, target: THREE.Vector3, tolerance = ARRIVE, at: THREE.Vector3 | null = null) => {
    if (!animator) return true;
    const off = offBy(hand, target, at);
    takes.push({ what, cm: off * 100, ok: off <= tolerance });
    if (takes.length > 400) takes.shift();
    return off <= tolerance;
  };
  // Active progression gear set (0 = Base, 1..4 = Scavenger, Woodsman, Spire Iron, Relic Warden).
  let gearSetIndex = 0;
  const syncGearHud = () => {
    const set = GEAR_SETS[gearSetIndex];
    hudGearLabel.textContent = set.tier === 0 ? set.name : `Tier ${set.tier} · ${set.name}`;
    hudGearSub.textContent = set.subtitle;
    hudGearPills.querySelectorAll<HTMLButtonElement>('.gear-pill').forEach((btn, idx) => {
      btn.classList.toggle('active', idx === gearSetIndex);
    });
  };
  /** Gear changes still loading. */
  let gearChanging = 0;
  const selectGearSet = (indexOrId: number | GearTierId) => {
    const idx =
      typeof indexOrId === 'number'
        ? ((indexOrId % GEAR_SETS.length) + GEAR_SETS.length) % GEAR_SETS.length
        : GEAR_SETS.findIndex((g) => g.id === indexOrId);
    if (idx < 0) return;
    gearSetIndex = idx;
    const set = GEAR_SETS[idx];
    if (equipment) {
      const gear = equipment;
      gearChanging++;
      // A tier that has a body of its own may have to load it first; the look changes when it is here.
      void gear.applyGearSet(set).then((applied) => {
        gearChanging--;
        if (!applied) return;
        // Another body is another shape: measure it, and tell the arms what now hangs where.
        animator?.remeasureBody();
        // (Short sleeves. An outfit with gloves or a hood will want its own list.)
        if (glb) markSkin(glb.root, /Head|Neck|ForeArm|Hand/);
        animator?.setObstacles(gear.obstacles());
        holdTool(gear.held);
      });
    }
    syncGearHud();
  };
  GEAR_SETS.forEach((set, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gear-pill';
    btn.textContent = set.tier === 0 ? '1 Base' : `${idx + 1} T${set.tier}`;
    btn.title = `${set.name} — ${set.subtitle}`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      selectGearSet(idx);
      audio.toolEquip('sword', true);
    });
    hudGearPills.appendChild(btn);
  });
  syncGearHud();
  /**
   * Changing tools is two reaches: to where the tool in hand hangs, to put it away, then to
   * where the next one hangs, to take it. The hand travels round the body, not through it, the
   * chest turns to help, and a tool that comes with a shield has the left hand fetch or stow
   * the shield at the same moment. The legs are not involved, so the hero can keep walking.
   */
  interface ToolSwitch {
    from: string | null;
    to: string | null;
    phase: 'stow' | 'draw';
    time: number;
    /** How long this phase takes, set when it begins (0 until then). */
    seconds: number;
    /** How many of this phase's swap moments have happened. */
    step: number;
    /** Where each hand was when the reach began, in the torso's own space. */
    start: { left: THREE.Vector3; right: THREE.Vector3 } | null;
    /** Where the left hand was when it took or let go of the tool, in the torso's own space. */
    grabbedAt: THREE.Vector3;
    /** The hand did not get there: nothing changes hands, and the change ends when the hand is back. */
    failed: boolean;
    /** How long the hand has waited at the tool for the moving body to bring it into reach, in seconds. */
    waited: number;
    /** Whether the tool's place is behind the hero (so the chest turns to help), settled when the reach begins. */
    behind: boolean | null;
  }
  /** Longest a hand waits at a tool that is just out of reach before giving up. */
  const SWITCH_WAIT = 0.3;
  let toolSwitch: ToolSwitch | null = null;
  const SWITCH_REACH_SECONDS = 0.5;
  /** How wide of the body a hand travels in a tool change, in body-thicknesses. */
  const SWITCH_MARGIN = 1.35;
  /** To a place at the hip the hand closes in over this share of the way: over the last fifth, it came in 7 cm in a frame. */
  const SWITCH_CLOSING_LOW = 0.42;
  /** Closest the wrist comes to its own shoulder joint while travelling, in metres. */
  const SHOULDER_GAP = 0.28;
  const _setOff = new THREE.Vector3();
  const _lowAt = new THREE.Vector3();
  /** A place to hang things lower than this, in the torso's space, is at the hip (see \`send\`). */
  const LOW_HANG = 0.95;
  /** Room kept round the hero's head by a hand carrying a tool to where it hangs, more than an empty hand needs. */
  const TOOL_HEAD_ROOM = 0.12;
  const _shoulder = new THREE.Vector3();
  /** A tool that passes between the hands takes longer. */
  const HAND_OVER_SECONDS = 1.0;
  /** Where the hands meet in front of the chest, in the torso's own space: the left's wrist and the right's. */
  const HAND_OVER_POINT = new THREE.Vector3(0.18, 1.04, 0.42);
  const HAND_OVER_POINT_RIGHT = new THREE.Vector3(-0.14, 0.99, 0.42);

  const NO_CLEAR = new URLSearchParams(location.search).has('noclear');
  /** How far from a log's middle a recorded lift is taken from (see `use`). */
  /** `?oldposture`: the squat and bend by a slope on height, as before 15 December 2026, to set beside the planned one. */
  const OLD_POSTURE = new URLSearchParams(location.search).has('oldposture');
  /** How far out past the ends of a thing the hands go, at the most, on their way down to lift it, in metres. */
  const LIFT_HANDS_WIDE = Number(new URLSearchParams(location.search).get('wide') ?? 0.24);
  /** With `?clips`, settles when the recorded clips are converted and added. */
  // Hide the built-in procedural fallback while hero_master.glb downloads so the player never flashes.
  hero.group.visible = false;
  hero.clothCape.mesh.visible = false;
  let seatHasBone: ((bone: string) => boolean) | null = null;
  const seatSits: Array<{ height: number; move: SeatedMove }> = [];
  const seatStands: Array<{ height: number; move: SeatedMove }> = [];

  void (async () => {
    const buffer = await heroFile;
    if (!buffer) {
      // No shipped hero: fall back to the built-in procedural rig.
      hero.group.visible = true;
      hero.applyEquipment(controller.equipment);
      return;
    }
    try {
      const loaded = await loadAndToonifyGlb(new File([buffer], 'hero_master.glb'));
      if (!loaded.hasPipelineClips) {
        loaded.dispose();
        hero.group.visible = true;
        hero.applyEquipment(controller.equipment);
        return;
      }
      // A body of other proportions (`?body=`) moves the skeleton's joints to its own, before anything measures them.
      const refit = await refitSkeleton(loaded);
      if (refit) console.info(`skeleton refitted to ${refit.body}: ${refit.moved} joints moved, hips ${refit.hips.toFixed(3)}x as high, legs ${refit.legs.toFixed(3)}x as long`);
      scene.add(loaded.root);
      gear.mount(loaded);
      hero.group.visible = false;
      hero.clothCape.mesh.visible = false;
      glb = loaded;
      setGlbRimLight(glb.root, 0xffe9c8, 0.18); // warm, as under an open sky
      animator = new HeroAnimator(loaded);
      // `?noclear` turns keeping clear off, to see what the clips and reaches do by themselves.
      if (NO_CLEAR) animator.keepClearOfBody = false;
      // A calm standing pose made in code; a recorded `idle_calm` in the hero's file replaces it.
      animator.addClip(animator.makeStandClip('stand'));
      // A body with its own walk and run (made in Mixamo on it, tools/blender/body_clips.py) has them in place of the
      // baked ones.
      {
        const made = animator;
        await loadBodyClips(buffer, (clip) => made.addClip(clip), made.clipNamed('stand'))
          .then((list) => list && console.info('walk and run of this body:\n' + list.map((g) => `${g.name} ${g.source}: ${g.seconds.toFixed(2)} s a stride, ${g.speed.toFixed(2)} m/s, gap ${g.gap.toFixed(2)}`).join('\n')))
          .catch((e) => console.error('body clips failed:', e));
      }
      const triedGait = new Set<string>();
      // `?stand=idle upright`: another baked move in place of his standing, to try a posture (scripts/motion/upright-idle.mjs).
      {
        const made = animator;
        const stand = new URLSearchParams(location.search).get('stand');
        const has = (bone: string) => !!loaded.root.getObjectByName(bone);
        if (stand)
          await loadBakedMove(stand).then((move) => {
            if (!move) return console.warn(`?stand=${stand}: not found`);
            made.addClip(bakedClip(move, 'stand', has));
            triedGait.add('stand');
          });
      }
      // `?gait=genshin`: a walk and run of another character put on his body, in place of his own, to try them in
      // play (moves/<body>/genshin_walk.json and genshin_run.json, made by scripts/motion/pose-rows-to-move.mjs and
      // kept out of git: docs/genshin-reference.md). A test only.
      {
        const made = animator;
        const tried = new URLSearchParams(location.search).get('gait');
        const has = (bone: string) => !!loaded.root.getObjectByName(bone);
        // (`?plain`: his own walk and run with nothing laid over them either, to set beside play as it is.)
        if (tried || new URLSearchParams(location.search).has('plain')) made.gaitAsMade = true;
        if (tried)
          // (And how he stands, `<name> idle`, if there is one: it takes the place of his own standing.)
          for (const game of ['walk', 'run', 'stand'])
            await loadBakedMove(`${tried} ${game === 'stand' ? 'idle' : game}`).then((move) => {
              if (!move) return game === 'stand' ? undefined : console.warn(`?gait=${tried}: no ${game} found`);
              if (game === 'stand' && triedGait.has('stand')) return;
              made.addClip(bakedClip(move, game, has));
              triedGait.add(game);
              if (game === 'stand') return;
              GAIT_SPEED[game] = move.speed;
              // He goes at the speed the move was made at, so that it is played neither faster nor with a longer
              // stride than made (heroAnimator.ts plays a stride faster and reaches further when he outpaces it).
              for (const stance of [STANCES.relaxed, STANCES.combat]) stance[game === 'walk' ? 'walkSpeed' : 'runSpeed'] = move.speed;
              // (The speeds are handed to the animator only when his stance changes: asked for again now, or a move
              // that came after the first frame was played at his usual pace, 30% too fast for this walk.)
              stanceKey = '';
            });
      }
      // `?strike=genshin`: another character's strikes put on his body, in place of attack1..3, to try them in play
      // (moves/<body>/genshin_strike_1.json and so on, made by scripts/motion/pose-rows-to-move.mjs with `strike=1` and
      // kept out of git: docs/genshin-reference.md). Each is played at its own length with nothing laid over it, its
      // blow where the move has it. A test only. (The axe at wood is still the chop stroke.)
      {
        const made = animator;
        // (With no `?strike=`, `genshin main` is tried: the owner's choice of 21 December 2026 for his axe attack while
        // it is being judged, Bennett's first two strikes. Where its files are not there, as in any checkout but the
        // owner's, his own strikes play and nothing is said. `?strike=own` is his own.)
        const asked = new URLSearchParams(location.search).get('strike');
        const tried = asked === 'own' ? null : asked ?? 'genshin main';
        const has = (bone: string) => !!loaded.root.getObjectByName(bone);
        if (tried) {
          for (const n of [1, 2, 3])
            await loadBakedMove(`${tried} strike ${n}`).then((move) => {
              if (!move) return asked && n < 3 ? console.warn(`?strike=${tried}: no strike ${n} found`) : undefined;
              // (Kept apart: they are his strikes only while a weapon is in his hand, `strikeSet` below.)
              triedGait.add(`attack${n}`);
              triedClips[n - 1] = bakedClip(move, `attack${n}`, has);
              const timed = move as BakedMove & { contact?: number; free?: number };
              triedAll[n - 1] = { move, seconds: move.duration, contact: (timed.contact ?? move.duration * CONTACT) / move.duration, free: (timed.free ?? move.duration * 0.45) / move.duration };
            });
          (window as unknown as { __STRIKE__: unknown }).__STRIKE__ = triedStrikes;
          strikeSetOn = null;
        }
      }
      // The moves made in the pose lab take the place of the file's own (bakedMoves.ts).
      {
        const made = animator;
        const has = (bone: string) => !!loaded.root.getObjectByName(bone);
        for (const [game, file] of Object.entries(GAME_MOVES))
          void loadBakedMove(file).then((move) => {
            if (!move) return;
            if (BODY_GAIT.own && (game === 'walk' || game === 'run')) return;
            // (His own strike, where another set is tried with a weapon: kept for his empty hands.)
            if (/^attack\d$/.test(game) && triedGait.has(game)) {
              ownStrikeClips[+game.slice(-1) - 1] = bakedClip(move, game, has);
              strikeSetOn = null;
              return;
            }
            if (triedGait.has(game)) return;
            // (The blow from the right is over in a second; the rest of it is standing up slowly.)
            if (game === 'hit_right') move = cutMove(move, { from: 0, to: 1 }).move;
            made.addClip(bakedClip(move, game, has));
            if (/^attack\d$/.test(game)) strikeAim?.setMove(game, move);
            // (A move baked on this body has its speed measured on these legs: not to be stretched for longer ones.)
            if (move.loop) {
              if (move.ownBody) GAIT_SPEED[game] = move.speed;
              else setClipSpeed(game, move.speed);
            }
            // The moment it takes hold of (or lets go of) whatever thing it has.
            const contact = Object.keys(move.props ?? {}).map((prop) => logContact(move, prop)).find((c) => c !== null) ?? null;
            if (contact !== null) {
              bakedContact.set(game, contact);
              bakedLogMoves.set(game, move);
            }
            // Where he stands for it, read from the move itself (bakedMoves.ts BAKED_USES), and its last pose held for
            // carrying what it took.
            for (const use of BAKED_USES) {
              const spot = use.clip === game ? useSpot(move, use.prop) : null;
              if (spot) useSpots.set(game, spot);
              if (spot && use.back) made.addClip(bakedHold(move, `${game}:held`, has));
            }
          });
        // And the moves to try where he stands, by key (TRY_KEYS), each with its last pose held.
        // (And what he does by himself, with a key or without.)
        const own = OWN_ACTS.filter((act) => !Object.values(TRY_KEYS).some((t) => t.move === act)).map((move) => ({ move, back: undefined }));
        for (const { move: name, back } of [...Object.values(TRY_KEYS), ...own])
          for (const one of back ? [name, back] : [name])
            void loadBakedMove(one).then((move) => {
              if (!move) return;
              made.addClip(bakedClip(move, `try:${one}`, has));
              made.addClip(bakedHold(move, `try:${one}:held`, has));
              tryMoves.set(one, move);
              // (Two of them hold his fall and his getting up when he is knocked down: cut from here, not fetched again.)
              for (const [clip, cut] of Object.entries(MOVE_CUTS))
                if (cut.move === one) {
                  const part = cutMove(move, cut);
                  made.addClip(bakedClip(part.move, clip, has));
                  downPaths[clip as keyof typeof downPaths] = part.path;
                }
              // (The slime and the rabbit are loaded now: made at the first key, they were not there for its first seconds.)
              makeTryThings();
            });
        // Baked sits and stand-ups at four seat heights, blended to any seat's exact height (sitting.ts, docs/sitting.md).
        seatHasBone = has;
        for (const h of SEAT_HEIGHTS) {
          void loadBakedMove(sitMoveName(h)).then((move) => move && seatSits.push({ height: h, move: move as SeatedMove }));
          void loadBakedMove(standMoveName(h)).then((move) => move && seatStands.push({ height: h, move: move as SeatedMove }));
        }
      }
      equipment = new Equipment(loaded, hero);
      // __HAIRMESH__() is the modelled hair, when the body wears one (src/game/hero/heroHairMesh.ts): .swing, .freedom.
      (window as unknown as Record<string, unknown>).__HAIRMESH__ = () => equipment?.hairMesh ?? null;
      equipment.fitGrip();
      // __HAIRCHECK__() measures that hair against his skin (src/game/labs/hairCheck.ts): .measure(), .mark(points).
      let hairCheck: HairCheck | null = null;
      (window as unknown as Record<string, unknown>).__HAIRCHECK__ = () => {
        const h = equipment?.hairMesh ?? null;
        if (hairCheck?.hair !== h) hairCheck = hairCheckFor(h, h ? (() => { let r: THREE.Object3D = h.mesh; while (r.parent) r = r.parent; return r; })() : hero.group);
        return hairCheck;
      };
      carryAnchor = equipment.anchor('Spine2', new THREE.Vector3(0, 0.93, 0.3));
      // The hero carries little (see STARTING_TOOLS). The other tools
      // exist (see PLACEHOLDER_TOOLS) and can be handed over with `equipment.carry`.
      for (const tool of PLACEHOLDER_TOOLS) if (STARTING_TOOLS.includes(tool.id)) equipment.carry(tool);
      animator.setObstacles(equipment.obstacles());
      shoulderAnchor = equipment.anchor('Spine2', new THREE.Vector3(-0.2, 1.36, 0.02));
      chop = new Chop(equipment, animator);
      strikeAim = new StrikeAim(equipment, animator);
      holdTool(equipment.carried.includes('sword') ? 'sword' : null);
      // The base outfit, which puts the hero's body on.
      selectGearSet(gearSetIndex);
    } catch (err) {
      console.warn('hero_master.glb could not be loaded; using the built-in hero', err);
      hero.group.visible = true;
      hero.applyEquipment(controller.equipment);
    }
  })();

  const body: Body = { ...level.spawn, vx: 0, vz: 0, radius: 0.22, height: 1.6, wades: 0.62 };
  // `?water` starts at the pool.
  if (query.has('water')) Object.assign(body, { x: -160.2, z: 1.2 });
  // `?cave` wakes in the cave inside the outcrop's hill (docs/outcrop.md): the opening of the game, to try.
  if (query.has('cave')) Object.assign(body, { x: WAKE.x, z: WAKE.z, y: 0.06 }); // (on the cave's floor: cave.ts)

  // ----- Features: the parts of the game that add themselves (features.ts; the list is featureList.ts) -----
  const world: World = {
    scene, renderer, camera, level, forest, water, weather, daytime, wetness, rainMap, house, audio,
    food,
    modes,
    alone,
    hero: body,
    facing: () => facing,
    herds: herds.map((h) => h.herd),
    say: (text, seconds = 5) => (news = { text, time: seconds }),
    holdStill: (seconds) => freeze(seconds),
  };
  const features = makeFeatures(FEATURES, world);
  const featureList: Feature[] = [...features.values()];
  for (const f of featureList) if (f.hideInMirror) water.hideInMirror.push(...f.hideInMirror);
  /** The feature that has the controls now (a screen of its own is open), if any. */
  const holding = () => featureList.find((f) => f.holdsControls?.()) ?? null;
  /** The frame's picture: by the feature that owns it (picture.ts), or plainly. */
  const painter = featureList.find((f) => f.draw) ?? null;
  const drawWorld = () => (painter ? painter.draw!() : renderer.render(scene, camera));
  /** The first name a feature gives the place the hero is in, or null. */
  const featurePlace = (x: number, z: number) => {
    for (const f of featureList) {
      const name = f.placeName?.(x, z);
      if (name) return name;
    }
    return null;
  };
  /** Unit direction the hero faces on the floor plane (x, z). Starts facing the house. */
  const facing = new THREE.Vector2(-0.8, -0.6);
  const rollDir = new THREE.Vector2(1, 0);
  /** How fast he was already going that way when the roll began, in m/s. */
  let rollFrom = 0;
  /** Drawn height: follows the body but eases, so stairs read as a slope rather than a judder. */
  let drawY = body.y;

  /** The camera that follows the hero (hero/followCamera.ts). */
  const view = new FollowCamera(camera, keyLight, level.cameraSolids, body);
  const input = new Input(canvas);
  if (TOUCH) addTouchControls(hud, input);
  /** Set when the loading screen goes: the title waits for it. */
  let worldReady = false;
  let screen: Screen = 'title';
  const setScreen = (next: Screen) => {
    if (screen === 'title' && next === 'playing') view.yaw = START_YAW; // end the title drift behind the hero
    screen = next;
    titleScreen.classList.toggle('hidden', next !== 'title');
    pauseScreen.classList.toggle('hidden', next !== 'paused');
    hud.classList.toggle('hidden', next === 'title');
    if (next !== 'playing' && document.pointerLockElement === canvas) document.exitPointerLock();
  };

  // From the creation screen, he is already waking: no title between.
  if (options.awake) setScreen('playing');

  // Clicking the view captures the mouse for looking around. The browser releases it on Esc
  // (without sending the key), so losing the capture mid-game is how Esc pauses.
  root.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a, #hud-gear, #book')) return;
    if (!worldReady) return;
    if (screen !== 'playing') setScreen('playing');
    if (document.pointerLockElement !== canvas && !captureRefused && !TOUCH) {
      // Some hosts (an embedded preview pane) refuse mouse capture; dragging turns the camera there.
      void (async () => {
        try {
          await canvas.requestPointerLock?.();
        } catch {
          captureRefused = true;
          input.clickAttacks = true;
          hudHint.textContent = HINT.replace('Click to look', 'Drag to look');
        }
      })();
    }
  });
  let captureRefused = false;
  document.addEventListener('pointerlockchange', () => {
    // (A book, or a feature's own screen such as the reader, is used with the mouse free; Esc while choosing where a
    // thing goes lets go of it.)
    if (book.isOpen || holding()) return;
    if (house.builds.aiming && document.pointerLockElement !== canvas) {
      house.builds.stopAiming();
      return;
    }
    if (document.pointerLockElement !== canvas && screen === 'playing') {
      setScreen('paused');
      pausedAt = performance.now();
    }
  });
  /** When the mouse release paused the game; a stray Esc key event right after must not resume it. */
  let pausedAt = 0;

  /** Stick/WASD input turned into a world direction relative to where the camera looks. */
  const move = new THREE.Vector2();
  const toWorld = (frame: InputFrame) => {
    const sin = Math.sin(view.yaw);
    const cos = Math.cos(view.yaw);
    move.set(cos * frame.moveX + sin * frame.moveZ, -sin * frame.moveX + cos * frame.moveZ);
  };

  // ----- Stance and tool decide how the hero moves -----
  let stance: StanceId = 'relaxed';
  let locomotion = { walkSpeed: 1.8, runSpeed: 4.6 };
  let stanceKey = '';
  const toolInHand = () => equipment?.held ?? 'empty';
  /** Knocked down: seconds since the blow, or -1 when on their feet. */
  let downTime = -1;
  /** Tipped over about his heels (the recordings are not there), and by the two recordings (bakedMoves.ts MOVE_CUTS). */
  const TIPPED = { fall: 0.4, lie: 1.5, rise: 0.7 };
  const RECORDED = { fall: 0.85, lie: 0.55, rise: 1.08 };
  let DOWN = TIPPED;
  /** Where the fall and the rise take his hips over the ground, by frame, once they are loaded. */
  const downPaths: { knockdown?: Array<[number, number]>; get_up?: Array<[number, number]> } = {};
  /** Which reaction plays for the blow he is staggering from, chosen as it lands. */
  let hitClip: 'hit' | 'hit_left' | 'hit_right' = 'hit';

  // Input buffers (seconds remaining) so presses right before an action ends feel crisp and responsive.
  let bufAttack = 0;
  let bufRoll = 0;
  let bufUse = 0;
  let bufTool = 0;
  let wasBlocking = false;
  /** Whether his shoulders have come down in the roll now on. */
  let rollLanded = false;
  /** Seconds until the next skid may be heard. */
  let skid = 0;
  const triggerShake = (amount: number) => view.shake(amount);

  const surfaceAt = (x: number, y: number, z: number): SurfaceKind => {
    if (y > 1) return 'wood'; // the ladder
    const indoors = Math.abs(x - HOUSE.x) < HOUSE.halfX && Math.abs(z - HOUSE.z) < HOUSE.halfZ;
    const onTrack = x > HOUSE.x + 7 && x < TRACK.end && Math.abs(z - TRACK.z) < 1.3;
    return indoors || onTrack ? 'path' : 'grass'; // trodden earth, or not
  };

  const refreshStance = () => {
    const tool = toolInHand();
    stance = downTime >= 0 ? 'down' : carried ? 'carrying' : (TOOLS[tool]?.stance ?? 'relaxed');
    // (With whether the body's own walk and run have come: the game runs on while they load, and what was chosen
    // before stayed until the stance changed.)
    const logInArms = !!carried && carriedMaterial() === 'log' && !carriedSlime;
    const key = `${stance}/${tool}/${carriedSlime ? 'slime' : ''}/${logInArms}/${carried ? carryPace(carried) : 1}`;
    if (key === stanceKey || !animator) return;
    stanceKey = key;
    const has = (name: string) => animator!.has(name);
    // (Paced for a body of other proportions, by leg length or its square root, the new body's walk slid as much,
    // 6.3 to 7.1 cm: the paces stay as chosen. docs/character-checks.md.)
    const set = locomotionFor(stance, tool, has, carried ? carryPace(carried) : 1);
    animator.setLocomotion(set);
    // (A slime in his arms: the upper body keeps the pose the pick-up ends in.)
    // A log in both arms is carried with the arms as the lift left them; the hands are still drawn onto its ends.
    const logHeld = logInArms && has('lift:held');
    const holdClip = carriedSlime && has('lift_slime:held') ? 'lift_slime:held' : logHeld ? 'lift:held' : resolveClip(TOOLS[tool]?.hold ?? [], stance, tool, has);
    animator.setHoldClip(holdClip, { underReaches: logHeld });
    locomotion = set;
  };

  /** Cleanly finish an in-progress tool switch if interrupted by a dodge or hit. */
  /** A tool caught half turned over as its change was broken off, on its way to how it is held (seconds left). */
  const TOOL_COMES = 0.18;
  const toolComes = { id: null as string | null, from: new THREE.Quaternion(), left: 0 };
  const abortToolSwitch = () => {
    if (!toolSwitch || !equipment) return;
    // Interrupted (a roll, a hit): the tool being put away stays in hand, or where it hangs if the hand has let go of it
    // (it was back in his hand from his hip in that frame); the one being taken is in hand.
    const id = toolSwitch.phase === 'draw' ? toolSwitch.to : equipment.held === toolSwitch.from ? toolSwitch.from : null;
    const target = id;
    // (It comes round to how it is held over a moment: put there at once, a roll in the middle of a change turned the axe by
    // up to 141° in one frame.)
    toolComes.left = equipment.held === id && equipment.lieInHand(id, toolComes.from) ? TOOL_COMES : 0;
    toolComes.id = id;
    if (toolComes.left <= 0) equipment.turnInHand(id, null);
    equipment.release();
    holdTool(target);
    // A shield on its way round goes straight to where it belongs with what is now in hand.
    shieldAt(equipment.usesShield(equipment.held) ? 'arm' : 'back');
    animator?.allowTouch('left', null);
    animator?.allowTouch('right', null);
    toolSwitch = null;
    toolTurn.reset();
  };

  // ----- Using things -----
  // Use runs one short sequence whatever the thing is: walk to the right spot, turn to face it,
  // act. The action comes from what the thing is and what is in hand (see heroBehaviour.ts).
  interface UseTask {
    usable: Usable;
    action: ActionId;
    stand: THREE.Vector2;
    /** Where the tool lands or the hand goes. */
    point: THREE.Vector3;
    toward: THREE.Vector2;
    hand: Hand;
    phase: 'approach' | 'turn' | 'act';
    time: number;
    seconds: number;
    /** A clip played through the animator for this action, when one exists. */
    clip: string | null;
    /** The squat, the bend and the standing place worked out for this reach (planReach), when it is computed. */
    plan?: ReachPlan;
    contactDone: boolean;
    /**
     * A baked lift whose hands met the log off its ends: the move is held at the touch while he puts it right, the
     * log slid along its length by the hand that is on its face, or he himself shuffled, before it is taken.
     */
    /** What it lies on stands between him and it: the hand goes up and over the edge. */
    over?: boolean;
    /** A baked use (bakedMoves.ts BAKED_USES): where he stands for it. He is put there exactly, then the move plays. */
    baked?: UseSpot;
    /** While walking up to a baked use: the nearest he has come to his spot, and when. */
    best?: number;
    since?: number;
    /** Where he began the act, and which way he faced, to be put on his spot from there exactly. */
    actFrom?: { x: number; z: number; yaw: number };
    settle?: { time: number; seconds: number; log: THREE.Vector3; logTo: THREE.Vector3; body: THREE.Vector2; bodyTo: THREE.Vector2; yaw: number; yawTo: number; tries: number };
    /** For `place`: where the thing goes, and where it was in the world when it left the arms. */
    site?: Site;
    from?: { position: THREE.Vector3; turn: THREE.Quaternion };
  }
  let task: UseTask | null = null;

  const actionFor = (usable: Usable): ActionId =>
    usable.kind === 'fruit' ? 'eat' : usable.kind === 'water' ? 'drink' : usable.kind === 'notice' ? 'inspect' : usable.kind === 'carry' ? 'lift' : usable.kind === 'work' ? 'work' : 'reach';
  const promptFor = (usable: Usable) => {
    if (usable.kind === 'notice') return 'Inspect';
    if (usable.kind === 'book') return `Read ${usable.label}`;
    if (usable.kind === 'fruit') return `Eat ${usable.label}`;
    if (usable.kind === 'water') return 'Drink';
    if (usable.kind === 'carry') return `Lift ${usable.label}`;
    if (usable.kind === 'work') return equipment?.carried.includes('axe') ? usable.label : null;
    return usable.tool ? `Take ${usable.label}` : `Pick up ${usable.label}`;
  };

  /** Each young slime as a thing to take (one Usable each, kept up to date), and the slime of each. */
  const slimeThings = new Map<Slime, Usable>();
  const slimeOf = new WeakMap<Usable, Slime>();
  const slimeUsables = (): Usable[] => {
    if (!slimes?.hold || !useSpots.has('lift_slime')) return [];
    const out: Usable[] = [];
    for (const one of slimes.list as Slime[]) {
      // (Small enough for his hands: the move was made for one 33 cm across.)
      if (one.scale > 0.7 || one === carriedSlime || !one.object.visible) continue;
      let usable = slimeThings.get(one);
      if (!usable) {
        usable = { kind: 'carry', label: 'slime', x: 0, z: 0, radius: one.body.radius, height: one.body.height / 2, object: one.object };
        slimeThings.set(one, usable);
        slimeOf.set(usable, one);
      }
      Object.assign(usable, { x: one.body.x, z: one.body.z, taken: false });
      out.push(usable);
    }
    return out;
  };
  const nearestUsable = (): Usable | null => {
    let best: Usable | null = null;
    let bestScore = Infinity;
    for (const usable of level.usables) {
      if (usable.taken || (usable.kind === 'carry' && effort(massOf(usable)) > 2)) continue; // (or far too heavy to lift: a log made big, 85 kg)
      const dx = usable.x - body.x;
      const dz = usable.z - body.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.6 + usable.radius) continue;
      // Prefer what the hero is facing.
      const ahead = (dx * facing.x + dz * facing.y) / (dist || 1);
      const score = dist - ahead * 0.8;
      if (score < bestScore) {
        bestScore = score;
        best = usable;
      }
    }
    // A young slime, as a thing to pick up (BAKED_USES): only when the move for it is ready.
    for (const usable of slimeUsables()) {
      const dx = usable.x - body.x;
      const dz = usable.z - body.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.6 + usable.radius) continue;
      const score = dist - ((dx * facing.x + dz * facing.y) / (dist || 1)) * 0.8;
      if (score < bestScore) [bestScore, best] = [score, usable];
    }
    // Fruit within reach, and then the water at one's feet.
    const fruit = food?.nearest(body.x + facing.x * 0.35, body.z + facing.y * 0.35, 1.15, 0.2, 1.35) ?? null;
    if (fruit) {
      const d = Math.hypot(fruit.at.x - body.x, fruit.at.z - body.z);
      if (d - 0.8 < bestScore) return { kind: 'fruit', label: fruit.bush.kind === 'red' ? 'red berries' : 'blue berries', x: fruit.at.x, z: fruit.at.z, radius: 0, height: fruit.at.y - body.y, fruit };
    }
    // (Water is there to drink in the checks too, which have no food: it is the same act either way.)
    return best ?? waterAhead();
  };
  /** The edge of the water, if the hero stands by it, or the water in front of one who stands in it. */
  const waterAhead = (): Usable | null => {
    const shore = shoreAt(body.x, body.z);
    if (shore > 1 || depthAt(body.x, body.z) > 0.5) return null;
    let [tx, tz] = [facing.x, facing.y];
    let far = 0.4;
    if (shore > -0.12) {
      const [gx, gz] = [shoreAt(body.x + 0.15, body.z) - shoreAt(body.x - 0.15, body.z), shoreAt(body.x, body.z + 0.15) - shoreAt(body.x, body.z - 0.15)];
      const g = Math.hypot(gx, gz);
      if (g < 1e-4) return null;
      [tx, tz] = [-gx / g, -gz / g];
      if (tx * facing.x + tz * facing.y < 0.2) return null; // (with one's back to it, it is not offered)
      far = shore + 0.2;
    }
    return { kind: 'water', label: 'water', x: body.x + tx * far, z: body.z + tz * far, radius: 0, height: WATER_Y - body.y };
  };

  /** A lift waiting for the hands to be free. */
  let liftNext = false;
  // ----- Trying the baked moves where he stands (bakedMoves.ts TRY_KEYS; docs/hero-moves.md) -----
  const tryMoves = new Map<string, BakedMove>();
  /** The move being tried: how long it has played, and whether it now holds its last pose. */
  let trying: { name: string; move: BakedMove; time: number; held: boolean; stay: boolean } | null = null;
  /** Moves left in their last pose (sitting, the axe drawn, the slime held), by key: the key again comes out. */
  const heldBy = new Map<string, string>();
  const tryThings: Record<string, THREE.Object3D> = {};
  const makeTryThings = () => {
    if (tryThings.berry) return;
    const add = (name: string, object: THREE.Object3D) => {
      object.visible = false;
      object.traverse((o) => (o.castShadow = true));
      scene.add(object);
      tryThings[name] = object;
    };
    add('berry', new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), new THREE.MeshStandardMaterial({ color: 0x4b1a63, roughness: 0.3 })));
    // A bush on a stem that goes down into the ground (the moves put it at the height of its berry).
    const bushThing = new THREE.Group();
    bushThing.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), new THREE.MeshStandardMaterial({ color: 0x3f6b32, roughness: 0.85, flatShading: true })));
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 2, 7), new THREE.MeshStandardMaterial({ color: 0x5b4632, roughness: 1 }));
    stem.position.set(0, -1, 0.05);
    bushThing.add(stem);
    add('bush', bushThing);
    add('axe', PLACEHOLDER_TOOLS.find((d) => d.id === 'axe')!.build!());
    add('rabbit', new THREE.Group());
    add('slime', new THREE.Group());
    void Slime.make(0.55).then((young) => young && tryThings.slime.add(young.object));
    void Rabbit.make(1).then((one) => one && tryThings.rabbit.add(one.object));
  };
  // ----- Smart sitting: on the nearest seat within reach at its height, or kneeling on his heels (sitting.ts, docs/sitting.md) -----
  const seatBlendCache = new Map<number, { sitClip: string; standClip: string; sitMove: SeatedMove; standMove: SeatedMove }>();
  let seatState: {
    phase: 'approach' | 'turn' | 'sit' | 'held' | 'stand';
    spot: { x: number; z: number; yaw: number };
    toward: THREE.Vector2;
    sitClip: string;
    standClip: string;
    sitMove: SeatedMove;
    standMove: SeatedMove;
    time: number;
    best: number;
    since: number;
    from?: { x: number; z: number; yaw: number };
  } | null = null;
  const ensureSeatClips = (height: number) => {
    const cm = Math.round(height * 100);
    const cached = seatBlendCache.get(cm);
    if (cached) return cached;
    if (!animator || !seatHasBone || !seatSits.length || !seatStands.length) return null;
    const sitMove = blendForHeight(seatSits, height, `sit_${cm}`);
    const standMove = blendForHeight(seatStands, height, `stand_${cm}`);
    if (!sitMove || !standMove) return null;
    const sitClip = `seat:sit:${cm}`;
    const standClip = `seat:stand:${cm}`;
    animator.addClip(bakedClip(sitMove, sitClip, seatHasBone));
    animator.addClip(bakedHold(sitMove, `${sitClip}:held`, seatHasBone));
    animator.addClip(bakedClip(standMove, standClip, seatHasBone));
    const entry = { sitClip, standClip, sitMove, standMove };
    seatBlendCache.set(cm, entry);
    return entry;
  };
  const startSmartSit = () => {
    if (!animator || task || carried || toolSwitch) return;
    if (seatState) {
      if (seatState.phase === 'held') {
        seatState.phase = 'stand';
        seatState.time = 0;
        animator.perform(seatState.standClip, { keep: true, fadeOut: 0.35 });
      }
      return;
    }
    if (heldBy.has('Digit0')) {
      tryKey('Digit0');
      return;
    }
    const choice = chooseSeat(house.builds.seats(), body.x, body.z);
    if (choice && seatSits.length >= SEAT_HEIGHTS.length && seatStands.length >= SEAT_HEIGHTS.length) {
      const clips = ensureSeatClips(choice.seat.height);
      if (clips) {
        const spot = standSpot(choice, clips.sitMove);
        seatState = {
          phase: 'approach',
          spot,
          toward: new THREE.Vector2(Math.sin(spot.yaw), Math.cos(spot.yaw)),
          ...clips,
          time: 0,
          best: Infinity,
          since: 0,
        };
        return;
      }
    }
    // No seat within reach: kneel on his heels on the floor.
    tryKey('Digit0');
  };
  const runSeat = (dt: number): boolean => {
    const s = seatState;
    if (!s || !animator) return false;
    s.time += dt;
    if (s.phase === 'approach') {
      const dx = s.spot.x - body.x;
      const dz = s.spot.z - body.z;
      const dist = Math.hypot(dx, dz);
      if (dist < s.best - 0.05) [s.best, s.since] = [dist, s.time];
      if (dist > 0.25 && s.time - s.since > 1.5) {
        seatState = null;
        return false;
      }
      if (dist > 0.07) {
        const pace = Math.min(1, dist / 0.5 + 0.22) * (locomotion.walkSpeed / locomotion.runSpeed);
        move.set(dx, dz).multiplyScalar(pace / dist);
        if (dist < 0.45) {
          const blend = 1 - dist / 0.45;
          facing.lerp(s.toward, THREE.MathUtils.clamp(blend * 0.5 + 0.15, 0, 1)).normalize();
        }
      } else {
        s.phase = 'turn';
        s.time = 0;
      }
      return true;
    }
    move.set(0, 0);
    if (s.phase === 'turn') {
      facing.copy(s.toward);
      const off = s.spot.yaw - heroYaw;
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.14 || s.time > 0.65) {
        s.phase = 'sit';
        s.time = 0;
        s.from = { x: body.x, z: body.z, yaw: heroYaw };
        animator.perform(s.sitClip, { keep: true, fadeOut: 0.35 });
      }
      return true;
    }
    if (s.phase === 'sit') {
      if (s.from && s.time < 0.4 + dt) {
        const u = THREE.MathUtils.smootherstep(Math.min(1, s.time / 0.35), 0, 1);
        const turn = s.spot.yaw - s.from.yaw;
        const delta = Math.atan2(Math.sin(turn), Math.cos(turn));
        body.x = THREE.MathUtils.lerp(s.from.x, s.spot.x, u);
        body.z = THREE.MathUtils.lerp(s.from.z, s.spot.z, u);
        heroYaw = s.from.yaw + delta * u;
        facing.set(Math.sin(heroYaw), Math.cos(heroYaw));
      }
      if (s.time >= s.sitMove.duration) {
        animator.perform(`${s.sitClip}:held`, { keep: true, seconds: 3600 });
        s.phase = 'held';
        s.time = 0;
      }
      return true;
    }
    if (s.phase === 'held') return true;
    if (s.phase === 'stand') {
      if (s.time >= s.standMove.duration) {
        seatState = null;
        return false;
      }
      return true;
    }
    return false;
  };
  const tryKey = (code: string) => {
    if (code === 'KeyG') {
      startSmartSit();
      return;
    }
    const keyed = TRY_KEYS[code];
    if (!keyed || !animator || task || seatState || carried || toolSwitch) return;
    const back = heldBy.get(code);
    const name = back ?? keyed.move;
    const move = tryMoves.get(name);
    if (!move || !animator.perform(`try:${name}`, { keep: true, fadeOut: 0.4 })) return;
    makeTryThings();
    if (back) heldBy.delete(code);
    else if (keyed.back) heldBy.set(code, keyed.back);
    trying = { name, move, time: 0, held: false, stay: !back && !!keyed.back };
  };
  window.addEventListener('keydown', (e) => {
    if (!e.repeat && TRY_KEYS[e.code]) tryKey(e.code);
  });
  const _tryAt = new THREE.Vector3();
  const _tryTurn = new THREE.Quaternion();
  const _tryYaw = new THREE.Quaternion();
  /** Each frame: a move tried goes on, or holds its last pose; its things are put where the move has them, round him. */
  const updateTry = (dt: number) => {
    for (const thing of Object.values(tryThings)) thing.visible = false;
    if (!trying || !animator) return;
    trying.time += dt;
    const { move } = trying;
    if (!trying.held && trying.time >= move.duration) {
      const stays = trying.stay;
      if (stays) {
        animator.perform(`try:${trying.name}:held`, { keep: true, seconds: 3600 });
        trying.held = true;
      } else {
        trying = null;
        return;
      }
    }
    const frame = Math.min(move.frames.length - 1, Math.round(Math.min(trying.time, move.duration) * move.fps));
    _tryYaw.setFromAxisAngle(_UP, heroYaw);
    for (const [name, rows] of Object.entries(move.props ?? {})) {
      const thing = tryThings[name];
      const row = rows[frame];
      if (!thing || !row?.length) continue;
      thing.visible = true;
      thing.position.set(row[0], row[1], row[2]).applyQuaternion(_tryYaw).add(_tryAt.set(body.x, body.y, body.z));
      thing.quaternion.copy(_tryYaw).multiply(_tryTurn.fromArray(row, 3));
      if (name === 'slime') thing.position.y -= 0.115; // (the young slime stands on its base; the move has its middle)
      if (name === 'rabbit') {
        thing.position.y = body.y;
        thing.quaternion.copy(_tryYaw).multiply(_tryTurn.setFromAxisAngle(_UP, Math.PI));
      }
    }
  };

  // ----- What he does and how he stands by himself (hero/attention.ts, bearing.ts, restless.ts) -----
  const attention = new Attention();
  const bearing = new Bearing();
  const restless = new Restless();
  /** Not in scripted play (`?still`, `?blind`), whose numbers count on him standing: `&restless` asks for it. */
  const RESTS = !alone && (!['still', 'blind', 'stress'].some((k) => query.has(k)) || query.has('restless'));
  /** The act of his own that is on, and how long it takes to give it up (s). */
  let ownAct = false;
  let ownActMove: BakedMove | undefined;
  const GIVE_UP = 0.35;
  const restlessNow = (dt: number, frame: InputFrame) => {
    if (!RESTS || !animator) return;
    const pressed = frame.moveX !== 0 || frame.moveZ !== 0 || frame.attackPressed || frame.attackHeld || frame.rollPressed || frame.usePressed || frame.toolPressed || frame.blockHeld || frame.keysPressed.size > 0;
    let free =
      screen === 'playing' && frame !== noInput && !pressed && controller.state === 'idle' && !task && !seatState && !trying && !toolSwitch && !carried && !carriedSlime && !equipment?.held &&
      downTime < 0 && !attention.eyesOn && body.vx * body.vx + body.vz * body.vz < 0.01 && health >= HEALTH && depthAt(body.x, body.z) < 0.02 && !house.builds.aiming;
    if (free)
      for (const { herd } of herds)
        for (const one of herd.list) if (one.object.visible && one.body.radius > 0.12 && Math.hypot(one.body.x - body.x, one.body.z - body.z) < 5) free = false;
    if (ownAct) {
      if (animator.performing === null) ownAct = false;
      else if (!free) {
        // (Not a move asked for in this very frame by a try-key, which is what is playing by now: that was given up in its
        // place, and he stood locked for the whole of its length.)
        if (!trying) animator.giveUp(GIVE_UP);
        ownAct = false;
      }
      return;
    }
    const act = restless.update(dt, free);
    if (!act) return;
    ownAct = animator.perform(`try:${act}`, { fadeOut: 0.4 });
    ownActMove = tryMoves.get(act);
  };

  /** How far shut an act of his own has his eyes now (docs/acts.md), 0 to 1. */
  const eyesInAct = (): number => {
    const move = ownAct ? ownActMove : trying && !trying.held ? trying.move : undefined;
    const at = animator?.performing;
    return move?.eyes && at != null ? (move.eyes[Math.min(move.eyes.length - 1, Math.round(at * move.duration * move.fps))] ?? 0) : 0;
  };

  /** The baked log moves themselves, by the clip's name: where the log is in them, frame by frame. */
  const bakedLogMoves = new Map<string, BakedMove>();
  /** Where a baked log move has the log at a time, from his feet: left (+x), up, ahead (+z), as `load.at` is kept. */
  const bakedLogAt = (clip: string, seconds: number, into: THREE.Vector3): THREE.Vector3 | null => {
    const move = bakedLogMoves.get(clip);
    const rows = move?.props?.log;
    if (!move || !rows) return null;
    const f = Math.min(rows.length - 1, Math.max(0, seconds * move.fps));
    const [a, b] = [rows[Math.floor(f)], rows[Math.min(rows.length - 1, Math.floor(f) + 1)]];
    if (!a?.length || !b?.length) return null;
    const u = f - Math.floor(f);
    return into.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
  };
  const _slimeAt = new THREE.Vector3();
  /** Where a baked move has a thing (`prop`) at a time, from his feet (left, up, ahead), as `bakedLogAt` does the log. */
  const bakedPropAt = (clip: string, prop: string, seconds: number, into: THREE.Vector3): THREE.Vector3 | null => {
    const move = bakedLogMoves.get(clip);
    const rows = move?.props?.[prop];
    if (!move || !rows) return null;
    const f = Math.min(rows.length - 1, Math.max(0, seconds * move.fps));
    const [a, b] = [rows[Math.floor(f)], rows[Math.min(rows.length - 1, Math.floor(f) + 1)]];
    if (!a?.length || !b?.length) return null;
    const u = f - Math.floor(f);
    return into.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
  };
  /** The baked log moves (bakedMoves.ts), by the clip's name in the game, and the share of each at which the log is taken or let go. */
  const bakedContact = new Map<string, number>();
  /** Each baked use's spot, by its clip's name (bakedMoves.ts useSpot). */
  const useSpots = new Map<string, UseSpot>();
  /** The baked use for this action on this thing, and where he stands for it, if there is one ready. */
  /**
   * A whole log, whatever it is called: a pine's is a "pine log", a dead tree's a "dry log" (woodcutting.ts), all as long
   * as each other. (Known by the word "log", the baked lift was used for the oak's alone, and every other was taken by
   * the old computed squat.)
   */
  const isLog = (usable: Usable): boolean => usable.kind === 'carry' && (usable.material ?? 'log') === 'log' && !slimeOf.has(usable) && usable.scale === undefined; // (made small or big by the gift, it is not the log the moves were made for)
  /** What a baked use knows a thing as (BAKED_USES `prop`). */
  const propOf = (usable: Usable): string => (isLog(usable) ? 'log' : usable.scale !== undefined ? 'sized' : usable.label); // (no baked use is for a thing of another size)
  const bakedUseFor = (action: string, usable: Usable) => {
    const use = BAKED_USES.find((u) => u.action === action && u.prop === propOf(usable));
    const spot = use && useSpots.get(use.clip);
    if (!use || !spot || !usable.object || !animator?.has(use.clip)) return null;
    return { use, spot };
  };
  const startUse = () => {
    const usable = nearestUsable();
    if (!usable || !animator) return;
    if (usable.kind === 'book') {
      // (No move for reading yet: the book opens at once.)
      if (usable.book) book.open(usable.book);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      return;
    }
    const action = actionFor(usable);
    const def = ACTIONS[action];
    if (action === 'work' && equipment?.held !== 'axe') {
      if (!equipment?.carried.includes('axe')) return;
      toolSwitch = { from: equipment.held, to: 'axe', phase: equipment.held ? 'stow' : 'draw', time: 0, seconds: 0, step: 0, start: null, grabbedAt: new THREE.Vector3(), failed: false, waited: 0, behind: null };
      liftNext = true;
      return;
    }
    if (action === 'lift' && equipment?.held) {
      // It takes both arms: what is in hand is put away first.
      toolSwitch = { from: equipment.held, to: null, phase: 'stow', time: 0, seconds: 0, step: 0, start: null, grabbedAt: new THREE.Vector3(), failed: false, waited: 0, behind: null };
      liftNext = true;
      return;
    }
    // Reaching stands at the distance that suits the height; other actions use their own.
    // Something on the ground is picked up from right beside the foot.
    const low = action === 'reach' ? postureForHeight(usable.height).crouch : 0;
    if (usable.fruit) usable.fruit.wanted = 4; // (nobody else comes for this one now)
    // (Eating from nearer, at 0.7 and 0.85 of this, folded the elbow into the ribs: measured in docs/interactions.md.)
    // A computed lift or picking up: the squat, the bend and where to stand, from where the shoulders really are.
    const work = effort(massOf(usable));
    const reachOff = action === 'reach' ? THREE.MathUtils.lerp(reachStandOff(usable.height), LOW_REACH_AHEAD, low) : 0;
    // A log is taken by the baked lift, made in the pose lab with the log just so far ahead of his feet.
    const bakedUse = bakedUseFor(action, usable);
    const baked = !!bakedUse;
    const toward = new THREE.Vector2(usable.x - body.x, usable.z - body.z);
    if (toward.lengthSq() < 1e-6) toward.copy(facing);
    toward.normalize();
    // What it lies on, before his legs.
    const before = action === 'reach' ? solidBefore(level, usable.x, usable.z, toward.x, toward.y, body.y) : 0;
    const plan =
      baked || OLD_POSTURE || usable.material === 'ladder' || usable.material === 'door'
        ? undefined
        : action === 'lift' && usable.object
          ? planReach(usable.height - 0.02, 0.11, work, { wristBeyond: 0.02, aside: 0.08 })
          : action === 'reach' && usable.height <= 1.2 // (above the shoulders there is nothing to plan: planned, he leant in under a shelf and missed by 12 cm)
            ? planReach(usable.height + 0.05, usable.radius, work, { ahead: usable.radius + reachOff, wristBeyond: -REACH_WRIST_BACK, aside: Math.abs(low * LOW_REACH_ASIDE - 0.155), kneesFree: low > 0.3, before: before || undefined })
            : undefined;
    const standOff = bakedUse ? bakedUse.spot.ahead - usable.radius : plan && (action === 'lift' || before > 0) ? plan.ahead - usable.radius : action === 'eat' ? reachStandOff(usable.height) : action === 'reach' ? Math.max(reachOff, before > 0 ? before + kneesAhead(0) + 0.03 - usable.radius : 0) : def.standOff;
    if (action === 'lift' && usable.object && bakedUse?.use.facing !== 'face') {
      // Something long is lifted from beside it, a hand under each end, whichever way the hero
      // comes to it: from the end of it they step round to the nearer side that has room.
      usable.object.updateWorldMatrix(true, false);
      const axis = _axis.set(1, 0, 0).transformDirection(usable.object.matrixWorld);
      const side = new THREE.Vector2(-axis.z, axis.x).normalize();
      if (side.dot(toward) < 0) side.negate();
      const room = (s: THREE.Vector2) => !blocked(level, usable.x - s.x * (usable.radius + standOff), usable.z - s.y * (usable.radius + standOff), body.y, body);
      if (!room(side) && room(side.clone().negate())) side.negate();
      toward.copy(side);
    }
    const tool = toolInHand();
    const has = (name: string) => animator!.has(name);
    const hand = freeHand(equipment?.held ?? null);
    // Something low is picked up from beside the foot, not from between the knees: the hero
    // stands a little to one side of it, so the arm comes down outside the bent leg.
    // (A baked use: as far to his side as the move has the thing; positive to his left.)
    const aside = bakedUse ? -bakedUse.spot.aside : low * LOW_REACH_ASIDE * (hand === 'right' ? 1 : -1);
    task = {
      usable,
      action,
      stand: new THREE.Vector2(
        usable.x - toward.x * (usable.radius + standOff) + toward.y * aside,
        usable.z - toward.y * (usable.radius + standOff) - toward.x * aside
      ),
      point: new THREE.Vector3(usable.x, body.y + usable.height, usable.z),
      toward,
      hand,
      phase: 'approach',
      time: 0,
      // Heavier is slower, past what is easy (interaction.ts).
      seconds: useSeconds(def.seconds, effort(massOf(usable))),
      // (A baked use plays its own move: the slime's, not the log's.)
      // (And a thing it was not made for does not play it. The door, the ladder and the branches played the log's lift where
      // he stood, were judged by a log's ends, and could never be taken up: 22 December 2026.)
      clip: bakedUse ? bakedUse.use.clip : resolveClip(def.clip, stance, tool, (name) => has(name) && !bakedContact.has(name)),
      contactDone: false,
      plan,
      over: before > 0 && usable.height > 0.5 && usable.height <= 1.25,
      baked: bakedUse?.spot,
    };
    // A slime keeps still for him while he comes to take it.
    const slime = slimeOf.get(usable);
    if (slime) {
      slimes?.hold?.(slime, 'waiting');
      waitingSlime = slime;
    }
  };

  /** Put down what is carried: no walking up to anything, the act starts where the hero stands. */
  const startDrop = () => {
    if (!carried || !animator) return;
    const tool = toolInHand();
    // (The baked set-down is a log's: anything else is let down by the computed squat.)
    const clip = resolveClip(ACTIONS.drop.clip, stance, tool, (name) => animator!.has(name) && (isLog(carried!) || !bakedContact.has(name)));
    task = {
      usable: carried,
      action: 'drop',
      stand: new THREE.Vector2(body.x, body.z),
      point: new THREE.Vector3(body.x + facing.x * 0.45, body.y > 0.05 ? body.y + 0.11 : restHeight(body.x + facing.x * 0.45, body.z + facing.y * 0.45, carried.material === 'door' ? 0.14 : 0.11), body.z + facing.y * 0.45),
      toward: facing.clone(),
      hand: 'right',
      phase: 'act',
      time: 0,
      seconds: clip ? Infinity : useSeconds(ACTIONS.drop.seconds, effort(massOf(carried))),
      clip,
      contactDone: false,
      // (Set down on the ground: the same squat and bend as taking it from there.)
      plan: clip || OLD_POSTURE || carried.material === 'ladder' || carried.material === 'door' ? undefined : planReach(0.09, 0.11, effort(massOf(carried)), { wristBeyond: 0.02, aside: 0.08, ahead: 0.45 }),
    };
    if (clip) {
      animator.perform(clip, bakedContact.has(clip) ? { fadeOut: 0.4 } : {});
      noteChest();
    }
  };

  /** Set the slime in his arms down before him, by the baked move that undoes the pick-up (BAKED_USES `back`). */
  const startSlimeDown = () => {
    const usable = carriedSlime && slimeThings.get(carriedSlime);
    if (!usable || !animator?.has('put_slime')) return;
    task = { usable, action: 'drop', stand: new THREE.Vector2(body.x, body.z), point: new THREE.Vector3(body.x, body.y, body.z), toward: facing.clone(), hand: 'right', phase: 'act', time: 0, seconds: Infinity, clip: 'put_slime', contactDone: false };
    animator.perform('put_slime', { fadeOut: 0.4 });
    animator.stopAt(bakedContact.get('put_slime') ?? null);
  };

  /** Put the log being carried into its place in the house. */
  const startPlace = (site: Site) => {
    if (!carried?.object) return;
    task = {
      usable: carried,
      action: site.climb ? 'climb' : 'place',
      stand: site.stand,
      point: site.slot.at.clone(),
      toward: site.toward,
      hand: 'right',
      phase: 'approach',
      time: 0,
      // (The climb keeps its own timeline: see CLIMB.)
      seconds: site.climb ? ACTIONS.climb.seconds : useSeconds(ACTIONS.place.seconds, effort(massOf(carried))),
      clip: null,
      contactDone: false,
      site,
    };
  };
  /** Raising a log, the hands go round the shoulders (this high) at very nearly arm's length, which keeps them off the face. */
  const RAISE = { shoulder: 1.27, arm: 0.46, least: 0.2, low: 0.26 };
  const _before = new THREE.Vector3();
  const _loose = new THREE.Vector3();
  const _looseTurn = new THREE.Quaternion();
  /** Up at arm's length to the height of its place, clear of the wall and of the face; then a step in, over the log below. */
  const raiseIntoPlace = (t: UseTask, progress: number) => {
    const object = t.usable.object;
    if (!object || !t.site) return;
    const ladder = t.usable.material === 'ladder';
    if (!t.contactDone) {
      if (!t.from) {
        level.group.attach(object);
        t.from = { position: object.position.clone(), turn: object.quaternion.clone() };
      }
      house.loosePose(t.site.slot, t.site.side, _loose, _looseTurn);
      if (t.site.low) {
        // Down at the feet: let down the way anything is put down.
        const down = THREE.MathUtils.smoothstep(progress, 0.1, ACTIONS.place.contact - 0.1);
        object.position.lerpVectors(t.from.position, _loose, THREE.MathUtils.smoothstep(progress, 0.06, 0.5));
        object.position.y = THREE.MathUtils.lerp(t.from.position.y, _loose.y, down);
        object.quaternion.copy(t.from.turn).slerp(wayFor(t.usable, t.from.turn, _looseTurn), down);
        holdWithBothHands(object, 1); // (the back bends after it)
        return;
      }
      const up = THREE.MathUtils.smoothstep(progress, 0.08, 0.44);
      const along = THREE.MathUtils.smoothstep(progress, 0.44, ACTIONS.place.contact);
      const lift = 0.03 * (1 - THREE.MathUtils.smoothstep(progress, 0.55, ACTIONS.place.contact)) * up;
      const y = THREE.MathUtils.lerp(t.from.position.y, _loose.y, up);
      const above = y - 0.135 - body.y - RAISE.shoulder;
      const ahead = 0.08 + Math.max(above < 0 ? RAISE.low : RAISE.least, Math.sqrt(Math.max(0, RAISE.arm ** 2 - above ** 2)));
      _before.set(body.x + t.toward.x * ahead, y, body.z + t.toward.y * ahead);
      object.position.lerpVectors(t.from.position, _before, THREE.MathUtils.smoothstep(progress, 0.02, 0.16)).lerp(_loose, along);
      if (progress > 0.38 && (t.site.slot.at.x - body.x) * t.toward.x + (t.site.slot.at.z - body.z) * t.toward.y > t.site.close) {
        move.copy(t.toward).multiplyScalar(0.75 / locomotion.runSpeed);
      }
      object.position.y = THREE.MathUtils.lerp(t.from.position.y, _loose.y, up) + lift;
      object.quaternion.copy(t.from.turn).slerp(wayFor(t.usable, t.from.turn, _looseTurn), up);
    }
    const after = (progress - ACTIONS.place.contact) / (1 - ACTIONS.place.contact);
    // (Square to the wall: the chest does not turn after either hand, which would take the other one off.)
    // (Letting go, the hands come out from under it at once, since it goes home onto the log below, and then in a line
    // to where they hang. Let go of by weight alone, each arm swung down through an arc in front of him, long, and the
    // forearms went 8 cm into the log and the wall.)
    const away = after > 0 ? after : 0;
    holdWithBothHands(object, 1 - THREE.MathUtils.smoothstep(away, 0.5, 0.95), t.site.low, ladder, 0, 0.2 * THREE.MathUtils.smoothstep(away, 0, 0.3), THREE.MathUtils.smoothstep(away, 0.12, 0.8));
  };

  /** Seconds of a climb: the load goes to the shoulder, up, it is laid on the roof, down. */
  const CLIMB = { shoulder: 0.7, up: 2.1, lay: 1.1, down: 1.7 };
  /** Set while the hero's feet are on the ladder. */
  let feetOn: { left: THREE.Vector3; right: THREE.Vector3; weight: number } | undefined;
  const _feet = { left: new THREE.Vector3(), right: new THREE.Vector3(), weight: 1 };
  const _grip = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const _load = new THREE.Vector3();
  const _along = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const climbFrom = new THREE.Vector2();
  const climb = (t: UseTask, dt: number) => {
    const object = t.usable.object;
    if (!t.site || !object) return;
    const s = LADDER.rung;
    const ease = (from: number, seconds: number) => THREE.MathUtils.smoothstep(t.time, from, from + seconds);
    const laying = CLIMB.shoulder + CLIMB.up;
    const leaving = laying + CLIMB.lay;
    // Four rungs up, with a little of the going steady and not all eased.
    const rise = (k: number) => 4 * s * (0.5 * k + 0.5 * THREE.MathUtils.smoothstep(k, 0, 1));
    const h = t.time < leaving ? rise(THREE.MathUtils.clamp((t.time - CLIMB.shoulder) / CLIMB.up, 0, 1)) : rise(1 - THREE.MathUtils.clamp((t.time - leaving) / CLIMB.down, 0, 1));
    /** From hold to hold: still for half of each `stride`, then on to the next. */
    const step = (stride: number, phase: number) => {
      const q = h / stride + phase;
      const on = Math.floor(q);
      const k = THREE.MathUtils.smoothstep(q - on, 0.5, 1);
      return { at: stride * (on + k), off: Math.sin(Math.PI * k) };
    };
    const inward = (y: number) => LADDER.z - LADDER.lean * y;

    body.y = Math.max(0, h - s + 0.03);
    drawY = body.y;
    // (From wherever the hero stopped, onto the ladder's line.)
    if (t.time <= dt * 1.5) climbFrom.set(body.x - LADDER.x, body.z - inward(0) - 0.27);
    const astray = 1 - ease(0, 0.5);
    body.x = LADDER.x + climbFrom.x * astray;
    body.z = inward(body.y) + 0.27 + climbFrom.y * astray;
    body.vx = body.vz = 0;
    crouch = 0;
    leanForward = 0.15 * THREE.MathUtils.smoothstep(h, 0, 2 * s) + 0.08 * ease(laying, CLIMB.lay * 0.6) * (1 - ease(leaving, 0.5));

    for (const [foot, phase] of [['left', 0], ['right', 0.5]] as const) {
      const on = step(2 * s, phase);
      const y = Math.max(0, on.at - 2 * s * phase);
      const up = Math.min(1, y / s);
      // The ball of the foot is on the rung, the ankle behind it.
      _feet[foot].set(LADDER.x - (foot === 'left' ? 0.095 : -0.095), y + 0.085, inward(y) + THREE.MathUtils.lerp(0.27, 0.1, up) + 0.07 * on.off * up);
    }
    feetOn = h > 0.001 ? _feet : undefined;

    // ----- The load: from the arms to the shoulder, and off it onto the roof -----
    const shouldered = ease(0, CLIMB.shoulder);
    const laid = ease(laying, CLIMB.lay * 0.75);
    if (!t.contactDone && shoulderAnchor) {
      if (t.time < laying) {
        if (object.parent !== shoulderAnchor) {
          shoulderAnchor.attach(object);
          t.from = { position: object.position.clone(), turn: object.quaternion.clone() };
        }
        object.position.copy(t.from!.position).multiplyScalar(1 - shouldered);
        object.quaternion.copy(t.from!.turn).slerp(nearerWay(t.from!.turn, _along), shouldered);
      } else {
        if (object.parent !== level.group) {
          level.group.attach(object);
          t.from = { position: object.position.clone(), turn: object.quaternion.clone() };
        }
        house.loosePose(t.site.slot, 1, _loose, _looseTurn);
        object.position.lerpVectors(t.from!.position, _loose, laid);
        object.position.y += 0.1 * Math.sin(Math.PI * laid);
        object.quaternion.copy(t.from!.turn).slerp(nearerWay(t.from!.turn, _looseTurn), laid);
      }
    }

    // ----- The hands: one steadies the load, the other goes from rung to rung; coming down, both do -----
    // Each goes from what it had to what it wants next at a hand's own pace, never in a jump.
    const end = leaving + CLIMB.down;
    const going = 1 - ease(end - 0.3, 0.35);
    const holding = !t.contactDone && (t.time <= dt * 1.5 || laid > 0.6); // (not before the load has swung round to the front)
    if (holding) {
      // (Only where the hands belong is wanted here, not the reach itself.)
      const before = reaches.length;
      holdWithBothHands(object, 1);
      reaches.length = before;
    }
    for (const hand of ['left', 'right'] as const) {
      const want = _grip[hand];
      const palm = _facingPalm;
      if (holding) {
        want.copy(holdTargets[hand]);
        palm.copy(holdPalms[hand]);
      } else if (hand === 'right' && !t.contactDone) {
        object.getWorldPosition(want);
        want.x += facing.x * 0.14;
        want.z += facing.y * 0.14;
        want.y += 0.05;
        palm.set(0, -1, 0);
      } else {
        const on = step(s, hand === 'left' ? 0 : 0.5);
        const y = (t.contactDone ? 3 : 4) * s + on.at; // a rung lower coming down, clear of the face
        want.set(LADDER.x - (hand === 'left' ? 0.13 : -0.13), y - 0.02, inward(y) + 0.06 + 0.06 * on.off);
        palm.copy(_palmIn);
      }
      const now = climbHand[hand];
      want.sub(body3.set(body.x, body.y, body.z));
      if (t.time <= dt * 1.5) {
        now.at.copy(want);
        now.speed.set(0, 0, 0);
        now.palm.copy(palm);
      } else {
        // (A spring that does not overshoot: it sets off and arrives gently.)
        const W = 15;
        _spring.subVectors(want, now.at).multiplyScalar(W * W).addScaledVector(now.speed, -2 * W);
        now.speed.addScaledVector(_spring, dt);
        now.at.addScaledVector(now.speed, dt);
        now.palm.lerp(palm, 1 - Math.exp(-10 * dt)).normalize();
      }
      now.target.copy(now.at).add(body3);
      if (going > 0.001) reaches.push({ hand, target: now.target, weight: going, follow: false, palm: now.palm });
    }
  };
  const body3 = new THREE.Vector3();
  const _facingPalm = new THREE.Vector3();
  const _spring = new THREE.Vector3();
  /** Where each hand is on its way between holds, from the hero's feet. */
  const climbHand = {
    left: { at: new THREE.Vector3(), speed: new THREE.Vector3(), target: new THREE.Vector3(), palm: new THREE.Vector3(0, -1, 0) },
    right: { at: new THREE.Vector3(), speed: new THREE.Vector3(), target: new THREE.Vector3(), palm: new THREE.Vector3(0, -1, 0) },
  };
  const _palmIn = new THREE.Vector3(0, -0.3, -1).normalize();

  /** Blows along what lies on the bench, one hand keeping it still. */
  const hew = (t: UseTask) => {
    const BLOWS = 5;
    const beat = (t.time / t.seconds) * BLOWS;
    const k = beat - Math.floor(beat);
    const on = THREE.MathUtils.smoothstep(t.time, 0, 0.3) * (1 - THREE.MathUtils.smoothstep(t.time, t.seconds - 0.3, t.seconds));
    // Up slowly, down fast.
    const lift = k < 0.62 ? THREE.MathUtils.smoothstep(k, 0, 0.62) : 1 - ((k - 0.62) / 0.2) ** 2;
    const side = new THREE.Vector3(-t.toward.y, 0, t.toward.x); // the hero's right
    const work = Math.sin(beat * 1.7) * 0.12;
    _grip.right.copy(t.point).addScaledVector(side, 0.16 + work).add(new THREE.Vector3(-t.toward.x * 0.16, 0.16 + 0.32 * Math.max(0, lift), -t.toward.y * 0.16));
    _grip.left.copy(t.point).addScaledVector(side, -0.22).add(new THREE.Vector3(-t.toward.x * 0.12, 0.17, -t.toward.y * 0.12));
    reaches.push({ hand: 'right', target: _grip.right, weight: on });
    reaches.push({ hand: 'left', target: _grip.left, weight: on, palm: _down });
    const landed = Math.floor(beat + 0.18);
    if (landed > hewn && beat < BLOWS) {
      hewn = landed;
      _load.copy(t.point).addScaledVector(side, 0.1 + work);
      _load.y += 0.12;
      particles.spawnBits(_load, 5, [0xd9b37c, 0xb98d55, 0x6b4c33], 'chip');
      audio.impact('axe');
      triggerShake(0.03);
    }
    if (beat < 0.5) hewn = 0;
  };
  let hewn = 0;
  const _down = new THREE.Vector3(0, -1, 0);

  /** A thing just put down, on the last of its way to where it will lie. */
  let settling: { object: THREE.Object3D; to: THREE.Vector3; turn: THREE.Quaternion } | null = null;
  /** The two hands under the ends of a thing held in both arms. */
  /** What both hands are on, which of its ends the left is at (1 or -1, between while they change), and the frame that was. */
  const handsOn = { object: null as THREE.Object3D | null, end: 1, at: -9 };
  const HANDS_CHANGE = 7; // (2 from end to end)
  const _axis2 = new THREE.Vector3();
  let stepped = 0;
  let stepDt = 0;
  const holdTargets = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const holdPalms = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const holdWithBothHands = (object: THREE.Object3D, weight: number, follow: boolean | number = true, rising = false, wide = 0, back = 0, home = 0) => {
    if (weight <= 0.001) return;
    object.updateWorldMatrix(true, false);
    const centre = object.getWorldPosition(_dir);
    // The thing's own long axis, pointing toward the hero's left.
    const axis = _axis.set(1, 0, 0).transformDirection(object.matrixWorld);
    // (One being stood on end keeps the same hand uppermost.)
    if (rising ? axis.y < -0.2 : axis.x * Math.cos(heroYaw) - axis.z * Math.sin(heroYaw) < 0) axis.negate();
    // A door or a ladder taken from its far side comes half round in his arms, and in the middle of that its other end
    // is on his left: the hands change ends over a moment, passing at its middle, one nearer him than the other. (They
    // changed in one frame, 42 cm each.)
    const end = _axis2.set(1, 0, 0).transformDirection(object.matrixWorld).dot(axis) > 0 ? 1 : -1;
    if (handsOn.object !== object || stepped - handsOn.at > 1) handsOn.end = end;
    else if (stepped !== handsOn.at) handsOn.end += THREE.MathUtils.clamp(end - handsOn.end, -HANDS_CHANGE * stepDt, HANDS_CHANGE * stepDt);
    handsOn.object = object;
    handsOn.at = stepped;
    /** 1 with each hand at its own end, -1 with each at the other's, 0 as they pass. */
    const ended = Math.sin((Math.PI / 2) * handsOn.end) * end;
    const passing = 1 - Math.abs(ended);
    // Up in the arms it lies on the palms, hands under it and forearms forward. On the ground there
    // is no getting under it: the hands take it by its ends, a little beyond its middle line (nearer, the
    // forearm came down over the toes), and roll under as it comes up.
    const up = THREE.MathUtils.smoothstep(centre.y - body.y, 0.15, 0.6);
    const near = _near.set(-Math.sin(heroYaw), 0, -Math.cos(heroYaw));
    near.addScaledVector(axis, -near.dot(axis)).normalize();
    const apart = THREE.MathUtils.lerp(0.235, 0.17, up);
    // Above the shoulder it is pushed up from its near edge, which is as far as the arms go.
    const high = THREE.MathUtils.smoothstep(centre.y - body.y, 1.42, 1.62);
    for (const hand of ['left', 'right'] as const) {
      const out = hand === 'left' ? 1 : -1;
      const target = holdTargets[hand].copy(centre).addScaledVector(axis, apart * out * ended).addScaledVector(near, THREE.MathUtils.lerp(-0.02, 0.075, up) + 0.035 * high + 0.05 * out * passing);
      target.y += THREE.MathUtils.lerp(-0.02, -0.135, up);
      // (On the way to it, out wide of where it will be: round the knees, not through them.)
      if (wide) target.addScaledVector(axis, wide * out);
      // (Letting go: `back` toward him, and `home`, the share of the way to where the hand hangs.)
      if (back) target.addScaledVector(near, back);
      const palm = holdPalms[hand].copy(near).multiplyScalar(-0.12).addScaledVector(axis, -THREE.MathUtils.lerp(0.75, 0.22, up) * out * ended);
      palm.y += THREE.MathUtils.lerp(0.7, 1, up);
      palm.normalize();
      // A log carried as the baked lift leaves it (bakedMoves.ts) is held by its ends: a palm flat on each end face,
      // the fingers ahead, the wrist a hand's length back from the palm. Blended in and out over a moment (`endsHold`),
      // since putting it into a wall still takes it with the hands under it.
      let fingers: THREE.Vector3 | undefined;
      const ends = carried?.object === object && !rising ? endsHold : 0;
      if (ends > 0.001) {
        // Where the baked lift left the hand on it, if it was taken so; else a palm on each end face.
        const kept = endGrip[hand];
        const turn = object.getWorldQuaternion(_endTurn);
        const endTarget = kept ? _endAt.copy(kept.wrist).applyMatrix4(object.matrixWorld) : _endAt.copy(centre).addScaledVector(axis, (0.33 + 0.024) * out).addScaledVector(near, 0.07);
        target.lerp(endTarget, ends);
        palm.lerp(kept ? _endPalm.copy(kept.palm).applyQuaternion(turn) : _endPalm.copy(axis).multiplyScalar(-out), ends).normalize();
        if (ends > 0.5) fingers = kept ? kept.fingers.clone().applyQuaternion(turn) : near.clone().negate().addScaledVector(_UP, 0.3).normalize();
      }
      if (home > 0 && animator) target.lerp(animator.torsoToWorld(animator.clipHand(hand, _handHome), _handHome), home);
      reaches.push({ hand, target, weight, follow, palm, fingers });
    }
  };
  const _endAt = new THREE.Vector3();
  const _handHome = new THREE.Vector3();
  const _bakedCarry = new THREE.Vector3();
  const _endTurn = new THREE.Quaternion();
  const _endPalm = new THREE.Vector3();
  /** Where the baked lift left each hand on the log, in the log's own frame: the wrist, and which way the fingers point. */
  const endGrip: Partial<Record<'left' | 'right', { wrist: THREE.Vector3; fingers: THREE.Vector3; palm: THREE.Vector3 }>> = {};
  const noteEndGrip = (object: THREE.Object3D) => {
    object.updateWorldMatrix(true, false);
    const inverse = object.matrixWorld.clone().invert();
    const turn = object.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const hand of ['left', 'right'] as const) {
      const bone = animator?.handBone(hand);
      const knuckle = bone?.children.find((c) => /Middle1$/.test(c.name));
      if (!bone || !knuckle) return;
      const wrist = bone.getWorldPosition(new THREE.Vector3());
      const fingers = knuckle.getWorldPosition(new THREE.Vector3()).sub(wrist).normalize().applyQuaternion(turn);
      // The palm faces in along the log, toward its middle.
      const palm = new THREE.Vector3(wrist.clone().applyMatrix4(inverse).x > 0 ? -1 : 1, 0, 0);
      endGrip[hand] = { wrist: wrist.applyMatrix4(inverse), fingers, palm };
    }
  };
  /** How far a carried log is held by its ends rather than with the hands under it, 0..1, eased (see holdWithBothHands). */
  let endsHold = 0;
  /** How much the game draws the hands onto a carried thing, 0..1: none while a baked move has them, eased in and out. */
  let drawHands = 1;
  const _near = new THREE.Vector3();
  const _axis = new THREE.Vector3();

  /** How far to one side of a thing on the ground the hero stands to pick it up, and how far short of it, in metres. */
  const LOW_REACH_ASIDE = 0.32;
  const LOW_REACH_AHEAD = 0.26;
  /** The wrist stops this far short of what is reached for, so the palm arrives on it. */
  const REACH_WRIST_BACK = 0.09;

  /**
   * A long thing's length and girth along its own long axis (x), in its own frame, from the vertices of its shape.
   * (Not from a box of it turned into the world and back: a log lying askew had its ends measured 6 to 7 cm further
   * out than they are, and was refused with both palms flat on it. docs/hero-moves.md, "the log not taken".)
   */
  const extents = new WeakMap<THREE.Object3D, { lo: number; hi: number; radius: number; cy: number; cz: number }>();
  const extentAlong = (object: THREE.Object3D) => {
    const known = extents.get(object);
    if (known) return known;
    object.updateWorldMatrix(true, true);
    const inverse = object.matrixWorld.clone().invert();
    const toLocal = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const points: THREE.Vector3[] = [];
    object.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      toLocal.multiplyMatrices(inverse, mesh.matrixWorld);
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) points.push(v.fromBufferAttribute(pos, i).applyMatrix4(toLocal).clone());
    });
    const [lo, hi] = points.reduce(([a, b], p) => [Math.min(a, p.x), Math.max(b, p.x)], [Infinity, -Infinity]);
    // Its girth and axis from its two end faces only: a stub of a branch along it made the log 28 cm across, not 22,
    // and a palm 12 cm off the side of a face counted as on it. (Nor is its axis its origin.)
    const face = new THREE.Box3();
    for (const p of points) if (p.x < lo + 0.02 || p.x > hi - 0.02) face.expandByPoint(p);
    const out = { lo, hi, radius: Math.max(face.max.y - face.min.y, face.max.z - face.min.z) / 2, cy: (face.min.y + face.max.y) / 2, cz: (face.min.z + face.max.z) / 2 };
    extents.set(object, out);
    return out;
  };
  /**
   * Where each palm is against its end of a long thing: the way from the palm's middle to the nearest point of that
   * end's face (in the world), and whether it is touching (within `PALM_ON` of it). The thing's ends from its own shape
   * along its long axis (x), each palm's middle from the hand's bones.
   */
  const PALM_ON = 0.04;
  const palmGaps = (object: THREE.Object3D) => {
    object.updateWorldMatrix(true, true);
    const inverse = object.matrixWorld.clone().invert();
    const { lo, hi, radius, cy, cz } = extentAlong(object);
    const hands = { left: { gap: new THREE.Vector3(), cm: Infinity, outward: 1, inside: false }, right: { gap: new THREE.Vector3(), cm: Infinity, outward: 1, inside: false } };
    for (const hand of ['left', 'right'] as const) {
      const bone = animator?.handBone(hand);
      const knuckle = bone?.children.find((c) => /Middle1$/.test(c.name));
      if (!bone || !knuckle) continue;
      const world = bone.getWorldPosition(new THREE.Vector3()).lerp(knuckle.getWorldPosition(new THREE.Vector3()), 0.6);
      const palm = world.clone().applyMatrix4(inverse);
      // The nearer end face, and the nearest point of it: on the face, no further out than its rim.
      const face = Math.abs(palm.x - lo) < Math.abs(palm.x - hi) ? lo : hi;
      const round = Math.hypot(palm.y - cy, palm.z - cz);
      const k = round > radius ? radius / round : 1;
      const onFace = new THREE.Vector3(face, cy + (palm.y - cy) * k, cz + (palm.z - cz) * k).applyMatrix4(object.matrixWorld);
      hands[hand].gap.subVectors(onFace, world);
      hands[hand].cm = Math.hypot(palm.x - face, Math.max(0, round - radius));
      hands[hand].outward = face === lo ? -1 : 1;
      // Pressed into it past its face: that hand is on it, and pushing.
      hands[hand].inside = palm.x > lo && palm.x < hi && round < radius;
    }
    return hands;
  };
  /** How far the palm furthest from its end of a long thing is from that end's face, in metres. */
  const palmsOffEnds = (object: THREE.Object3D): number => {
    const g = palmGaps(object);
    return Math.max(g.left.cm, g.right.cm);
  };
  /**
   * Putting it right at the touch, as a person does when his hands come down a little off: what can be mended by a
   * small push or pull of the log along its length is, but only by a hand that is on the face it pushes (nothing is
   * moved that is not touched); the rest by a shuffle of his feet. Past what a shuffle mends (`SETTLE_MOST`), he does
   * not take it. Returns whether a settle was begun.
   */
  /** How far he is to turn to be square to what he is using (the way `toward`), in radians. */
  const squareBy = (t: UseTask) => {
    const off = Math.atan2(t.toward.x, t.toward.y) - heroYaw;
    return Math.atan2(Math.sin(off), Math.cos(off));
  };
  const SETTLE_MOST = 0.18;
  const beginSettle = (t: UseTask, object: THREE.Object3D): boolean => {
    if ((t.settle?.tries ?? 0) >= 3) return false;
    // Turned off square first: he turns his feet square under him (and is judged again after). Turned, one palm is
    // ahead of its face and the other behind, which looks like a log of the wrong length and is otherwise refused.
    const turn = squareBy(t);
    if (Math.abs(turn) > 0.03) {
      const p = object.getWorldPosition(new THREE.Vector3());
      t.settle = { time: 0, seconds: THREE.MathUtils.clamp(0.25 + Math.abs(turn) * 1.2, 0.3, 0.6), log: p.clone(), logTo: p.clone(), body: new THREE.Vector2(body.x, body.z), bodyTo: new THREE.Vector2(t.stand.x, t.stand.y), yaw: heroYaw, yawTo: heroYaw + turn, tries: (t.settle?.tries ?? 0) + 1 };
      animator?.setPerformanceRate(0);
      return true;
    }
    const g = palmGaps(object);
    // What both hands are off by alike can be mended by moving him or it; what they differ by (a log longer or
    // shorter than his grip) cannot.
    const both = g.left.gap.clone().add(g.right.gap).multiplyScalar(0.5);
    const apart = g.left.gap.clone().sub(g.right.gap).length() / 2;
    (window as unknown as Record<string, unknown>).__SETTLE_REFUSED__ = { leftCm: g.left.gap.toArray().map((v) => +(v * 100).toFixed(1)), rightCm: g.right.gap.toArray().map((v) => +(v * 100).toFixed(1)), apartCm: +(apart * 100).toFixed(1), tries: t.settle?.tries ?? 0 };
    // (A thing with no shape has no ends to hold: it is left. Waited on, he stood in the lift for ever.)
    if (!Number.isFinite(apart) || apart > PALM_ON || Math.hypot(both.x, both.z) > SETTLE_MOST || Math.abs(both.y) > 0.08) return false;
    object.updateWorldMatrix(true, false);
    const axis = _axis.set(1, 0, 0).transformDirection(object.matrixWorld).setY(0).normalize();
    const along = both.x * axis.x + both.z * axis.z;
    // The log is slid towards the hands (the way opposite to `both`, which runs from palm to face) by a hand on the
    // face it pushes: a hand pushing a face away is one whose palm is pressed into it, or touching it.
    // (The log goes -along; a hand pushes it that way from the face whose outward way is the other.)
    const pushedBy = Math.abs(along) < 0.005 ? undefined : (['left', 'right'] as const).find((h) => (g[h].cm <= PALM_ON || g[h].inside) && g[h].outward * -along < 0);
    const logBy = pushedBy ? axis.clone().multiplyScalar(-along) : new THREE.Vector3();
    const bodyBy = both.clone().setY(0).sub(pushedBy ? axis.clone().multiplyScalar(along) : new THREE.Vector3());
    const p = object.getWorldPosition(new THREE.Vector3());
    t.settle = {
      time: 0,
      seconds: THREE.MathUtils.clamp(0.25 + Math.hypot(both.x, both.z) * 2.5, 0.3, 0.7),
      log: p.clone(),
      logTo: p.clone().add(logBy),
      body: new THREE.Vector2(body.x, body.z),
      bodyTo: new THREE.Vector2(body.x + bodyBy.x, body.z + bodyBy.z),
      yaw: heroYaw,
      yawTo: heroYaw,
      tries: (t.settle?.tries ?? 0) + 1,
    };
    animator?.setPerformanceRate(0);
    return true;
  };
  (window as unknown as Record<string, unknown>).__PALMS_OFF__ = palmsOffEnds;

  /** Runs once when an action reaches its contact moment. */
  /**
   * How far a thing is from where the baked move has it at the moment of touch, from his feet, in metres. With him on
   * his spot that is how far his hands are from where they close on it: the move put them there on the thing as it
   * was made (for the slime: the lab's palms are on its skin, and a palm measured from the hand's bones read 7 cm off
   * with the hands just so). The one touch check any baked use can have (docs/baked-uses.md).
   */
  /** How far a baked lift moves the hands onto a log that does not lie where the move was made with it (see its use). */
  const SHIFT_MOST = new URLSearchParams(location.search).has('noshift') ? 0 : 0.16; // (`?noshift`: as before, to compare)
  /** How far each hand is moved from where the move has it onto its end of the log, and as much of that as it has now. */
  const handShift = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const palmPlace = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const handShiftNow = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  /** Where each baked log move has his palms at the touch, by its clip (logHands.ts). */
  const palmsMade = new Map<string, HandPair | null>();
  const _madeAt = new THREE.Vector3();
  /** A slime hopping up into his hands as he takes it: where it hopped from, and how long ago. */
  let slimeHop: { from: THREE.Vector3; time: number } | null = null;
  const SLIME_HOP = 0.3;
  /** Where a baked slime pick-up draws each wrist, beside the slime (see its use). */
  const slimeGrip = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const offWhereMade = (t: UseTask, prop: string, middle: THREE.Vector3): number => {
    const move = t.clip ? bakedLogMoves.get(t.clip) : undefined;
    const made = move && t.baked && bakedPropAt(t.clip!, prop, t.baked.contact * move.duration, new THREE.Vector3());
    if (!made) return Infinity;
    made.applyAxisAngle(_UP, heroYaw).add(_dir.set(body.x, drawY, body.z));
    return made.distanceTo(middle);
  };
  const slimeMiddle = (slime: Slime) => slime.object.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, slime.body.height / 2, 0));
  const onContact = (t: UseTask) => {
    const slime = slimeOf.get(t.usable);
    if (slime && t.action === 'lift') {
      const off = offWhereMade(t, 'slime', slimeMiddle(slime));
      if (off > 0.05) {
        console.warn(`not taken: the slime is ${(off * 100).toFixed(1)} cm from where his hands close (he is ${(Math.hypot(t.stand.x - body.x, t.stand.y - body.z) * 100).toFixed(1)} cm from his spot)`);
        reportMiss('slime', { offCm: +(off * 100).toFixed(1), fromSpotCm: +(Math.hypot(t.stand.x - body.x, t.stand.y - body.z) * 100).toFixed(1) });
        return;
      }
      (window as unknown as Record<string, unknown>).__TAKEN_OFF__ = off;
      if (equipment?.held) holdTool(null);
      carriedSlime = slime;
      slimeHop = { from: slime.object.position.clone(), time: 0 };
      waitingSlime = null;
      slimes?.hold?.(slime, 'carried');
      t.usable.taken = true;
      audio.liftOrDrop(true);
      refreshStance();
      return;
    }
    if (slime && t.action === 'drop') {
      // On the ground where his hands have put it, facing him.
      const at = slime.object.position;
      slime.placeAt(at.x, at.z, heroYaw + Math.PI);
      carriedSlime = null;
      slimes?.hold?.(slime, null);
      audio.liftOrDrop(false);
      refreshStance();
      return;
    }
    if (t.action === 'lift' && t.usable.object && carryAnchor) {
      // Both hands must be under it. Taken up: from here it rides in front of the chest (and eases into place there).
      // (Something big can be taken hold of anywhere along it, so it need not be just there.)
      const near = t.usable.material === 'ladder' || t.usable.material === 'door' ? 0.25 : 0.12;
      // (A baked lift has the hands on its ends by the move itself, and nothing drew them to targets: it is taken only
      // if both palms are on its end faces, measured on the log as it is. Nothing is taken that is not touched.)
      if (bakedContact.has(t.clip ?? '')) {
        const off = palmsOffEnds(t.usable.object);
        if (off > PALM_ON) {
          if (beginSettle(t, t.usable.object)) return;
          const turnedBy = Math.atan2(Math.sin(Math.atan2(t.toward.x, t.toward.y) - heroYaw), Math.cos(Math.atan2(t.toward.x, t.toward.y) - heroYaw));
          console.warn(`not taken: a palm is ${(off * 100).toFixed(1)} cm from its end of the ${t.usable.label} (he is ${(Math.hypot(t.stand.x - body.x, t.stand.y - body.z) * 100).toFixed(1)} cm from his spot, turned ${((turnedBy * 180) / Math.PI).toFixed(1)}° from square)`);
          reportMiss(t.usable.label, {
            palmCm: +(off * 100).toFixed(1),
            fromSpotCm: +(Math.hypot(t.stand.x - body.x, t.stand.y - body.z) * 100).toFixed(1),
            offSquareDeg: +((turnedBy * 180) / Math.PI).toFixed(1),
            actBeganFromSpotCm: t.actFrom ? +(Math.hypot(t.stand.x - t.actFrom.x, t.stand.y - t.actFrom.z) * 100).toFixed(1) : null,
            settle: (window as unknown as Record<string, unknown>).__SETTLE_REFUSED__ ?? null,
          });
          return;
        }
        // (For the checks: how far the further palm was from its face as it was taken. scripts/runs/log-sweep.js)
        (window as unknown as Record<string, unknown>).__TAKEN_OFF__ = off;
      } else {
        const under = arrived(`lift ${t.usable.label}, left`, 'left', holdTargets.left, near);
        if (!arrived(`lift ${t.usable.label}, right`, 'right', holdTargets.right, near) || !under) return;
      }
      if (equipment?.held) holdTool(null);
      carryAnchor.attach(t.usable.object);
      t.usable.taken = true;
      carried = t.usable;
      audio.liftOrDrop(true);
    } else if (t.action === 'eat') {
      const fruit = t.usable.fruit;
      const hand = animator?.handBone(t.hand);
      if (fruit && food && hand && fruit.ripe >= 1 && !fruit.with) {
        inHand = fruit;
        // Between finger and thumb, just past the wrist.
        food.pluck(fruit, () => hand.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.09, 0).applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()))));
        particles.spawnBits(fruit.at, 3, [0x6f8f42, 0x8aa050], 'leaf', 0.08);
      }
    } else if (t.action === 'work') {
      news = { text: house.made(), time: 5 };
      particles.spawnBits(t.point, 16, [0xd9b37c, 0xb98d55, 0x6b4c33], 'chip', 0.5);
      audio.pickup();
    } else if ((t.action === 'place' || t.action === 'climb') && t.site && t.usable.object) {
      // (The hands should have gone all the way with it: kept for the checks.)
      for (const hand of ['left', 'right'] as const) arrived(`place ${t.usable.label}, ${hand}`, hand, holdTargets[hand], 0.12);
      // From here on it is part of the house.
      t.usable.object.removeFromParent();
      t.usable.object = house.place(t.site.slot, t.site.side, t.usable.species ?? 'oak');
      level.usables.splice(level.usables.indexOf(t.usable), 1);
      carried = null;
      audio.liftOrDrop(false);
    } else if (t.action === 'drop' && t.usable.object) {
      // Set down on the ground just ahead, where it can be lifted again.
      // It is let down the last of the way, not put there in one frame: the hands are under it,
      // and a thing that jumps to the ground takes them with it.
      const object = t.usable.object;
      level.group.attach(object);
      // Set down by a recording, it goes down where the hands have it, not 45 cm ahead: sent there, it took the
      // hands and the chest after it (41 cm from the wrists, measured).
      if (t.clip && bakedContact.has(t.clip)) {
        object.getWorldPosition(_dir);
        t.point.set(_dir.x, t.point.y, _dir.z);
      }
      settling = { object, to: t.point.clone(), turn: wayFor(t.usable, object.quaternion, new THREE.Quaternion().setFromEuler(new THREE.Euler(t.usable.material === 'door' ? Math.PI / 2 : 0, heroYaw, 0, 'YXZ'))).clone() };
      t.usable.height = t.point.y - body.y; // wherever it was lifted from, it lies on the ground now
      t.usable.x = t.point.x;
      t.usable.z = t.point.z;
      t.usable.taken = false;
      carried = null;
      audio.liftOrDrop(false);
      particles.spawnDust(t.point.x, body.y, t.point.z, 3, 0.7);
    } else if (t.action === 'reach' && t.usable.kind === 'item' && t.usable.object) {
      // The item changes hands, if the hand is on it: from here on it moves with the hand.
      if (!arrived(`pick up ${t.usable.label}`, t.hand, reachTarget, ARRIVE + 0.03)) return;
      animator?.handBone(t.hand)?.attach(t.usable.object);
      t.usable.taken = true;
      audio.pickup();
    }
  };
  /** The hero's mouth, as last drawn. */
  const _headTurn = new THREE.Quaternion();
  const heroMouth = (out: THREE.Vector3): THREE.Vector3 => {
    const head = animator?.bone('Head');
    if (!head) return out.set(body.x, body.y + 1.2, body.z);
    head.getWorldQuaternion(_headTurn);
    return out.set(0, 0.035, 0.115).applyQuaternion(_headTurn).add(head.getWorldPosition(_mouthAt));
  };
  const _mouthAt = new THREE.Vector3();
  const _ahead = new THREE.Vector3();
  const _mouth = new THREE.Vector3();
  const _handTo = new THREE.Vector3();
  const _palmTo = new THREE.Vector3();
  let sips = 0;
  /**
   * Walking into a trunk or a wall, a hand goes out to it, flat against it at shoulder height: the
   * hero is stopped by something, not by nothing. Only with a hand to spare and nothing else to do.
   */
  let brace = 0;
  let braceHand: Hand = 'right';
  const braceAt = new THREE.Vector3();
  const bracePalm = new THREE.Vector3();
  const _surface = new THREE.Vector3();
  const braceAgainst = (dt: number, speed: number, busy: boolean) => {
    let found = false;
    const free = !busy && !task && !carried && !toolSwitch && downTime < 0 && controller.state !== 'attack' && controller.state !== 'dodge' && controller.state !== 'hit';
    if (free && move.lengthSq() > 0.09 && speed < 0.7) {
      let best = 0.62;
      for (const b of level.blockers) {
        if (b.y1 - body.y < 1.0 || b.y0 > body.y + 0.9) continue;
        const [cx, cz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
        if (Math.abs(cx - body.x) > 3 || Math.abs(cz - body.z) > 3) continue;
        // The nearest point of its side: round things are round, the rest are boxes.
        if (b.round !== undefined) {
          const d = Math.hypot(body.x - cx, body.z - cz) || 1;
          const r = b.surface ?? b.round;
          _surface.set(cx + ((body.x - cx) / d) * r, 0, cz + ((body.z - cz) / d) * r);
        } else {
          _surface.set(THREE.MathUtils.clamp(body.x, b.x0, b.x1), 0, THREE.MathUtils.clamp(body.z, b.z0, b.z1));
        }
        const [dx, dz] = [_surface.x - body.x, _surface.z - body.z];
        const gap = Math.hypot(dx, dz);
        if (gap < 0.05 || gap - body.radius > best) continue;
        // In front, and where the hero is trying to go.
        if ((dx * facing.x + dz * facing.y) / gap < 0.6 || (dx * move.x + dz * move.y) / (gap * move.length()) < 0.5) continue;
        best = gap - body.radius;
        found = true;
        const left = (dx * facing.y - dz * facing.x) / gap > 0.15;
        braceHand = equipment?.held ? 'left' : left ? 'left' : 'right';
        // Not straight ahead, where the hero stands too close for the arm to go out (it folded against the
        // chest), but round toward that hand's side: the arm reaches out and the palm lies on the flank.
        const sideways = braceHand === 'left' ? 1 : -1;
        const [lx, lz] = [facing.y * sideways, -facing.x * sideways];
        if (b.round !== undefined) {
          const [ox, oz] = [_surface.x - cx, _surface.z - cz];
          const [c, sn] = [Math.cos(0.75), Math.sin(0.75)];
          // (Round toward the hand's side, whichever way that is.)
          const [ax, az] = [ox * c - oz * sn, ox * sn + oz * c];
          const [bx, bz] = [ox * c + oz * sn, -ox * sn + oz * c];
          const pick = (ax * lx + az * lz) > (bx * lx + bz * lz) ? [ax, az] : [bx, bz];
          _surface.set(cx + pick[0], 0, cz + pick[1]);
        } else {
          _surface.set(THREE.MathUtils.clamp(_surface.x + lx * 0.26, b.x0, b.x1), 0, THREE.MathUtils.clamp(_surface.z + lz * 0.26, b.z0, b.z1));
        }
        const [ex, ez] = [_surface.x - body.x, _surface.z - body.z];
        const reach = Math.hypot(ex, ez) || 1;
        const height = THREE.MathUtils.clamp(body.y + 1.12, b.y0 + 0.2, b.y1 - 0.1);
        // The wrist a hand's length back from where the palm lies on it.
        braceAt.set(_surface.x - (ex / reach) * 0.08, height, _surface.z - (ez / reach) * 0.08);
        bracePalm.set(ex / reach, 0, ez / reach);
      }
    }
    brace += ((found ? 1 : 0) - brace) * (1 - Math.exp(-(found ? 7 : 5) * dt));
    if (brace > 0.01) reaches.push({ hand: braceHand, target: braceAt, weight: brace * 0.9, palm: bracePalm, follow: false });
  };
  /**
   * An animal close by that is moving, in front or to the side (not behind): the nearest. Once looked at,
   * it is watched for a second or two after it stops, and then let go.
   */
  let watched: { one: Critter; until: number } | null = null;
  let watchClock = 0;
  const animalInView = (dt: number): Critter | null => {
    watchClock += dt;
    let best: Critter | null = null;
    let bestScore = Infinity;
    for (const { herd } of herds) {
      for (const one of herd.list) {
        if (!one.object.visible) continue;
        const [dx, dz] = [one.body.x - body.x, one.body.z - body.z];
        const d = Math.hypot(dx, dz);
        if (d > 7 || d < 0.6 || (dx * facing.x + dz * facing.y) / d < -0.2) continue;
        const moving = Math.hypot(one.body.vx, one.body.vz) > 0.25 || one.air > 0.05;
        if (!moving && watched?.one !== one) continue;
        if (d < bestScore) [best, bestScore] = [one, d];
      }
    }
    if (best && (Math.hypot(best.body.vx, best.body.vz) > 0.25 || best.air > 0.05)) watched = { one: best, until: watchClock + 1.6 };
    if (watched && watchClock > watched.until) watched = null;
    return watched?.one ?? null;
  };
  /**
   * Waist deep, the hands come up out of the water and a little out to the sides, for balance, and
   * swing less: a person wading holds them over the water, not trailing in it.
   */
  let dryHands = 0;
  const dryAt = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const keepHandsDry = (dt: number, busy: boolean) => {
    const deep = depthAt(body.x, body.z);
    const wanted = busy || task || carried || toolSwitch || downTime >= 0 ? 0 : THREE.MathUtils.smoothstep(deep, 0.3, 0.55);
    dryHands += (wanted - dryHands) * (1 - Math.exp(-4 * dt));
    if (dryHands < 0.01) return;
    // In the torso's own space (left is +x, forward +z, from where the feet would be): just over the water.
    const over = THREE.MathUtils.clamp(deep + 0.16, 0.7, 1.0);
    for (const hand of ['left', 'right'] as const) {
      if (hand === 'right' && equipment?.held) continue;
      const side = hand === 'left' ? 1 : -1;
      const sway = Math.sin(sceneryTime * 2.5 + side) * 0.02;
      dryAt[hand].set(side * 0.36, over + sway, 0.12);
      reaches.push({ hand, target: dryAt[hand], weight: dryHands * 0.75, space: 'torso', palm: _palmDown, resting: true });
    }
  };
  const _palmDown = new THREE.Vector3(0, -1, 0);
  /** How far the cupped hand has come up to the mouth, 0..1: the head comes up to meet it. */
  let drinkUp = 0;
  /** Plucked, and not yet eaten. */
  let inHand: Fruit | null = null;
  /** Where the hand and the body are in an eat or a drink, from its key poses (see interaction.ts). */
  const usePose = newPose();
  const anchors: Anchors = { thing: new THREE.Vector3(), mouth: new THREE.Vector3(), rest: new THREE.Vector3(), ahead: new THREE.Vector3(), hand: 'right' };
  let lastProgress = 0;
  /** Runs one of the interactions in interaction.ts: places the hand, shapes the body, and returns what happened since last frame. */
  const interact = (def: InteractionDef, t: UseTask, p: number, height: number): string[] => {
    anchors.hand = t.hand;
    anchors.ahead.set(t.toward.x, 0, t.toward.y).normalize();
    anchors.thing.copy(t.point);
    heroMouth(anchors.mouth);
    if (animator) animator.torsoToWorld(animator.clipHand(t.hand, anchors.rest), anchors.rest);
    poseAt(def, p, anchors, usePose);
    if (usePose.weight > 0.001) reaches.push({ hand: t.hand, target: usePose.target.clone(), weight: usePose.weight, palm: usePose.palm?.clone(), fingers: usePose.fingers?.clone(), gripWeight: usePose.turn, follow: 1 - usePose.atMouth });
    const plan = planPosture(height, effort(massOf(t.usable)));
    crouch = plan.crouch * usePose.down;
    leanForward = plan.lean * usePose.down * usePose.bend;
    handPose = usePose.pose;
    const events = eventsBetween(def, p < lastProgress ? -1 : lastProgress, p);
    lastProgress = p;
    return events;
  };
  /** The shape of the hand in use in an eat or a drink, as its key poses say. */
  let handPose: HandPoseName = 'relaxed';
  /** A fruit from the bush to the mouth. */
  const eat = (t: UseTask, p: number) => {
    for (const event of interact(EAT, t, p, t.usable.height)) {
      if (event === 'swallow' && t.usable.fruit?.with) {
        food!.swallow(t.usable.fruit);
        audio.munch(1, 0.5);
        // (Eating is lived: the reader gives experience for each new food, features.ts.)
        happenings.tell({ kind: 'ate', what: t.usable.fruit.bush.kind === 'red' ? 'red berries' : 'blue berries' });
      }
      if (event === 'gulp') audio.gulp(0.7);
    }
  };
  /** Down at the edge, and up to the mouth with a cupped hand, twice. */
  const drink = (t: UseTask, p: number) => {
    const events = interact(DRINK, t, p, t.point.y - body.y);
    drinkUp = usePose.atMouth;
    restOnKnee(t.hand, crouch);
    for (const event of events) {
      if (event === 'gulp') audio.gulp(1);
      else {
        const lifting = event === 'lift';
        water.disturb(t.point.x, t.point.z, 0.12, lifting ? -0.03 : 0.04);
        audio.splash(lifting ? 0.5 : 0.35, 0.1);
        if (lifting) spray(t.point.x, t.point.z, 4, 0.35);
      }
      breath = Math.max(0, breath - 0.25); // (it settles one's breath)
    }
  };

  /**
   * Down on one's heels, the hand that is not doing anything goes beside its knee, as a person's does:
   * it steadies the body, and keeps the arm off the thigh that comes up under it. A hand holding a tool
   * does the same, which keeps the tool still (left to hang, it was pushed about by the legs: 10 cm
   * jumps). Only as far as the hero is down.
   */
  const kneeAt = new THREE.Vector3();
  const kneeHands = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  /**
   * Beside the knee, on its outside, hanging loose: an arm there comes down outside the thigh, never over it.
   * (On the top of the knee, a deep squat's level thigh had the forearm 5 cm in it; on the ground ahead, the hand met the toes.)
   */
  const kneeSide = (hand: Hand, out: THREE.Vector3): boolean => {
    if (!animator?.kneePoint(hand, kneeAt)) return false;
    const away = (hand === 'left' ? 1 : -1) * 0.2;
    out.set(kneeAt.x + Math.cos(heroYaw) * away, Math.max(body.y + 0.12, kneeAt.y - 0.02), kneeAt.z - Math.sin(heroYaw) * away);
    return true;
  };
  const restOnKnee = (busy: Hand, down: number) => {
    const free: Hand = busy === 'right' ? 'left' : 'right';
    const weight = THREE.MathUtils.smoothstep(down, 0.25, 0.7);
    if (weight < 0.01 || !kneeSide(free, kneeHands[free])) return;
    reaches.push({ hand: free, target: kneeHands[free], weight: weight * 0.7, resting: true });
  };

  const finishUse = (t: UseTask) => {
    if (t.usable.kind === 'item' && t.usable.taken) {
      t.usable.object?.removeFromParent(); // into the bag
      const tool = PLACEHOLDER_TOOLS.find((d) => d.id === t.usable.tool);
      if (tool && equipment) {
        equipment.carry(tool); // or onto the belt
        animator?.setObstacles(equipment.obstacles());
        house.foundTool(tool.id);
        audio.toolEquip(tool.id, true);
        news = { text: 'An old axe, still sharp enough · Q to take it in hand', time: 6 };
      }
    }
    task = null;
  };

  /** What the animator should look at, reach for and how the body is shaped, this frame. */
  const lookTarget = new THREE.Vector3();
  const reaches: ReachSpec[] = [];
  const reachTarget = new THREE.Vector3();
  const palm = new THREE.Vector3();
  let crouch = 0;
  let leanForward = 0;
  let twist = 0;
  let heroYaw = Math.PI / 2;

  const switchGrip = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const switchLocal = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const switchPoint = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const _toolTip = new THREE.Vector3();
  const _toolBase = new THREE.Vector3();
  const _gripL = new THREE.Vector3();
  const _gripLLocal = new THREE.Vector3();
  const rest = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  /** How the right hand must be turned for the tool in it to lie where the tool hangs: in the world, and in the torso's space. */
  const switchAim = new THREE.Quaternion();
  const switchAimLocal = new THREE.Quaternion();
  const switchHold = new THREE.Quaternion();
  const switchRest = new THREE.Quaternion();
  const switchHung = new THREE.Quaternion();
  const toolTurn = new ToolTurn();
  /** The point of the right hand that holds a handle, in the hand bone's own space. */
  const switchAt = new THREE.Vector3();

  /** What is carried, in the hero's own frame: where, which way up, and how far its weight has sunk it. */
  const load = { object: null as THREE.Object3D | null, at: new THREE.Vector3(), turn: new THREE.Quaternion(), sink: 0, speed: 0, settled: 0, chest: null as number | null, aside: 0, middle: 0 };
  /** Held against the chest, forearms level and elbows at the sides. */
  const CARRIED_AT = new THREE.Vector3(0, 1.03, 0.31);
  let tryPosture: { crouch: number; lean: number } | null = null;
  /** Where the chest is, in the hero's own frame, when he stands: what is carried keeps its place from it. */
  let chestStood: THREE.Vector3 | null = null;
  /** Taken as a recorded lift or setting down begins, while he still stands. */
  const noteChest = () => {
    if (!carryAnchor) return;
    chestStood ??= new THREE.Vector3();
    carryAnchor.getWorldPosition(chestStood).sub(_dir.set(body.x, drawY, body.z)).applyAxisAngle(_UP, -heroYaw);
  };
  const _UP = new THREE.Vector3(0, 1, 0);
  const _AHEAD = new THREE.Vector3(0, 0, 1);
  const _swayTurn = new THREE.Quaternion();
  const _spot = new THREE.Vector3();
  /** Steers the hero through a use. Returns true while the use owns the hero's movement. */
  const runTask = (dt: number): boolean => {
    const t = task;
    if (!t) return false;
    t.time += dt;
    if (t.phase === 'approach') {
      const dx = t.stand.x - body.x;
      const dz = t.stand.y - body.z;
      const dist = Math.hypot(dx, dz);
      // (A baked use is made from one spot: he walks all the way there, giving up only if he makes no headway. Given
      // up after 2.5 s wherever he was, he began a lift a metre short and was slid onto it in a third of a second.)
      const baked = !!t.baked;
      if (baked) {
        if (t.time === dt) t.best = dist;
        if (dist < (t.best ?? Infinity) - 0.05) [t.best, t.since] = [dist, t.time];
      }
      const goOn = baked ? t.time - (t.since ?? 0) < 1.5 : t.time < 2.5;
      if (baked && dist > 0.25 && !goOn) {
        task = null; // could not get to it
        return false;
      }
      if (dist > 0.07 && goOn) {
        // Ease in over the last half metre and start blending toward the target facing so there is no robotic stop-and-turn.
        const pace = Math.min(1, dist / 0.5 + 0.22) * (locomotion.walkSpeed / locomotion.runSpeed);
        move.set(dx, dz).multiplyScalar(pace / dist);
        if (dist < 0.45) {
          const blend = 1 - dist / 0.45;
          facing.lerp(t.toward, THREE.MathUtils.clamp(blend * 0.5 + 0.15, 0, 1)).normalize();
        }
      } else {
        t.phase = 'turn';
        t.time = 0;
      }
      return true;
    }
    move.set(0, 0);
    if (t.phase === 'turn') {
      if ((t.site || t.action === 'lift') && Math.hypot(t.stand.x - body.x, t.stand.y - body.z) > 0.3) {
        task = null; // could not get to it
        return false;
      }
      // (Eased round, not set: told to face it at once, the body set off turning at full rate, and what
      // was carried in the arms was left behind, a jolt in the hands.)
      if (carried) facing.lerp(t.toward, 1 - Math.exp(-6 * dt)).normalize();
      else facing.copy(t.toward);
      const off = Math.atan2(t.toward.x, t.toward.y) - heroYaw;
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.14 || t.time > 0.65) {
        t.phase = 'act';
        t.time = 0;
        sips = 0;
        if (t.clip) {
          const isBaked = bakedContact.has(t.clip);
          // (The move has the hands from its first frame: nothing is drawing them, and they are on the ends.)
          if (isBaked) [drawHands, endsHold] = [0, 1];
          animator?.perform(t.clip, { fadeOut: isBaked ? 0.4 : undefined });
          // A baked lift is held at its moment of taking hold until the game has judged the hands there (onContact).
          if (t.baked) animator?.stopAt(t.baked.contact);
          noteChest();
          t.seconds = Infinity; // the clip decides when it is over
        }
      }
      return true;
    }

    // ----- act -----
    // A baked move was made with the thing just so far ahead of his feet: he settles onto that spot over the first
    // moment of it (he stops a few centimetres short walking up; left there, his hands met the log 4 cm out).
    // And square to it: the turn before may end up to 8° off, and each degree puts one palm 0.6 cm ahead of its face
    // and the other 0.6 cm behind, which no slide of the log mends. From where he began to just there, eased, so that
    // he is on it exactly (eased by a share each frame, he was still 2.3 cm off when his hands came down).
    if (t.baked && t.time < 0.4 + dt) {
      t.actFrom ??= { x: body.x, z: body.z, yaw: heroYaw };
      const u = THREE.MathUtils.smootherstep(Math.min(1, t.time / 0.35), 0, 1);
      const turn = Math.atan2(t.toward.x, t.toward.y) - t.actFrom.yaw;
      body.x = t.actFrom.x + (t.stand.x - t.actFrom.x) * u;
      body.z = t.actFrom.z + (t.stand.y - t.actFrom.z) * u;
      heroYaw = t.actFrom.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * u;
    }
    // Held at the touch while he puts it right (beginSettle): the log slid by the hand on its face, or his feet
    // shuffled, eased in and out; then it is tried again.
    const st = t.settle;
    if (st && st.time < st.seconds && t.usable.object) {
      st.time += dt;
      const u = THREE.MathUtils.smootherstep(Math.min(1, st.time / st.seconds), 0, 1);
      const object = t.usable.object;
      if (st.logTo.distanceToSquared(st.log) > 1e-8) {
        const at = _dir.lerpVectors(st.log, st.logTo, u);
        object.parent?.worldToLocal(at);
        object.position.copy(at);
        Object.assign(t.usable, { x: st.log.x + (st.logTo.x - st.log.x) * u, z: st.log.z + (st.logTo.z - st.log.z) * u });
      }
      body.x = st.body.x + (st.bodyTo.x - st.body.x) * u;
      body.z = st.body.y + (st.bodyTo.y - st.body.y) * u;
      heroYaw = st.yaw + (st.yawTo - st.yaw) * u;
      if (st.time >= st.seconds) {
        onContact(t);
        if (!t.settle || t.settle.time >= t.settle.seconds) {
          animator?.setPerformanceRate(1);
          animator?.stopAt(null);
        }
      }
      // (The hands stay on their ends the while. Left out here, they went back to where the move has them, and it was
      // judged from there: put right once, a log was further off than before, and left.)
      const palms = palmsMade.get(t.clip ?? '');
      const move = bakedLogMoves.get(t.clip ?? '');
      if (t.action === 'lift' && palms && move && isLog(t.usable) && bakedPropAt(t.clip!, 'log', bakedContact.get(t.clip!)! * move.duration, _madeAt)) {
        placesOn(object, extentAlong(object), palms, _madeAt, heroYaw, palmPlace);
        for (const hand of ['left', 'right'] as const) reaches.push({ hand, target: palmPlace[hand], weight: 1, shift: handShift[hand], palmTo: { at: palmPlace[hand], most: SHIFT_MOST, share: 1 } });
      }
      return true;
    }
    let progress: number;
    if (t.clip) progress = animator?.performing ?? 1;
    else progress = Math.min(1, t.time / t.seconds);

    const def = ACTIONS[t.action];
    // A baked move says itself when the hand takes (bakedMoves.ts).
    const contactAt = (t.clip && bakedContact.get(t.clip)) || def.contact;
    if (!t.contactDone && progress >= contactAt - 1e-6) {
      t.contactDone = true;
      onContact(t);
      // (Judged where the hands are at that moment; on from it now, unless he is putting it right first.)
      if (!t.settle || t.settle.time >= t.settle.seconds) animator?.stopAt(null);
    }

    // Out, hold through the contact, and back.
    const shape = THREE.MathUtils.smoothstep(Math.min(progress / 0.38, (1 - progress) / 0.38, 1), 0, 1);
    if (t.usable.object) {
      // Lifting: the hands go under it before it leaves the ground. Putting down: they let go after.
      // (With a recorded clip the hands are drawn to the ends from early on and are there before it takes: the
      // actor held a box with his hands together, and drawn late they went to one end and parted at the last moment.)
      if (t.action === 'lift' && !t.contactDone && !bakedContact.has(t.clip ?? '')) {
        const u = progress / contactAt;
        if (t.plan) {
          // The hands set off at once and go out wide of the knees on their way down, coming in onto the ends at the
          // last. (Left hanging until the body was part way down, the thighs came up into the forearms, 2.3 to 3.8 cm,
          // 0.4 s in; sent straight to the ends from the start, they went through the knees, 4.5 to 5.9 cm.)
          // They leave the sides quickly and come in slowly; and the chest does not go after them while they are out
          // wide (it tipped him 11° more), only as they come in.
          const v = Math.min(1, u / 0.85);
          const w = (1 - (1 - v) ** 3) * THREE.MathUtils.smoothstep(v, 0, 0.12);
          holdWithBothHands(t.usable.object, w, 0.3 * THREE.MathUtils.smoothstep(v, 0.6, 0.95), false, LIFT_HANDS_WIDE * Math.sin(Math.PI * v ** 0.7));
        } else holdWithBothHands(t.usable.object, t.clip ? THREE.MathUtils.smoothstep(u, 0.15, 0.75) : THREE.MathUtils.smoothstep(u, 0.2, 1));
      }
      // (And the hands set off at once, ahead of the knees: left hanging until the body was part way down, the thighs
      // came up into the forearms, 2.3 to 3.8 cm, 0.4 s in, long before he takes hold.)
      // (With the squat and the bend planned so that the wrists reach, the chest goes after the hands only a little,
      // 0.3 of its range: going after them all the way while the knees were still bending, it tipped him to 54° on the
      // way down to a log he takes at 33°.)
      // (Let go of at once when a recording sets it down: the actor's hands come away as he rises, and hands kept on
      // it, with the chest following them, folded him double over it.)
      if (t.action === 'drop' && t.contactDone && !bakedContact.has(t.clip ?? '')) holdWithBothHands(t.usable.object, 1 - THREE.MathUtils.smoothstep((progress - contactAt) / (1 - contactAt), 0, t.clip ? 0.3 : 0.6), !t.clip);
    }
    // A baked lift takes the log where it lies: if it lies higher, lower or aside from where the move was made with it
    // (on a bump, a stone, a slope: up to SHIFT_MOST), or is not as long, or not quite square, each hand is moved to its own
    // end of it as it comes down (logHands.ts), and eased back to the move's own height after he has it; along the log
    // it stays where that end is, as long as he has it. (A log 8 cm higher than where the lift was made was never
    // taken, its palms 8 to 12 cm under its ends: 20 December 2026, scripts/runs/log-height.js.)
    if ((t.action === 'lift' || t.action === 'drop') && t.clip && bakedContact.has(t.clip) && t.usable.object && isLog(t.usable)) {
      const move = bakedLogMoves.get(t.clip);
      if (move && !palmsMade.has(t.clip) && glb) palmsMade.set(t.clip, palmsInMove(move, contactAt, glb.root, (name) => animator!.bone(name)));
      const palms = palmsMade.get(t.clip);
      const made = move && bakedPropAt(t.clip, 'log', contactAt * move.duration, _madeAt);
      const lifting = t.action === 'lift';
      if (!palms || !made) for (const hand of ['left', 'right'] as const) handShift[hand].set(0, 0, 0);
      else if (lifting && !t.contactDone) {
        // (How far each hand has to go is worked out as he is posed, and kept in `handShift` for after the touch.)
        placesOn(t.usable.object, extentAlong(t.usable.object), palms, made, heroYaw, palmPlace);
        const share = THREE.MathUtils.smoothstep(progress / contactAt, 0.3, 0.92);
        for (const hand of ['left', 'right'] as const) reaches.push({ hand, target: palmPlace[hand], weight: 1, shift: handShift[hand], palmTo: { at: palmPlace[hand], most: SHIFT_MOST, share } });
      } else if (!t.contactDone) {
        // (Setting it down: the log is where the move has it, and only its length can differ from the one it was made with.)
        const { lo, hi } = extentAlong(t.usable.object);
        const half = (hi - lo) / 2 + PALM_OUT;
        const left = _axis.set(Math.cos(heroYaw), 0, -Math.sin(heroYaw));
        handShift.left.copy(left).multiplyScalar(half - palms.left.x + made.x);
        handShift.right.copy(left).multiplyScalar(-half - palms.right.x + made.x);
      }
      const after = (progress - contactAt) / Math.max(1e-3, 1 - contactAt);
      const rest = t.contactDone ? 1 - THREE.MathUtils.smoothstep(after, 0, 0.4) : lifting ? 0 : 1;
      const along = t.contactDone && lifting ? 1 : rest;
      if (Math.max(rest, along) > 0.001)
        for (const hand of ['left', 'right'] as const) {
          shareOf(handShift[hand], heroYaw, along, rest, handShiftNow[hand]);
          reaches.push({ hand, target: handShiftNow[hand], weight: 1, shift: handShiftNow[hand] });
        }
    }
    // A baked slime pick-up: the hands drawn onto its sides as he comes down to it, wherever it is, and let go back to
    // the move's own once he has it (it rides between his palms from then on). On hero_base the move's hands stopped
    // some 20 cm over a slime on the ground and it jumped up into them (20 December 2026).
    const slimeHere = slimeOf.get(t.usable);
    if (slimeHere && t.action === 'lift' && t.clip && bakedContact.has(t.clip)) {
      const w = t.contactDone ? 1 - THREE.MathUtils.smoothstep((progress - contactAt) / Math.max(1e-3, 1 - contactAt), 0, 0.35) : THREE.MathUtils.smoothstep(progress / contactAt, 0.25, 0.9);
      if (w > 0.001 && !t.contactDone) {
        const middle = slimeMiddle(slimeHere);
        const left = _dir.set(Math.cos(heroYaw), 0, -Math.sin(heroYaw));
        // The wrists a little out from its sides and under its middle, so the palms come on under its round.
        const out = slimeHere.body.radius * 0.62 + 0.05;
        slimeGrip.left.copy(middle).addScaledVector(left, out).y -= slimeHere.body.height * 0.1;
        slimeGrip.right.copy(middle).addScaledVector(left, -out).y -= slimeHere.body.height * 0.1;
      }
      if (w > 0.001) for (const hand of ['left', 'right'] as const) reaches.push({ hand, target: slimeGrip[hand], weight: w, baked: true });
    }
    // At the end of a baked lift, where each hand is on the log, in the log's own frame: carried, they stay there.
    if (t.action === 'lift' && isLog(t.usable) && t.clip && bakedContact.has(t.clip) && t.contactDone && progress > 0.97 && t.usable.object) noteEndGrip(t.usable.object);
    if (t.action === 'eat' || t.action === 'drink') {
      (t.action === 'eat' ? eat : drink)(t, progress);
      if (progress >= 1) finishUse(t);
      return true;
    }
    if (t.action === 'place') raiseIntoPlace(t, progress);
    if (t.action === 'climb') {
      climb(t, dt);
      if (progress >= 1) finishUse(t);
      return true;
    }
    if (t.action === 'work') hew(t);
    const posture = t.site && !t.site.low ? { crouch: 0.45 * (1 - THREE.MathUtils.smoothstep(t.point.y - body.y, 0.8, 1)), lean: 0.12 * (1 - THREE.MathUtils.smoothstep(t.point.y - body.y, 1, 1.4)) + 0.25 * (1 - THREE.MathUtils.smoothstep(t.point.y - body.y, 0.8, 1)) } : t.plan ? t.plan : planPosture(t.site ? t.site.slot.at.y : t.usable.height, effort(massOf(t.usable)));
    crouch = t.clip ? 0 : posture.crouch * shape;
    leanForward = t.clip ? 0 : (t.action === 'inspect' ? posture.lean + 0.32 : posture.lean) * shape;
    if (t.action === 'reach') {
      const forward = _dir.set(t.toward.x, 0, t.toward.y);
      // The wrist stops short of the point so the hand, not the wrist, arrives on it.
      reachTarget.copy(t.point).addScaledVector(forward, -REACH_WRIST_BACK);
      if (t.usable.height <= 1.25) reachTarget.y += 0.05; // palm down onto it
      // Onto something that stands between: up first and then over its edge. (In a line from his side, the forearm went
      // 17 cm through the rim of the stump.)
      if (t.over) reachTarget.addScaledVector(forward, -0.4 * (1 - shape)).y += 0.6 * (1 - shape);
      // Palm down onto a thing lying below the shoulder, forward for one above.
      if (t.usable.height > 1.25) palm.copy(forward);
      else palm.set(0, -1, 0);
      reaches.push({ hand: t.hand, target: reachTarget, weight: shape, palm, firm: true });
      restOnKnee(t.hand, crouch);
    }
    if (progress >= 1) finishUse(t);
    return true;
  };
  /** When in a swing the blow lands, 0..1. */
  const SWING_CONTACT = CONTACT;
  /** Where the feet are planted to swing the axe, and how many times it has been swung (each stroke differs from the last). */
  const chopStand = new THREE.Vector2();
  let chops = 0;
  /** How hard the hero is breathing, 0..1: up with each swing, down with rest. */
  let breath = 0;
  /** How much of that shows as a heave of the whole body: only standing with nothing in hand to do. Eased, 0..1. */
  let heaving = 0;
  let breathState = '';
  /** The swing under way: whether it has landed, and how far down the hero goes with it (0..1). */
  let swing: { last: number; landed: boolean; low: number; at: THREE.Vector3 | null; aim?: StrikeTarget | null } | null = null;
  /** The swing now is the chop stroke at wood (chop.ts); otherwise, with the axe or without, a recorded strike. */
  let chopSwing = false;
  const landBlow = (hit: WoodHit) => {
    const tool = equipment?.held ?? null;
    // The chips fly from where the edge is, and a tree is notched on that side.
    const axe = tool === 'axe' ? equipment?.heldObject() : null;
    if (axe) {
      axe.updateWorldMatrix(true, false);
      hit.point.copy(CUT_EDGE).applyMatrix4(axe.matrixWorld);
      if (hit.target.kind === 'tree') {
        // The line where the flat of the axe meets the bark.
        const out = _dir.set(hit.point.x - hit.target.a.x, 0, hit.point.z - hit.target.a.y).normalize();
        const [tx, tz] = [out.z, -out.x];
        const line = new THREE.Vector3(0, 0, 1).transformDirection(axe.matrixWorld).cross(out);
        const slant = Math.atan2(line.y, line.x * tx + line.z * tz);
        hit.slant = Math.atan(Math.tan(slant)); // (a line has no front or back)
      }
    }
    const broke = wood.strike(hit, tool, facing);
    audio.impact(tool ?? 'fist');
    freeze(tool === 'axe' ? 0.075 : tool ? 0.04 : 0.025);
    triggerShake(broke ? 0.12 : tool ? 0.07 : 0.035);
  };


  const _dir = new THREE.Vector3();
  const _identity = new THREE.Quaternion();
  const _endForEnd = new THREE.Quaternion();
  const HALF_TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  /** A log is the same either way round: of `turn` and `turn` end for end, the one it is nearer to already. */
  const nearerWay = (from: THREE.Quaternion, turn: THREE.Quaternion) => {
    _endForEnd.copy(turn).multiply(HALF_TURN);
    return from.angleTo(_endForEnd) < from.angleTo(turn) ? _endForEnd : turn;
  };

  /** (A door is not: its crossbars go toward the hero.) */
  const wayFor = (usable: Usable, from: THREE.Quaternion, turn: THREE.Quaternion) => (usable.material === 'door' || usable.material === 'ladder' ? turn : nearerWay(from, turn));

  /** This frame is one of a freeze: he is held as he was last drawn. */
  let frozenFrame = false;
  /**
   * The freeze of a blow, his own or one he takes. It begins once the pose it is to hold has been drawn, `after` seconds
   * from now (0: the next frame), and not in the frame of the blow: that frame's pose was then never drawn, and the
   * freeze held the one before it. Striking, the edge stood 18 to 33 cm short of what it had just hit; struck, he stood
   * calm for 0.1 s under the word and the sound of it. `taken`: called off if he is no longer reeling from it.
   */
  const freezing = { seconds: 0, after: 0, taken: false };
  const freeze = (seconds: number, after = 0, taken = false) => {
    freezing.seconds = Math.max(freezing.seconds, seconds);
    freezing.after = after;
    freezing.taken = taken;
  };
  const tendFreeze = (dt: number) => {
    if (freezing.seconds <= 0 || controller.hitstopTimer > 0) return;
    freezing.after -= dt;
    if (freezing.taken && controller.state !== 'hit' && downTime < 0) freezing.seconds = 0;
    else if (freezing.after <= 1e-4) {
      controller.hitstopTimer = freezing.seconds;
      freezing.seconds = 0;
    }
  };

  /** How far round he turns as he falls, toward the blow (radians), and how much of it is done; and whether his back has met the ground. */
  const falling = { turn: 0, turned: 0, landed: false };
  /** Which recording he is falling or getting up by and how far through it (the animator's `down`), when there are any. */
  const downPose: { clip: 'knockdown' | 'get_up'; time01: number } = { clip: 'knockdown', time01: 0 };
  /** A place along where a recording takes his hips, `time01` of the way through. */
  const alongPath = (path: Array<[number, number]>, time01: number, out: THREE.Vector2) => {
    const k = THREE.MathUtils.clamp(time01, 0, 1) * (path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(k));
    return out.set(THREE.MathUtils.lerp(path[i][0], path[i + 1][0], k - i), THREE.MathUtils.lerp(path[i][1], path[i + 1][1], k - i));
  };
  const _pathNow = new THREE.Vector2();
  const _pathWas = new THREE.Vector2();
  /** Knocked down: the time goes by, and his body goes where the recording's hips go (through `moveBody`, so a wall stops him). */
  const tendDown = (dt: number) => {
    downTime += dt;
    const up = DOWN.fall + DOWN.lie;
    if (!falling.landed && downTime > DOWN.fall * (DOWN === RECORDED ? 0.75 : 0.9)) {
      falling.landed = true;
      audio.liftOrDrop(false);
      if (depthAt(body.x, body.z) < 0.05) particles.spawnDust(body.x, body.y, body.z, 7, 1.3);
    }
    if (DOWN === RECORDED) {
      const clip = downTime < up ? 'knockdown' : 'get_up';
      const time01 = Math.min(1, clip === 'knockdown' ? downTime / DOWN.fall : (downTime - up) / DOWN.rise);
      const was = clip === downPose.clip ? downPose.time01 : 0;
      const path = downPaths[clip]!;
      alongPath(path, time01, _pathNow).sub(alongPath(path, was, _pathWas));
      downPose.clip = clip;
      downPose.time01 = time01;
      const turned = falling.turn * THREE.MathUtils.smoothstep(downTime, 0, 0.3);
      heroYaw += turned - falling.turned;
      falling.turned = turned;
      facing.set(Math.sin(heroYaw), Math.cos(heroYaw));
      if (dt > 0 && _pathNow.lengthSq() > 1e-10) {
        const { vx, vz } = body;
        body.vx = (_pathNow.x * facing.y + _pathNow.y * facing.x) / dt;
        body.vz = (_pathNow.y * facing.y - _pathNow.x * facing.x) / dt;
        moveBody(body, level, dt);
        body.vx = vx;
        body.vz = vz;
      }
    }
    // Up again; and a roll asked for on the ground begins as he comes to his feet.
    if (downTime > up + DOWN.rise * (asked === 'roll' ? 0.75 : 1)) {
      downTime = -1;
      sinceUp = 0;
    }
  };
  /** Off his feet. `blow`: the way it goes, for a blow that has one: he turns to it as he falls, a quarter turn at most, and goes down backward. */
  const knockDown = (blow?: { dx: number; dz: number }) => {
    DOWN = animator?.has('knockdown') && downPaths.knockdown && downPaths.get_up ? RECORDED : TIPPED;
    downTime = 0;
    asked = null;
    downPose.clip = 'knockdown';
    downPose.time01 = 0;
    const off = blow ? Math.atan2(-blow.dx, -blow.dz) - heroYaw : 0;
    falling.turn = THREE.MathUtils.clamp(Math.atan2(Math.sin(off), Math.cos(off)), -Math.PI / 2, Math.PI / 2);
    falling.turned = 0;
    falling.landed = false;
    task = null;
    // (Whatever he was in the middle of, a move by key or a seat, is over.)
    trying = null;
    heldBy.clear();
    seatState = null;
    abortToolSwitch();
    controller.setState('hit', true, 0.05);
    audio.hit();
    triggerShake(0.16);
  };

  // ----- Blows from animals: health, being thrown, and fainting (combat/animalCombat.ts, docs/animal-combat.md) -----
  /** He has this much; a boar's charge takes 40, its tusks 20, a slime's lunge 12. None of it is shown but the red at the edges. */
  const HEALTH = 100;
  /** After this long with no blow, it comes back at this much a second. */
  const MENDS = { after: 8, rate: 5 };
  /** A faint: the dark comes over him, stays, and lifts in the cave. */
  const FAINT = { dark: 1.6, black: 1.1, light: 1.4 };
  let health = HEALTH;
  let sinceHurt = 99;
  /** Seconds into a faint, or -1. */
  let faint = -1;
  /** Seconds since he got up from the ground: blows wait until he has his feet (UP_GRACE). */
  let sinceUp = 99;
  const UP_GRACE = 1;
  let snapCamera = false;
  /** How far a blow still carries him, in metres a second; it dies away. */
  const shove = new THREE.Vector2();
  /** The red at the edges of the screen, flashed by a blow. */
  let hurtFlash = 0;
  const veil = document.createElement('div');
  Object.assign(veil.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '4', background: '#000', opacity: '0' });
  const redEdge = document.createElement('div');
  Object.assign(redEdge.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '4', opacity: '0', background: 'radial-gradient(ellipse at center, rgba(120,0,0,0) 55%, rgba(150,0,0,0.85) 100%)' });
  document.body.append(redEdge, veil);
  const impact = () => features.get('impactWords')?.api as ImpactWordsApi | undefined;
  /**
   * Struck, he reels for this long (seconds) before the freeze of it, and the recorded reaction begins this far in (0..1):
   * it is the blow's own pose that is held.
   */
  const REEL = 0.05;
  const REEL_FROM = 0.05;
  const takeBlow = (blow: Blow): Landed => {
    if (screen !== 'playing' || faint >= 0 || downTime >= 0 || sinceUp < UP_GRACE || holding()) return 'no';
    const at = { x: body.x, y: body.y + 1.4, z: body.z };
    if (controller.state === 'dodge' && controller.time * ANIM_CLIPS_3D.dodge.duration < ROLL_DODGES) {
      impact()?.show('WHOOSH', at, 'block');
      return 'dodged';
    }
    health = Math.max(0, health - blow.harm);
    if (!blow.quiet) sinceHurt = 0; // (a quiet blow is not a hurt: animalCombat.ts `Blow.quiet`)
    if (!blow.quiet) hurtFlash = 1;
    if (health <= 0) {
      impact()?.show(null, at, 'crit');
      knockDown(blow);
      // (The recorded fall carries him 1.2 m by itself.)
      shove.set(blow.dx, blow.dz).multiplyScalar(DOWN === RECORDED ? 1.6 : 4.5);
      freeze(0.14, REEL, true);
      triggerShake(0.24);
      faint = 0;
    } else if (blow.throws) {
      impact()?.show(null, at, 'heavy');
      knockDown(blow);
      shove.set(blow.dx, blow.dz).multiplyScalar(DOWN === RECORDED ? 1 : 3.6);
      freeze(0.1, REEL, true);
    } else {
      if (!blow.quiet) impact()?.show(null, at, 'strike');
      task = null;
      abortToolSwitch();
      // The reaction for the side it came from, held to its end however he turns meanwhile; from ahead or behind, the
      // one that folds him over.
      const ahead = -(blow.dx * Math.sin(heroYaw) + blow.dz * Math.cos(heroYaw));
      const left = -(blow.dx * Math.cos(heroYaw) - blow.dz * Math.sin(heroYaw));
      hitClip = Math.abs(left) <= Math.abs(ahead) ? 'hit' : left > 0 ? 'hit_left' : 'hit_right';
      controller.setState('hit', true, 0.05);
      controller.time = REEL_FROM;
      if (!blow.quiet) audio.hit();
      triggerShake(blow.quiet ? 0.04 : 0.1);
      shove.set(blow.dx, blow.dz).multiplyScalar(1.8);
      freeze(0.06, REEL, true);
    }
    return 'hit';
  };
  if (!alone) setVictim(takeBlow, (at, word) => impact()?.show(word, at, 'anger'));
  /** Health coming back, the red at the edges, the shove dying away, and a faint going its way. */
  const tendHurt = (dt: number) => {
    sinceHurt += dt;
    if (sinceHurt > MENDS.after && faint < 0) health = Math.min(HEALTH, health + MENDS.rate * dt);
    hurtFlash = Math.max(0, hurtFlash - dt * 1.6);
    redEdge.style.opacity = String(Math.min(1, 0.75 * hurtFlash + 0.55 * THREE.MathUtils.smoothstep(1 - health / HEALTH, 0.35, 1)));
    if (faint < 0) {
      veil.style.opacity = '0';
      return;
    }
    const before = faint;
    faint += dt;
    // Kept lying while the dark is over him.
    if (downTime > DOWN.fall + 0.2) downTime = DOWN.fall + 0.2;
    const black = FAINT.dark + FAINT.black;
    if (before < FAINT.dark + FAINT.black / 2 && faint >= FAINT.dark + FAINT.black / 2) {
      // He comes to in the cave where he first woke, mended.
      Object.assign(body, { x: WAKE.x, z: WAKE.z, y: 0.06, vx: 0, vz: 0 });
      shove.set(0, 0);
      health = HEALTH;
      snapCamera = true;
    }
    veil.style.opacity = String(faint < FAINT.dark ? THREE.MathUtils.smoothstep(faint, 0.3, FAINT.dark) : faint < black ? 1 : Math.max(0, 1 - (faint - black) / FAINT.light));
    if (faint >= black + FAINT.light * 0.6) {
      faint = -1;
      downTime = DOWN.fall + DOWN.lie - 0.5; // (a moment longer on the ground, then up)
    }
  };

  /** Seconds into a roll, or into lying on the ground, before a press of the roll counts as asking for another: a double tap is one roll. */
  const DOUBLE_TAP = 0.28;
  /** Note what the player asks for while he cannot do it (see `asked`), in a freeze as at any other time. */
  const notePresses = (frame: InputFrame) => {
    const frozen = controller.hitstopTimer > 0;
    const state = controller.state;
    const busy = frozen || state === 'attack' || state === 'dodge' || state === 'hit';
    if (faint >= 0) return;
    // (A screen is open over the game: what he asked for before it is forgotten, not done behind it.)
    if (frame === noInput) {
      asked = null;
      return;
    }
    // (No strike is kept from the ground: he would get up swinging at nothing, two seconds after the press.)
    if (frame.attackPressed && busy && downTime < 0) {
      asked = 'attack';
      bufRoll = 0;
    } else if (frame.attackPressed && downTime >= 0) asked = null; // (but it takes back a roll asked for: the last press wins)
    if (frame.rollPressed && (downTime >= 0 ? downTime > DOUBLE_TAP : busy && !(state === 'dodge' && controller.time * ANIM_CLIPS_3D.dodge.duration < DOUBLE_TAP))) {
      asked = 'roll';
      bufAttack = 0;
    }
    if (frozen && frame.usePressed) bufUse = INPUT_BUFFER_SECONDS;
    if (frozen && frame.toolPressed) bufTool = INPUT_BUFFER_SECONDS;
  };

  const updateHero = (dt: number, frame: InputFrame) => {
    tendFreeze(dt);
    notePresses(frame);
    // Hitstop freezes the hero for a few frames on a heavy hit; the world waits with it.
    frozenFrame = controller.hitstopTimer > 0;
    if (frozenFrame) {
      controller.update(dt, true);
      return;
    }
    reaches.length = 0;
    // (Broken off half way, it is gone all the same.)
    if (inHand && task?.usable.fruit !== inHand) {
      if (inHand.with) food?.swallow(inHand);
      inHand = null;
    }
    crouch = 0;
    leanForward = 0;
    twist = 0;

    // Tick input buffers so presses just before an action ends execute seamlessly.
    bufAttack = frame.attackPressed ? INPUT_BUFFER_SECONDS : Math.max(0, bufAttack - dt);
    // Held down, one swing follows another at an easy pace (tapping is still quicker).
    strikeSet();
    const chopping = equipment?.held === 'axe';
    // (A strike tried with `?strike=`, unless this swing is the chop stroke at wood: its own length, blow and chaining.)
    const triedStrike = controller.state === 'attack' && !chopSwing ? triedStrikes[controller.comboStep % 3] : undefined;
    // (A stroke made for a target may be followed sooner than a chop at wood, a tenth after its blow: a combo. And a
    // press made while it is still going is kept until then: let go after a moment, as presses are, every second press
    // of a player striking in rhythm was lost, and a strike began only every 0.9 s.)
    const swingFree = triedStrike ? triedStrike.free : aimedSwing && controller.state === 'attack' ? 0.54 : chopping ? FREE : 0.45;
    bufRoll = frame.rollPressed ? INPUT_BUFFER_SECONDS : Math.max(0, bufRoll - dt);
    // One press during a strike asks for one more strike, and no more: the asking is spent when that strike begins.
    // (It was not: asked for once, another strike followed every strike for as long as he went on striking, with no
    // press at all.) A roll asked for, or a way to move newly asked for, takes the asking back: the strike now on
    // ends where the next could have begun, and he rolls or walks from there. (`asked`: the same through a roll, a
    // stagger and the ground. Free again without having done it, it counts as pressed now, for as long as any press.)
    if (asked) {
      const free = controller.state !== 'attack' && controller.state !== 'dodge' && controller.state !== 'hit' && downTime < 0;
      const kept = free ? INPUT_BUFFER_SECONDS : dt;
      bufAttack = asked === 'attack' ? Math.max(bufAttack, kept) : 0;
      bufRoll = asked === 'roll' ? Math.max(bufRoll, kept) : 0;
      if (free) asked = null;
    }
    if (frame.attackHeld && (controller.state !== 'attack' || controller.time > (triedStrike ? Math.max(0.8, swingFree) : chopping ? FREE : 0.8))) bufAttack = Math.max(bufAttack, dt);
    swingFreeNow = swingFree;
    // (Asked for in a roll or a stagger, kept until he is out of it, as a strike is.)
    const wait = controller.state === 'dodge' || (controller.state === 'hit' && downTime < 0) ? 0 : dt;
    bufUse = frame.usePressed ? INPUT_BUFFER_SECONDS : Math.max(0, bufUse - wait);
    bufTool = frame.toolPressed ? INPUT_BUFFER_SECONDS : Math.max(0, bufTool - wait);

    // ----- Knocked down: fall, lie, get up. Nothing else happens meanwhile -----
    tendHurt(dt);
    if (frame.debugKnockPressed && downTime < 0) knockDown();
    if (downTime >= 0) tendDown(dt);
    sinceUp += dt;
    if (frame.debugHitPressed && downTime < 0) {
      hitClip = 'hit';
      task = null;
      abortToolSwitch();
      controller.setState('hit', true, 0.05);
      audio.hit();
      triggerShake(0.12);
    }
    refreshStance();
    const rules = STANCES[stance];

    toWorld(frame);
    // The hero walks; holding Shift runs. A stick says how fast by how far it is pushed.
    if (!frame.runHeld && !frame.moveAnalog) move.multiplyScalar(locomotion.walkSpeed / locomotion.runSpeed);
    if (!rules.canMove) move.set(0, 0);
    // A move tried where he stands (kneeling, sitting, lying down: TRY_KEYS) keeps him where he is. Pushed to go from
    // a pose he holds, he gets up first (its `back` move), and walks when he is up. (Before 20 December 2026 he slid
    // along the ground on his knees.)
    if (trying) {
      if (trying.held && move.lengthSq() > 0.04) {
        // (The key of the pose he holds: pressed again, it plays the way out.)
        const code = [...heldBy.keys()].find((k) => TRY_KEYS[k]?.back && trying!.name === TRY_KEYS[k].move);
        if (code) tryKey(code);
      }
      move.set(0, 0);
    }
    const before = controller.state;
    // Once a blow has landed and been followed through, a step ends the swing: no waiting out the rest of it.
    // A strike gives way to moving: late in it, if a way is held; and at once, at any moment of it, if the player
    // starts to move during it (a way not held a frame ago: a tap of a key or of the stick). That press also drops any
    // strike waiting to follow. (A way held since before the strike does not stop it: that is how a swing is aimed.)
    const wantsToMove = move.length() > 0.01;
    if (before !== 'attack') moveTapped = false;
    else if (wantsToMove && !moveWanted) {
      moveTapped = true;
      if (asked === 'attack') asked = null;
      bufAttack = 0;
    }
    moveWanted = wantsToMove;
    // (At the end of the strike now on, not in the middle of it: the owner, 21 December 2026.)
    const steppingOut = before === 'attack' && wantsToMove && bufAttack <= 0 && bufRoll <= 0 && (controller.time > 0.7 || (moveTapped && controller.time > swingFreeNow));
    if (steppingOut) {
      controller.setState('walk', true, 0.12);
      // (And his feet are let go at once, here and by the animator: held to where the strike had them, his legs crossed.)
      chop?.end(true);
      moveTapped = false;
    }
    // Out of a roll or a stagger on foot, with a way held, once his feet are under him (OUT).
    const walkingOff = wantsToMove && bufAttack <= 0 && bufRoll <= 0 && ((before === 'dodge' && controller.time > OUT.roll) || (before === 'hit' && controller.time > OUT.hit.act));
    if (walkingOff) controller.setState('walk', true, 0.12);
    // And the same for a tool, a use or the shield asked for: the roll and the stagger are shown for longer than they
    // hold him (0.64 and 0.72 s), and these waited for the whole of it, so that a press 0.35 s into a stagger was lost.
    const busyOff = !walkingOff && bufAttack <= 0 && bufRoll <= 0 && (bufTool > 0 || bufUse > 0 || (frame.blockHeld && rules.canBlock)) && ((before === 'dodge' && controller.time > OUT.roll) || (before === 'hit' && controller.time > OUT.hit.act));
    if (busyOff) controller.setState('idle', true, 0.12);
    const locked = (before === 'attack' && !steppingOut) || ((before === 'dodge' || before === 'hit') && !walkingOff && !busyOff) || !!trying;

    // Buffered tool switch fires as soon as hero is free.
    if (bufTool > 0 && equipment && !toolSwitch && !task && !carried && downTime < 0 && !locked) {
      bufTool = 0;
      const to = equipment.nextTool();
      const from = equipment.held;
      // Put away what is in hand first (if anything), then take the next (if any).
      // (With nothing found yet there is nothing to change to.)
      if (to !== from) toolSwitch = { from, to, phase: from ? 'stow' : 'draw', time: 0, seconds: 0, step: 0, start: null, grabbedAt: new THREE.Vector3(), failed: false, waited: 0, behind: null };
    }

    // With both arms full, an attack puts the load down first.
    if (frame.attackPressed && carried && !task && !locked) {
      bufAttack = 0;
      startDrop();
    }

    // ----- A use in progress steers the hero; input from the player takes over again -----
    if (bufUse > 0 && !task && !locked && !toolSwitch && rules.canMove) {
      bufUse = 0;
      const site = carried ? house.siteFor(body.x, body.z, carriedMaterial()!) : null;
      if (house.builds.aiming) {
        const marked = house.builds.mark();
        if (marked) news = { text: marked, time: 6 };
      } else if (site) startPlace(site);
      else if (carried) startDrop();
      else if (carriedSlime) startSlimeDown();
      else startUse();
    }
    if (liftNext && !toolSwitch) {
      liftNext = false;
      const kind = nearestUsable()?.kind;
      if (!task && !locked && rules.canMove && ((kind === 'carry' && !equipment?.held) || (kind === 'work' && equipment?.held === 'axe'))) startUse();
    }
    if (task && task.phase !== 'act' && (move.length() > 0.01 || bufRoll > 0 || bufAttack > 0)) task = null;
    if (seatState && (seatState.phase === 'approach' || seatState.phase === 'turn') && (move.length() > 0.01 || bufRoll > 0 || bufAttack > 0)) seatState = null;
    feetOn = undefined;
    const using = runTask(dt) || runSeat(dt);
    // Off the ladder for any other reason (knocked down): on the ground, beside it.
    if (task?.action !== 'climb' && body.y > 0.05 && Math.hypot(body.x - LADDER.x, body.z - LADDER.z) < 1) body.y = 0;
    if (settling) {
      const k = 1 - Math.exp(-14 * dt);
      settling.object.position.lerp(settling.to, k);
      settling.object.quaternion.slerp(settling.turn, k);
      if (settling.object.position.distanceTo(settling.to) < 0.003) {
        settling.object.position.copy(settling.to);
        settling.object.quaternion.copy(settling.turn);
        settling = null;
      }
    }
    updateTry(dt);
    restlessNow(dt, frame);
    // While a baked move plays, its arms are as the pose lab left them, clear of his body and of what he holds: the
    // animator's own clearing of the arms moved them, and a forearm went into the log (scripts/runs/log-contact.js).
    const seatBaked = !!(seatState && (seatState.phase === 'sit' || seatState.phase === 'held' || seatState.phase === 'stand'));
    const bakedPlaying = !!(trying || ownAct || seatBaked || (task?.clip && bakedContact.has(task.clip) && task.phase === 'act'));
    if (animator && !NO_CLEAR) animator.keepClearOfBody = !bakedPlaying;
    if (animator) animator.asBaked = bakedPlaying && (animator.performing !== null || !!trying?.held || seatState?.phase === 'held');
    if (carried?.object && !task?.from) {
      // It is the arms that hold it, not the chest: it stays level and square ahead however the body
      // rolls in its stride, and only its weight shows, sinking a little after each step.
      const object = carried.object;
      if (load.object !== object) {
        // (Just taken up, or knocked down while raising it: from wherever it is.)
        load.object = object;
        load.sink = load.speed = 0;
        load.aside = load.middle = 0;
        load.settled = 0;
        load.chest = null;
        level.group.attach(object);
        load.at.copy(object.position).sub(_load.set(body.x, drawY, body.z)).applyAxisAngle(_UP, -heroYaw);
        load.turn.setFromAxisAngle(_UP, -heroYaw).multiply(object.quaternion);
      }
      // Taken up from the ground it rises with the body: the legs and back lift it, not the arms.
      const setting = task?.action === 'drop';
      const lifting = task?.action === 'lift' || setting;
      load.settled = Math.min(1, load.settled + dt / 0.7);
      const k = 1 - Math.exp(-(2 + 10 * load.settled) * dt);
      const low = lifting ? crouch : 0;
      // Taken up or set down by a recorded clip (`?clips`), it is wherever the hands are: the clip moves them, and
      // the body with them. (Held at the chest as if he stood, it went over his head while he was still down.)
      const recorded = lifting && !!task?.clip && !!animator;
      // In a baked lift or set-down the log goes where the move has it (from his feet), not to between his wrists:
      // the palms are on its ends and the wrists above and behind its middle, and put there it went into his forearms.
      const bakedAt = recorded && bakedLogMoves.has(task!.clip!) ? bakedLogAt(task!.clip!, (animator!.performing ?? 1) * bakedLogMoves.get(task!.clip!)!.duration, _spot) : null;
      // Carried after a baked lift: where that lift leaves it.
      const carriedAt = !recorded && isLog(carried) && bakedLogMoves.has('lift') ? bakedLogAt('lift', bakedLogMoves.get('lift')!.duration, _bakedCarry) : null;
      if (bakedAt) load.at.copy(bakedAt);
      else if (recorded) {
        // (Where the recording has the hands, before they are drawn onto it: it follows the recording, and the hands
        // then go to its ends. Following the hands as drawn, one hand of a box-holder's pose stood out ahead of it.)
        animator!.torsoToWorld(animator!.clipHand('left', _spot), _spot);
        animator!.torsoToWorld(animator!.clipHand('right', _load), _load);
        _spot.add(_load).multiplyScalar(0.5).sub(_load.set(body.x, drawY, body.z)).applyAxisAngle(_UP, -heroYaw);
        // The hands are under it (a recording's); in a baked lift they are on its ends, at its height.
        if (!bakedContact.has(task!.clip!)) _spot.y += 0.06;
        // (Gently at first: the recording's hands are a hand's depth over its ends, and taken up to them at once
        // it jumped, and the hands with it, 15 cm in a frame.)
        load.at.lerp(_spot, 1 - Math.exp(-(3 + 22 * load.settled * load.settled) * dt));
      } else if (carriedAt) load.at.lerp(carriedAt, k);
      else load.at.lerp(_spot.copy(CARRIED_AT).setY(CARRIED_AT.y - (setting ? 0.88 : 0.55) * low).setZ(CARRIED_AT.z + (setting ? 0.15 : 0.08) * low), k);
      load.turn.slerp(wayFor(carried, load.turn, _identity), k);
      // The chest's rise and fall, which the load follows late, on a soft spring.
      const chest = (carryAnchor?.getWorldPosition(_load).y ?? 0) - drawY;
      // And standing, its sway from foot to foot: the load goes most of the way with it, late. (Held still in the air,
      // his hips slid 5 cm from side to side under it.) From where the chest usually is, so that it hangs no further to
      // one side; not while it is lifted, set down or walked with.
      const swayed = (_load.x - body.x) * Math.cos(heroYaw) - (_load.z - body.z) * Math.sin(heroYaw);
      load.middle = load.chest === null ? swayed : load.middle + (swayed - load.middle) * (1 - Math.exp(-0.4 * dt));
      const standing = lifting ? 0 : load.settled * (1 - THREE.MathUtils.smoothstep(Math.hypot(body.vx, body.vz), 0.2, 0.8));
      load.aside += (THREE.MathUtils.clamp(0.8 * (swayed - load.middle), -0.03, 0.03) * standing - load.aside) * (1 - Math.exp(-5 * dt));
      const drop = load.chest === null ? 0 : chest - load.chest;
      load.chest = chest;
      load.speed += (-190 * load.sink - 17 * load.speed) * dt;
      load.sink = THREE.MathUtils.clamp(load.sink + load.speed * dt + drop * 0.55, -0.05, 0.05);
      const sway = Math.hypot(body.vx, body.vz) > 0.4 ? load.sink * 0.9 : 0;
      object.position.copy(load.at);
      object.position.y += load.sink;
      object.position.x += load.aside;
      object.position.applyAxisAngle(_UP, heroYaw).add(_load.set(body.x, drawY, body.z));
      object.quaternion.setFromAxisAngle(_UP, heroYaw).multiply(_swayTurn.setFromAxisAngle(_AHEAD, sway)).multiply(load.turn);
      // A straight back, leaning a little away from the weight.
      // Leaning back against the weight in the arms: more the heavier it is (0.09 rad for the test log).
      if (!lifting) leanForward = Math.min(leanForward, -(0.035 + 0.1 * effort(massOf(carried!))) * load.settled);
      // (It rides on the chest, so the chest does not go after it: see `follow`.)
      // (Nor does the chest go after the hands in a recorded lift: the log goes with the chest there, and each
      // following the other, they sank together to his knees and off to one side.)
      // In the moment after it is taken the chest lets go of them, not in a frame (the hands then jumped 15 cm).
      // (In a baked lift or set-down the move has the hands on its ends already: drawn as well, the two fight. The
      // drawing comes back, and goes, over a moment, or the hands jump where one hands over to the other.)
      const bakedNow = recorded && bakedContact.has(task!.clip!);
      drawHands = THREE.MathUtils.clamp(drawHands + (bakedNow ? -dt / 0.3 : dt / 0.45), 0, 1);
      const endsWanted = isLog(carried) && (!task || task.action === 'lift' || task.action === 'drop');
      endsHold = THREE.MathUtils.clamp(endsHold + (endsWanted ? dt : -dt) / 0.45, 0, 1);
      holdWithBothHands(carried.object, THREE.MathUtils.smoothstep(drawHands, 0, 1), recorded ? 1 - THREE.MathUtils.smoothstep(load.settled, 0.1, 0.6) : lifting);
    } else if (!carried) load.object = null;

    if (toolSwitch && equipment && animator) {
      const sw = toolSwitch;
      const id = sw.phase === 'stow' ? sw.from : sw.to;
      if (!sw.start) {
        sw.start = { left: new THREE.Vector3(), right: new THREE.Vector3() };
        for (const hand of ['left', 'right'] as const) {
          const bone = animator.handBone(hand);
          if (bone) animator.worldToTorso(bone.getWorldPosition(_dir), sw.start[hand]);
        }
      }
      const handOver = id !== null && equipment.stowHand(id) === 'left';
      if (sw.seconds === 0) {
        // A long way to reach takes longer: over the shoulder for a sword is not a flick to the hip.
        const grip = id ? equipment.stowPoint(id, switchGrip.right) : null;
        const far = grip ? animator.worldToTorso(grip, switchLocal.right).distanceTo(sw.start.right) : 0;
        sw.seconds = handOver ? HAND_OVER_SECONDS : THREE.MathUtils.clamp(SWITCH_REACH_SECONDS + (far - 0.2) * 0.75, SWITCH_REACH_SECONDS, 1);
        // What hangs at the hip hangs head down, and is held head up: it is turned right over on the way, which takes a moment more.
        if (!handOver && grip && switchLocal.right.y < LOW_HANG) sw.seconds += 0.22;
      }
      sw.time += dt;
      const u = Math.min(1, sw.time / sw.seconds);
      const start = sw.start;
      // A hand comes back to where the clips have it now, not to where it set off from: the
      // stance may have changed in between (a guard taken up, or let down), and a hand sent
      // back to the old place has to hurry on to the new one.
      animator.clipHand('left', rest.left);
      animator.clipHand('right', rest.right);
      /** Send a hand along a body-clearing path, `s` of the way from one place to another. */
      const send = (hand: Hand, from: THREE.Vector3, to: THREE.Vector3, s: number, weight: number, grip?: THREE.Quaternion, gripWeight = 1, at?: THREE.Vector3, seat = 0) => {
        if (weight <= 0.001) return;
        const eased = THREE.MathUtils.smootherstep(s, 0, 1);
        // (A tool in the hand reaches past it: its head is given room round the hero's head too.)
        const point = clearOfBody(from, to, eased, hand === 'left' ? 1 : -1, switchPoint[hand], SWITCH_MARGIN, hand === 'right' && equipment?.held ? TOOL_HEAD_ROOM : 0, Math.min(from.y, to.y) < LOW_HANG ? SWITCH_CLOSING_LOW : undefined);
        // Keep the hand out from its own shoulder on the way: passing close to the joint folds
        // the arm right up and whips the elbow round. The ends are left where they are.
        const shoulder = animator!.shoulderPosition(hand, _dir);
        if (shoulder) {
          animator!.worldToTorso(shoulder, _shoulder);
          const gap = point.distanceTo(_shoulder);
          // (With a rounded corner where the path meets that distance: a sharp one is a jolt in the hand.)
          const wanted = softFloor(gap / SHOULDER_GAP) * SHOULDER_GAP;
          if (wanted > gap && gap > 1e-4) {
            _dir.subVectors(point, _shoulder).multiplyScalar(wanted / gap).add(_shoulder);
            point.lerp(_dir, Math.sin(Math.PI * eased));
          }
        }
        // To or from a place at the hip, the hand goes out to the side and a little back of the thigh on
        // the way, so that what is in it does not cross the front of the leg as the leg swings up.
        if (Math.min(from.y, to.y) < LOW_HANG) {
          const away = Math.sin(Math.PI * eased) * THREE.MathUtils.smoothstep(LOW_HANG - Math.min(from.y, to.y), 0, 0.1);
          point.x += (hand === 'left' ? 1 : -1) * 0.04 * away;
          point.z -= 0.06 * away;
        }
        // Handed over in the torso's own space: the animator places it on this frame's body.
        reaches.push({ hand, target: point, weight, space: 'torso', grip, gripWeight, at, seat });
      };
      // The hand may touch the thing it is going for; everything else hanging on the body it goes round.
      animator.allowTouch(handOver ? 'left' : 'right', id ? equipment.stowedObject(id) : null);
      animator.allowTouch(handOver ? 'right' : 'left', !handOver && equipment.usesShield(id) ? equipment.shieldOnBack : id && handOver ? equipment.stowedObject(id) : null);
      /** 0..1 across the part of the move between two moments. */
      const part = (from: number, to: number) => THREE.MathUtils.clamp((u - from) / (to - from), 0, 1);
      const fire = (step: number, at: number, event: () => void) => {
        if (sw.step === step && u >= at) {
          sw.step++;
          event();
        }
      };
      const ends = THREE.MathUtils.smoothstep(Math.min(u / 0.18, (1 - u) / 0.18, 1), 0, 1);
      const bell = Math.sin(Math.PI * u);

      if (!handOver) {
        // ----- The right hand goes to the tool and back; the left fetches or stows a shield -----
        const withShield = equipment.usesShield(id);
        // The right hand goes to where it must be, and turns as it must, for the tool in it to
        // lie exactly where the tool hangs: a sword is slid home, not let go of somewhere near.
        const rightHand = animator.handBone('right');
        const aimed = id !== null && rightHand !== null && equipment.handAim(id, rightHand, switchGrip.right, switchAt, switchAim, switchHold);
        if (aimed) toolTurn.hand(animator.worldToTorsoQuaternion(switchAim, switchHung), animator.clipHandFacing('right', switchRest), switchHold, (sw.phase === 'draw') === (equipment.held === id), switchAimLocal);
        // The tool turns over in the fingers as the hand travels, all through the way and not at the end of it (toolTurn.ts).
        toolTurn.over = u < 0.5 ? THREE.MathUtils.smoothstep(part(0, 0.5), 0.02, 0.97) : 1 - THREE.MathUtils.smoothstep(part(0.5, 1), 0.03, 0.98);
        toolTurn.planned = u < 0.5 ? THREE.MathUtils.smoothstep(part(0, 0.5), 0, 0.5) : 1 - THREE.MathUtils.smoothstep(part(0.5, 1), 0.5, 1);
        let behind = false;
        let shieldSigma = 0;
        if (aimed) {
          const gripLocal = animator.worldToTorso(switchGrip.right, switchLocal.right);
          // Whether the grip is behind the hero is settled once, when the reach begins: turning
          // the chest toward it moves it, and asking again every frame turns the chest back and forth.
          if (sw.behind === null) sw.behind = gripLocal.z < 0;
          behind = sw.behind;

          // The hand turns to the tool's line over the approach, and lets go of it on the way back.
          // What a hand carries to its place lies against the body over the last of the way in,
          // and as it first comes away.
          const seat = u < 0.5 ? THREE.MathUtils.smoothstep(part(0, 0.5), 0.7, 1) : 1 - THREE.MathUtils.smoothstep(part(0.5, 1), 0, 0.3);
          // (The turn is done by four fifths of the way in, so a long blade is lying along its
          // place before the hand carries it past the head; but not begun at once, or the blade
          // is already pointing down across the body while the hand is still low, and its tip
          // is in the far thigh.)
          // (It sets off from where the swinging arm has the hand now, and only over the first of the way
          // from where it was when the change began: from a place held still, a hand swinging at a run is
          // stopped and sent off again in a few frames, which is a jolt.)
          const setOff = _setOff.lerpVectors(rest.right, start.right, THREE.MathUtils.smootherstep(part(0, 0.5), 0, 0.45));
          // (To the hip, only near the tool: the turn was settled as the hand set off, and with the arm swinging a long
          // way since, a wrist still held to it went from one end of its range to the other in a frame, 10 cm of hand.)
          const [inFrom, inTo, outFrom, outTo] = gripLocal.y < LOW_HANG ? [0.15, 0.9, 0, 0.45] : [0.15, 0.8, 0.05, 0.8];
          if (u < 0.5) send('right', setOff, gripLocal, part(0, 0.5), ends, switchAimLocal, THREE.MathUtils.smootherstep(part(0, 0.5), inFrom, inTo), switchAt, seat);
          else send('right', gripLocal, rest.right, part(0.5, 1), ends, switchAimLocal, 1 - THREE.MathUtils.smootherstep(part(0.5, 1), outFrom, outTo), switchAt, seat);
        }

        // ----- The shield goes round the left side of the body, between the back and the arm -----
        // It is not swung through the air on the end of the arm: it travels a set way round the
        // body, face outward, wide of the shoulder, and the left hand goes with its leading rim.
        if (withShield) {
          const drawing = sw.phase === 'draw';
          const [from, to] = drawing ? SHIELD_WAY.draw : SHIELD_WAY.stow;
          const along = THREE.MathUtils.smootherstep(u, from, to);
          const sigma = drawing ? along : 1 - along;
          // The hand lets go before the shield arrives; with the arm free again, the shield
          // comes onto the forearm where the forearm really is.
          shieldLive = drawing ? THREE.MathUtils.smootherstep(u, to - 0.2, to) : 0;
          shieldArc(sigma, shieldLive, shieldPlace, shieldTurn, switchLocal.left);
          shieldSigma = sigma;
          if (drawing && u < from) {
            // To the rim of the shield where it hangs: at the left shoulder blade, since no arm reaches the middle of the back.
            send('left', start.left, switchLocal.left, part(0, from), ends);
          } else if (!drawing && u > to) {
            send('left', switchLocal.left, rest.left, part(to, 1), ends);
          } else {
            // With the rim, all the way round; the hand lets go as the shield comes onto the forearm.
            const letGo = drawing ? 1 - THREE.MathUtils.smootherstep(u, to - 0.46, to - 0.1) : 1;
            reaches.push({ hand: 'left', target: switchLocal.left, weight: ends * letGo, space: 'torso' });
          }
        }
        // One hand reaching behind turns the chest that way; both at once bend forward instead.
        if (withShield) leanForward = Math.max(leanForward, 0.14 * bell);
        else if (behind) twist = -0.42 * bell;

        const swap = () => {
          // Nothing changes hands unless the hand got there.
          const what = `${sw.phase === 'stow' ? 'put away' : 'take'} ${id}`;
          // (A bulky outfit can hold the hand off the grip by a hand's breadth or two. That is noted for
          // the animation check, but the change goes through: the player asked for the weapon.)
          const near = !aimed || arrived(what, 'right', switchGrip.right, ARRIVE, switchAt) || offBy('right', switchGrip.right, switchAt) < 0.32;
          if (!near) {
            sw.failed = true;
            // The shield goes back to where it was (the one jump there is, and a rare one).
            if (withShield) shieldAt(sw.phase === 'stow' ? 'arm' : 'back');
            return;
          }
          holdTool(sw.phase === 'stow' ? null : sw.to);
          audio.toolEquip(id, sw.phase === 'draw');
          if (withShield) shieldAt('way'); // still on its way round
        };
        // A hand that is at the tool but not yet on it (the body is mid-stride) waits a moment.
        const swapStep = withShield ? 1 : 0;
        if (aimed && sw.step === swapStep && u >= 0.5 && sw.waited < SWITCH_WAIT && offBy('right', switchGrip.right, switchAt) > ARRIVE) {
          sw.waited += dt;
          sw.time = 0.5 * sw.seconds;
        } else if (!withShield) {
          fire(0, 0.5, swap);
        } else {
          const [from, to] = sw.phase === 'draw' ? SHIELD_WAY.draw : SHIELD_WAY.stow;
          fire(0, from, () => shieldAt('way'));
          fire(1, 0.5, swap);
          fire(2, to, () => {
            if (!sw.failed) shieldAt(sw.phase === 'draw' ? 'arm' : 'back');
          });
        }
        // (After the moments above, so the shield is placed in the very frame it sets off.)
        if (shieldOnWay) shieldWay = shieldSigma;
      } else if (id) {
        // ----- The tool hangs where only the left hand reaches: it passes between the hands -----
        const leftHand = animator.handBone('left');
        const gripLocal = animator.worldToTorso(equipment.stowPoint(id, switchGrip.left)!, switchLocal.left);
        if (sw.phase === 'draw') {
          // Left hand to the tool, then both hands to the front, where the right takes it.
          if (sw.step === 0) send('left', start.left, gripLocal, part(0, 0.4), ends);
          else if (u < 0.76) send('left', sw.grabbedAt, HAND_OVER_POINT, part(0.4, 0.76), 1);
          else send('left', HAND_OVER_POINT, rest.left, part(0.76, 1), ends);
          if (u >= 0.4) send('right', start.right, HAND_OVER_POINT_RIGHT, part(0.4, 0.76), THREE.MathUtils.smoothstep(Math.min(part(0.4, 0.58), (1 - u) / 0.14), 0, 1));
          fire(0, 0.4, () => {
            sw.grabbedAt.copy(gripLocal);
            // The wrist stops a palm's width short of the grip, so the allowance is wider.
            if (!arrived(`take ${id} with the left hand`, 'left', switchGrip.left, ARRIVE + 0.07)) sw.failed = true;
            else if (leftHand) {
              equipment!.grab(id, leftHand);
              animator!.setRider('left', equipment!.stowedObject(id));
              audio.toolEquip(id, true);
            }
          });
          fire(1, 0.76, () => {
            if (sw.failed) return;
            holdTool(sw.to);
            equipment!.release();
          });
          twist = 0.42 * Math.sin(Math.PI * part(0, 0.76)); // toward the left shoulder
        } else {
          // Both hands to the front, the left takes it, then carries it to where it hangs.
          if (u < 0.34) send('left', start.left, HAND_OVER_POINT, part(0, 0.34), ends);
          else if (sw.step < 2) send('left', HAND_OVER_POINT, gripLocal, part(0.34, 0.76), 1);
          else send('left', sw.grabbedAt, rest.left, part(0.76, 1), ends);
          send('right', start.right, HAND_OVER_POINT_RIGHT, part(0, 0.34), THREE.MathUtils.smoothstep(Math.min(u / 0.16, (0.58 - u) / 0.2, 1), 0, 1));
          fire(0, 0.34, () => {
            holdTool(null);
            if (leftHand) {
              equipment!.grab(id, leftHand, true);
              animator!.setRider('left', equipment!.stowedObject(id));
            }
          });
          fire(1, 0.76, () => {
            sw.grabbedAt.copy(gripLocal);
            equipment!.release();
            audio.toolEquip(id, false);
            animator!.setRider('left', null);
          });
          twist = 0.42 * Math.sin(Math.PI * part(0.3, 1));
        }
      }

      if (u >= 1) {
        equipment.turnInHand(id, null);
        if (shieldOnWay) shieldAt(equipment.usesShield(equipment.held) ? 'arm' : 'back');
        animator.allowTouch('left', null);
        animator.allowTouch('right', null);
        if (sw.phase === 'stow' && sw.to && !sw.failed) {
          sw.phase = 'draw';
          sw.behind = null;
          sw.waited = 0;
          sw.time = 0;
          sw.seconds = 0;
          sw.step = 0;
          sw.start = null;
          toolTurn.reset();
        } else {
          toolSwitch = null;
          toolTurn.reset();
        }
      }
    }

    const moving = move.length() > 0.01;
    if (!locked && moving) facing.copy(move).normalize();

    // ----- Actions (with input buffering & late-attack roll-cancel) -----
    const armed = !toolSwitch && !carried; // bare hands hit too
    // When he may roll, and strike, out of what he is doing: once the blow has landed, once his feet are under him (OUT).
    const canRoll = before === 'attack' ? controller.time > Math.min(0.5, swingFreeNow) && !using : before === 'hit' ? controller.time > OUT.hit.roll : before === 'dodge' ? controller.time > OUT.roll : true;
    const canStrike = armed && (before === 'attack' ? steppingOut || controller.time > swingFree : before === 'hit' ? controller.time > OUT.hit.act : before === 'dodge' ? controller.time > OUT.roll : true);
    if (using || !rules.canMove) {
      // nothing else starts mid-use or on the floor
    } else if (bufRoll > 0 && rules.canRoll && canRoll) {
      bufRoll = bufAttack = 0;
      asked = null;
      rollLanded = false;
      if (toolSwitch) abortToolSwitch();
      // Roll where the stick points, or the way the hero faces.
      if (moving) rollDir.copy(move).normalize();
      else {
        rollDir.copy(facing);
        // Facing an angry animal, which he does by himself, it is out of its way, to the side he is already a little to:
        // straight ahead was straight into it.
        const from = attention.threat?.body;
        if (from) {
          const [dx, dz] = [from.x - body.x, from.z - body.z];
          const d = Math.hypot(dx, dz);
          if (d > 0.01 && (dx * facing.x + dz * facing.y) / d > 0.5) {
            const side = from.vx * dz - from.vz * dx >= 0 ? 1 : -1;
            rollDir.set((-dz / d) * side, (dx / d) * side);
          }
        }
      }
      rollFrom = THREE.MathUtils.clamp(body.vx * rollDir.x + body.vz * rollDir.y, 0, ROLL_TOP);
      facing.copy(rollDir);
      controller.setState('dodge', true, 0.05);
      audio.roll();
      particles.spawnDust(body.x, body.y, body.z, 5, 0.9);
    } else if (strikeDash) {
      // (On his way to where the strike is made from: it begins when he is there, below.)
    } else if (bufAttack > 0 && canStrike && beginDash(moving ? _dashWay.copy(move).normalize() : facing, before === 'attack' ? (controller.comboStep + 1) % (triedStrikes[0] && triedStrikes[1] && !triedStrikes[2] ? 2 : 3) : 0)) {
      // (A dash has begun; the press is kept for when he arrives. Begun from a strike, as the next of a combo after an
      // animal knocked away, the strike gives way to it and the combo goes on from where it was. Left in the strike,
      // the dash was called off every frame and begun again, and no second strike ever came.)
      if (before === 'attack' || before === 'dodge' || before === 'hit') controller.setState('walk', true, 0.08);
      asked = null; // (kept from here on in `bufAttack`)
    } else if (bufAttack > 0 && canStrike) {
      bufAttack = 0;
      asked = null;
      dashed = false;
      const comboAt = dashCombo;
      dashCombo = null;
      // Each swing can be aimed: turn to the held direction before it starts.
      if (moving) facing.copy(move).normalize();
      controller.setState('attack', true, 0.06);
      if (comboAt !== null) controller.comboStep = comboAt;
      // (A set of two strikes tried with `?strike=` is a combo of two: the third place goes round to the first.)
      if (triedStrikes[0] && triedStrikes[1] && !triedStrikes[2] && controller.comboStep === 2) controller.comboStep = 0;
      if (!chopping) audio.swing(equipment?.held ?? null, controller.comboStep); // (the axe is heard as it comes down)
    }

    // ----- A swing that meets wood -----
    if (controller.state !== 'attack') {
      swing = null;
      chop?.end();
    } else {
      if (!swing || controller.time < swing.last) {
        const aim = wood.find(body.x, body.z, facing, equipment?.held ?? null);
        swing = { last: 0, landed: false, low: aim && aim.target.kind !== 'tree' ? THREE.MathUtils.clamp((0.95 - aim.point.y) / 0.6, 0, 1) : 0, at: aim?.point ?? null };
        // Square up to what is about to be hit.
        if (swing.at) facing.set(swing.at.x - body.x, swing.at.z - body.z).normalize();
        // The axe chops only wood: at anything else (an animal, the air) the swing is a recorded strike, the attack
        // clips (bakedMoves.ts GAME_MOVES, Mixamo's axe pack on his body), at the axe's own tempo (about a second, as
        // the chop: at the quick unarmed tempo the recording was played 2.5 times too fast and the hands jumped 55 cm in a
        // frame). (Before 20 December every swing with the axe was the chop stroke, made by hand for trees.)
        chopSwing = chopping && !!chop && !!aim;
        let aimedStroke = false;
        aimedSwing = false;
        punchAt = null;
        // A recorded strike with the axe is bent onto what it is aimed at (strikeAim.ts): a target a check gave, or
        // the animal in front of him, on the side of it that faces him and a little from above.
        // What a swing that is not at wood is aimed at: a target a check gave, or the animal in front of him (the side
        // of it that faces him, a little from above). He steps into a swing only toward such a thing (below).
        if (!chopSwing) {
          const found: StrikeTarget | null = strikeTargetGiven ?? animalTarget(chopping ? 1.15 : (equipment?.held ?? null) || triedStrikes[controller.comboStep % 3] ? 0.95 : LUNGE_RANGE, facing);
          if (found) swing.at = found.point;
          if (found && !(equipment?.held ?? null) && !triedStrikes[controller.comboStep % 3]) punchAt = found.point;
          // With the axe the strike itself is made for it (strikeAim.ts, chop.ts `beginAimed`).
          if (chopping && AIM_STRIKES) swing.aim = found;
          // Generated for its target: the chop's own stroke, its plane, arm and body worked out from the point.
          if (swing.aim && chop && !AIM_BENDS && !triedStrikes[controller.comboStep % 3]) {
            chopSwing = true;
            chopStand.copy(chop.beginAimed(swing.aim.point, swing.aim.normal, controller.pos, Math.atan2(facing.x, facing.y), controller.comboStep, swing.aim.kneel === true));
            aimedSwing = true;
            swing.aim = null;
            aimedStroke = true;
          }
        }
        if (chopSwing && chop && !aimedStroke) {
          // The feet go where the blade will just reach.
          const lying = aim !== null && aim.target.kind !== 'tree';
          const top = lying ? aim!.target.radius * 2 : null;
          // (The near side of a lying trunk is where it is found; it is split along its top.)
          const at = aim ? aim.point.clone() : null;
          if (at && lying) at.addScaledVector(_dir.set(facing.x, 0, facing.y), aim!.target.radius * 0.8);
          chopStand.copy(chop.begin(at, aim && !lying ? aim.target.radius : 0, controller.pos, Math.atan2(facing.x, facing.y), chops++, top));
        }
      }
      if (chopping && swing.last < STRIKE && controller.time >= STRIKE) {
        audio.swing('axe', controller.comboStep);
        audio.effort(breath);
        breath = Math.min(1, breath + 0.14);
      } else if (!chopping && swing.last < STRIKE && controller.time >= STRIKE) breath = Math.min(1, breath + 0.05);
      swing.last = controller.time;
      // Down to something lying on the ground, and back up after.
      const dip = chopping || triedStrike ? 0 : THREE.MathUtils.smoothstep(controller.time, 0.05, 0.36) * (1 - THREE.MathUtils.smoothstep(controller.time, 0.55, 0.95)) * swing.low;
      crouch = Math.max(crouch, 0.5 * dip);
      leanForward = Math.max(leanForward, 0.2 * dip);
      if (punchAt) {
        // His fist goes to the animal. The recorded blows are at a man's chest: at a slime they went by 40 cm to 1 m
        // away and 80 cm over it. He goes down for it no further than he does with the axe (0.34, and 0.42 for the
        // third: a strong stance, docs/strike-aim.md), leans, and the arm makes up what it can.
        const t = controller.time;
        const back = 1 - THREE.MathUtils.smoothstep(t, 0.5, 0.95);
        const go = THREE.MathUtils.smoothstep(t, 0.04, 0.38) * back;
        // (The body first, and the fist gathering speed all the way to the blow: brought there by an even ease it was at
        // the animal four frames early and stood still when it struck.)
        const fist = THREE.MathUtils.clamp((t - 0.08) / (SWING_CONTACT - 0.08), 0, 1) ** 1.8 * back;
        const low = THREE.MathUtils.clamp((1.15 - (punchAt.y - body.y)) / 0.5, 0, 1);
        crouch = Math.max(crouch, (controller.comboStep === 2 ? 0.42 : 0.32) * low * go);
        // (The third is recorded leaning into it: the same lean on top bent his back level.)
        // (And for what is lower than a slime's crown, a rabbit, he does not bow to it: with the whole lean his back was
        // level and his fist in the grass. The fist goes no lower than his knee.)
        const bow = THREE.MathUtils.lerp(0.22, 0.5, THREE.MathUtils.smoothstep(punchAt.y - body.y, 0.34, 0.44));
        leanForward = Math.max(leanForward, (controller.comboStep === 2 ? 0.2 : bow) * low * go);
        // (The wrist stops a fist's length short of it.)
        _fist.copy(punchAt).addScaledVector(_dir.set(facing.x, 0, facing.y), -0.08);
        _fist.y = Math.max(_fist.y, body.y + 0.42);
        if (fist > 0.001) reaches.push({ hand: controller.comboStep === 1 ? 'left' : 'right', target: _fist, weight: fist });
      }
      if (!swing.landed && controller.time >= (triedStrikes[controller.comboStep % 3] && !chopSwing ? triedStrikes[controller.comboStep % 3]!.contact : SWING_CONTACT)) {
        swing.landed = true;
        const tool = equipment?.held ?? null;
        let soft: { herd: Herd; cry: () => void; one: Critter; at: THREE.Vector3 } | null = null;
        for (const { herd, cry, hit } of herds) {
          const one = herd.find(body.x, body.z, facing, tool ? 1.15 : 0.95);
          if (one) soft = { herd, cry, one, at: strikePoint(one, hit).point };
        }
        const hit = soft ? null : wood.find(body.x, body.z, facing, tool);
        if (hit) landBlow(hit);
        if (soft) {
          attention.struck(soft.one);
          soft.herd.strike(soft.one, facing, tool ? 1.25 : 0.9);
          soft.cry();
          // It gives under the blow before everything stops, and is held squashed: moved on once here and once by its
          // herd in this same frame. (It stood untouched through the whole freeze and only then gave.)
          // (A thirtieth of a second in all, whatever the frame's length: at 120 frames a second two frames' worth moved a
          // boar 3 cm, where it is 10 at 60.)
          if (dt < 1 / 30) soft.one.update(1 / 30 - dt, level);
          // The last of three is the heavy one, and is felt as such.
          const heavy = controller.comboStep === 2;
          freeze(heavy ? 0.09 : 0.05);
          triggerShake(heavy ? 0.08 : 0.05);
          particles.spawnSparks(soft.at, heavy ? 10 : 6);
          impact()?.show(null, soft.at, heavy ? 'heavy' : 'strike');
        }
      }
    }

    // ----- Velocity -----
    const state = controller.state;
    const blocking = frame.blockHeld && rules.canBlock && !using && state !== 'attack' && state !== 'dodge' && state !== 'hit';
    if (blocking && !wasBlocking) audio.blockRaise();
    wasBlocking = blocking;
    const ease = (tx: number, tz: number, rate: number) => {
      const k = 1 - Math.exp(-rate * dt);
      body.vx += (tx - body.vx) * k;
      body.vz += (tz - body.vz) * k;
    };
    if (strikeDash && (state === 'dodge' || state === 'hit')) strikeDash = null;
    if (strikeDash) {
      const [dx, dz] = [strikeDash.to.x - body.x, strikeDash.to.y - body.z];
      const far = Math.hypot(dx, dz);
      strikeDash.left -= dt;
      facing.copy(strikeDash.face);
      if (far < 0.04 || strikeDash.left <= 0) {
        // There: the strike begins next frame, from the press that was kept.
        strikeDash = null;
        dashed = true;
        bufAttack = INPUT_BUFFER_SECONDS;
        body.vx = body.vz = 0;
      } else {
        const speed = Math.min(DASH_SPEED, far / Math.max(dt, 1e-4));
        body.vx = (dx / far) * speed;
        body.vz = (dz / far) * speed;
      }
    } else if (state === 'dodge') {
      const speed = rollSpeed(controller.time, rollFrom);
      body.vx = rollDir.x * speed;
      body.vz = rollDir.y * speed;
      if (!rollLanded && controller.time >= ROLL_LANDS) {
        rollLanded = true;
        audio.liftOrDrop(false);
        if (depthAt(body.x, body.z) < 0.05) particles.spawnDust(body.x, body.y, body.z, 4, 1);
      }
    } else if (state === 'attack' && chopSwing && !using) {
      // To where the feet belong while the axe goes up, and no step after that.
      const [dx, dz] = [chopStand.x - body.x, chopStand.y - body.z];
      const pace = controller.time < STRIKE ? Math.min(9, 1.6 / Math.max(Math.hypot(dx, dz), 0.01)) : 0;
      ease(dx * pace, dz * pace, 22);
    } else if (state === 'attack' && punchAt && !using) {
      // To where his fist reaches it, while it is drawn back; there before the blow, and no step after.
      const [dx, dz] = [punchAt.x - body.x, punchAt.z - body.z];
      const far = Math.hypot(dx, dz);
      const more = controller.time < SWING_CONTACT ? Math.max(0, far - LUNGE_STAND) : 0;
      const speed = Math.min(LUNGE_SPEED, more * 20) / Math.max(far, 0.01);
      ease(dx * speed, dz * speed, 40);
    } else if (state === 'attack') {
      if (controller.time > 0.24 && controller.time < 0.52 && !using && !triedStrike) {
        // A step into the swing, but not past what it is aimed at.
        // (Only toward something: struck at nothing, he stays where he stands. Before 20 December 2026 he stepped forward at every swing.)
        const room = swing?.at ? THREE.MathUtils.clamp((Math.hypot(swing.at.x - body.x, swing.at.z - body.z) - 0.62) / 0.3, 0, 1) : 0;
        const lunge = (controller.comboStep === 2 ? 2.6 : 1.8) * room;
        body.vx = facing.x * lunge;
        body.vz = facing.y * lunge;
      } else {
        ease(0, 0, 14);
      }
    } else if (state === 'hit') {
      ease(0, 0, 14);
    } else {
      // `move` is 0..1 of the stance's run speed. The shield stays up while walking: the legs
      // keep moving under a blocking upper body.
      const top = blocking ? locomotion.walkSpeed * 0.8 : locomotion.runSpeed;
      const wanted = Math.min(move.length() * locomotion.runSpeed, top);
      const scale = moving ? wanted / move.length() : 0;
      const [tx, tz] = [move.x * scale, move.y * scale];
      const [dx, dz] = [tx - body.vx, tz - body.vz];
      const change = Math.hypot(dx, dz);
      if (change > 1e-4) {
        const now = Math.hypot(body.vx, body.vz);
        const pace = THREE.MathUtils.clamp((Math.max(now, wanted) - locomotion.walkSpeed) / Math.max(locomotion.runSpeed - locomotion.walkSpeed, 0.01), 0, 1);
        const against = moving && now > 1 && body.vx * tx + body.vz * tz < 0;
        const limit = against ? TURN_ABOUT : moving ? THREE.MathUtils.lerp(PUSH.walk, PUSH.run, pace) : THREE.MathUtils.lerp(BRAKE.walk, BRAKE.run, pace);
        // (The last of the change is eased, so speed is reached rather than hit.)
        const step = Math.min(change, limit * dt, change * (1 - Math.exp(-26 * dt)) + 0.4 * dt);
        body.vx += (dx / change) * step;
        body.vz += (dz / change) * step;
        // Pulling up hard from a run digs the feet in.
        skid = Math.max(0, skid - dt);
        if (now > locomotion.runSpeed * 0.72 && now > 2.6 && (against || !moving) && skid <= 0) {
          skid = 0.5;
          particles.spawnDust(body.x + (body.vx / now) * 0.25, body.y, body.z + (body.vz / now) * 0.25, 5, 1);
          audio.skid(surfaceAt(body.x, body.y, body.z));
        }
      }
    }

    // Water holds the legs back, the more the deeper.
    const wading = depthAt(body.x, body.z);
    if (wading > 0.05) {
      const most = THREE.MathUtils.lerp(locomotion.runSpeed, 1.15, THREE.MathUtils.smoothstep(wading, 0.05, 0.6));
      const going = Math.hypot(body.vx, body.vz);
      if (going > most) {
        const k = 1 - (1 - most / going) * (1 - Math.exp(-9 * dt));
        body.vx *= k;
        body.vz *= k;
      }
    }
    moveBody(body, level, dt);
    if (shove.lengthSq() > 1e-4) {
      // Carried by a blow, over and above his own going.
      const [vx, vz] = [body.vx, body.vz];
      Object.assign(body, { vx: shove.x, vz: shove.y });
      moveBody(body, level, dt);
      Object.assign(body, { vx, vz });
      shove.multiplyScalar(Math.exp(-5 * dt));
    }

    // ----- State for the game's own events (slash trail, combos) -----
    if (state !== 'attack' && state !== 'dodge' && state !== 'hit') {
      const speed = Math.hypot(body.vx, body.vz);
      if (blocking) controller.setState('block', false, 0.1);
      else if (speed > (locomotion.walkSpeed + locomotion.runSpeed) / 2) controller.setState('run', false, 0.1);
      else if (speed > 0.25) controller.setState('walk', false, 0.1);
      else controller.setState('idle', false, 0.14);
    }

    // Standing ready, he turns to have the angry animal before him. (A way pushed says otherwise at once.)
    if (attention.threat && !moving && controller.state === 'idle' && !using && !toolSwitch && !trying && !ownAct && !carried && !carriedSlime && !house.builds.aiming) {
      const { x, z } = attention.threat.body;
      const at = Math.atan2(facing.x, facing.y);
      const off = Math.atan2(x - body.x, z - body.z) - at;
      const turn = bearing.turn(Math.atan2(Math.sin(off), Math.cos(off)), dt);
      if (turn !== 0) facing.set(Math.sin(at + turn), Math.cos(at + turn));
    }

    // ----- Facing: each stance turns at its own rate -----
    if (rules.turnRate > 0) {
      const off = Math.atan2(facing.x, facing.y) - heroYaw;
      const turn = Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-rules.turnRate * dt));
      heroYaw += THREE.MathUtils.clamp(turn, -TURN_SPEED * dt, TURN_SPEED * dt);
    }

    // ----- A heavier tool is slower to swing: the same arc takes longer -----
    const nowTried = controller.state === 'attack' && !chopSwing ? triedStrikes[controller.comboStep % 3] : undefined;
    controller.speed = controller.state !== 'attack' ? 1 : nowTried ? ATTACK_SECONDS / nowTried.seconds : chopping ? (ATTACK_SECONDS / CHOP_SECONDS) * (chop?.tempo ?? 1) : swingRate(equipment?.heldMass ?? 0);

    // ----- Hand the body to the game's state machine -----
    drawY += (body.y - drawY) * (1 - Math.exp(-30 * dt));
    controller.pos.set(body.x, drawY, body.z);
    controller.vel.set(body.vx, 0, body.vz);
    controller.targetYaw = heroYaw;
    controller.update(dt, true);
    controller.yaw = heroYaw;
  };

  /** Shape each hand for what it is doing: holding, reaching, switching tools, carrying or at rest. */
  const shapeHands = (twoHanded: boolean) => {
    if (!animator?.hasFingers) return;
    const reaching = (hand: Hand) => reaches.some((r) => r.hand === hand && r.weight > 0.25);
    const picked = (task?.action === 'reach' || task?.action === 'eat') && task.contactDone;
    const held = equipment?.held ?? null;
    let right: HandPoseName = held ? 'grip' : 'relaxed';
    let left: HandPoseName = controller.equipment.shield ? 'fist' : twoHanded ? 'grip' : 'relaxed';
    if (!held && controller.state === 'attack') {
      right = 'fist';
      left = 'fist';
    } else if (!held && bearing.handsUp && !task) {
      right = left = 'fist';
    } else if (carried) {
      // Under what is carried, fingers curling up round it; a log carried by its ends, flat on them.
      const flat = isLog(carried);
      right = flat ? 'open' : 'cradle';
      left = flat ? 'open' : 'cradle';
    } else if (toolSwitch) {
      // Open the reaching hand as it approaches a stowed grip, then close once it holds the tool.
      if (reaching('right') && !held) right = 'open';
      if (reaching('left')) left = toolSwitch.step >= 1 && !controller.equipment.shield ? 'grip' : controller.equipment.shield ? 'fist' : 'open';
    } else {
      if (reaching('right') && !held) right = picked && task?.hand === 'right' ? 'pinch' : 'open';
      if (reaching('left') && !controller.equipment.shield && !twoHanded) left = picked && task?.hand === 'left' ? 'pinch' : 'open';
    }
    // An eat or a drink shapes the hand in use as its key poses say (see interaction.ts).
    if ((task?.action === 'drink' || task?.action === 'eat') && task.phase === 'act') {
      if (task.hand === 'right') right = handPose;
      else left = handPose;
    }
    animator.setHandPose('right', right, equipment?.gripScale(held) ?? 1);
    animator.setHandPose('left', left, twoHanded ? equipment?.gripScale(held) ?? 1 : 1);
  };

  const groundUnderHero = (x: number, z: number) => groundHeight(level, x, z, body.y);

  const _foot = new THREE.Vector3();
  /** Drops thrown up from the water (or from wet ground at height `y`). */
  const spray = (x: number, z: number, count: number, strength: number, y = WATER_Y + 0.02) => particles.spawnSpray(x, y, z, count, strength);
  /** The legs part the water as they go through it, whatever the feet are doing. */
  let wake = 0;
  const stirWater = (dt: number) => {
    const deep = depthAt(body.x, body.z);
    const speed = Math.hypot(body.vx, body.vz);
    wake += dt;
    if (deep < 0.04 || wake < 1 / 30) return;
    wake = 0;
    const [ax, az] = speed > 0.1 ? [body.vx / speed, body.vz / speed] : [0, 0];
    const push = Math.min(speed, 3) * 0.011 * Math.min(1, deep / 0.25);
    // Heaped up ahead, hollow behind; standing still, only the sway of the body.
    if (speed > 0.1) {
      water.disturb(body.x + ax * 0.16, body.z + az * 0.16, 0.15, -push);
      water.disturb(body.x - ax * 0.14, body.z - az * 0.14, 0.16, push);
      if (controller.state === 'dodge' && Math.random() < 0.6) spray(body.x, body.z, 3, 1.5);
    } else if (Math.random() < 0.06) water.disturb(body.x + (Math.random() - 0.5) * 0.2, body.z + (Math.random() - 0.5) * 0.2, 0.14, 0.012);
  };
  const onHeroFootstep = (footPos: THREE.Vector3, speed01: number) => {
    const deep = body.y > 0.05 ? 0 : depthAt(footPos.x, footPos.z);
    if (deep > 0.02) {
      const weight = 0.35 + 0.65 * speed01;
      audio.splash(weight, deep);
      water.disturb(footPos.x, footPos.z, 0.13 + 0.08 * weight, 0.085 * weight);
      spray(footPos.x, footPos.z, Math.round(3 + 9 * weight), 0.6 + weight);
      return;
    }
    const surface = surfaceAt(body.x, body.y, body.z);
    audio.footstep(surface, speed01);
    if (weather.wet > 0.4) {
      // Wet ground gives a little water back.
      audio.splash(0.12 * weather.wet * (0.5 + speed01), 0);
      if (speed01 > 0.5) spray(footPos.x, footPos.z, 2, 0.5, 0.02);
    }
    const y = Math.max(body.y, footPos.y - 0.04);
    const running = speed01 > 0.65;
    if (surface === 'grass') {
      // Grass holds the ground down: a running foot tears a blade or two loose.
      if (running && Math.random() < 0.7) particles.spawnBits(_foot.set(footPos.x, y + 0.06, footPos.z), 2, [0x6f8040, 0x55693a, 0x8a7a44], 'leaf', 0.07);
      if (running) particles.spawnDust(footPos.x, y, footPos.z, 1, 0.8, 0x8d8a62);
    } else if (surface === 'path') {
      particles.spawnDust(footPos.x, y, footPos.z, running ? 3 : 1, running ? 1.15 : 0.6);
    } else if (running) {
      particles.spawnDust(footPos.x, y, footPos.z, 1, 0.7, 0xb9b6ae);
    }
  };

  /**
   * Where the eyes go when nothing is being done: the way the camera looks; something close by
   * that could be picked up; and, standing about, here and there.
   */
  let stood = 0;
  let glance = { until: 0, next: 4, yaw: 0, pitch: 0 };
  const glanceChance = ownChance(20261222);
  const lookAround = (dt: number, speed: number) => {
    lookTarget.copy(view.focus).addScaledVector(view.dir, -9);
    stood = speed < 0.2 && controller.state === 'idle' && !toolSwitch ? stood + dt : 0;
    if (stood === 0) glance = { until: 0, next: 4, yaw: 0, pitch: 0 };
    // An angry animal before anything, and what he has just struck; going by, a glance at a thing of interest.
    const watch = attention.eyesOn;
    if (watch) {
      lookTarget.copy(watch.object.position).y += watch.body.height * 0.6 + watch.air;
      return;
    }
    const near = speed < 2.5 && !carried ? nearestUsable() : null;
    const thing = near?.kind === 'water' ? null : near; // (it is not stared at all along the bank)
    const animal = thing ? null : animalInView(dt);
    if (thing && Math.hypot(thing.x - body.x, thing.z - body.z) > 0.3) {
      lookTarget.set(thing.x, body.y + thing.height, thing.z);
    } else if (animal) {
      // Something alive moving close by draws the eye, and holds it a moment after.
      lookTarget.copy(animal.object.position).y += 0.25 + animal.air;
    } else if (attention.passing) {
      lookTarget.set(attention.passing.x, attention.passing.y, attention.passing.z);
    } else if (stood > glance.next) {
      glance = { until: stood + 1.4 + glanceChance() * 1.6, next: stood + 4.5 + glanceChance() * 4, yaw: (glanceChance() < 0.5 ? -1 : 1) * (0.5 + glanceChance() * 0.8), pitch: glanceChance() * 0.5 - 0.12 };
    }
    if (!thing && stood > 0 && stood < glance.until) {
      // (Half as far round with something in his arms: the shoulders stay with the load.)
      const yaw = heroYaw + glance.yaw * (carried ? 0.5 : 1);
      lookTarget.set(body.x + Math.sin(yaw) * 8, body.y + 1.4 + glance.pitch * 8, body.z + Math.cos(yaw) * 8);
    }
  };

  const _bears = { dt: 0, free: true, cut: false, armed: false, speed: 0, threat: null as { x: number; z: number } | null, health: 1 };
  /** How far under the trees the hero is, 0..1, and the light put back into them there so they stay easy to see. */
  let shade = 0;
  let shadeWanted = 0;
  let shadeClock = 0;
  const lightHero = (dt: number) => {
    shadeClock -= dt;
    if (shadeClock <= 0) {
      shadeClock = 0.2;
      // The crown that shades the hero stands toward the sun, about four metres up.
      const up = 4 / SUN_OFFSET.y;
      const [x, z] = [body.x + SUN_OFFSET.x * up, body.z + SUN_OFFSET.z * up];
      shadeWanted = 0;
      for (const t of wood.targets) {
        if (t.kind !== 'tree' || t.species === 'dead') continue;
        const d = Math.hypot(t.a.x - x, t.a.y - z) / t.scale;
        if (d < 3.2) shadeWanted = Math.max(shadeWanted, 1 - THREE.MathUtils.smoothstep(d, 1.6, 3.2));
      }
      // (Set on whatever is worn and held now: gear comes and goes.)
      if (glb) setFillLight(glb.root, 0.05 + 0.3 * shade);
    }
    shade += (shadeWanted - shade) * (1 - Math.exp(-3 * dt));
  };

  /**
   * The recorded strikes with the axe, 1 and 3, at nothing: how far through its clip a strike is shown, for how far
   * through it he is. Slower up to the top and quicker down from it, the blow (SWING_CONTACT) and the end where they
   * were: as recorded the edge went 11 to 13 m/s drawing back and 6 at the blow. (The second is quickest before its
   * blow as it is, and is left alone.)
   */
  const strikeShown = (t: number) => {
    if (t < SWING_CONTACT) {
      const u = t / SWING_CONTACT;
      return SWING_CONTACT * (0.75 * u + 0.25 * u ** 4);
    }
    return 1 - (1 - SWING_CONTACT) * (1 - (t - SWING_CONTACT) / (1 - SWING_CONTACT)) ** 1.5;
  };

  /**
   * His speed as his gait is to show it: his own, but it may not fall faster than a body can check itself. Run into a
   * fence or a trunk he goes from 4.2 m/s to nothing between two frames, and the arm he was swinging jumped 9 cm with it
   * (the check called that "running with empty hands"). Stopping by himself he never slows this fast.
   */
  const CHECKED = 32; // m/s²
  const shownVel = new THREE.Vector3();
  const velocityToShow = (dt: number) => {
    const was = shownVel.length();
    const now = controller.vel.length();
    const least = was - CHECKED * dt;
    if ((controller.state === 'idle' || controller.state === 'walk' || controller.state === 'run') && was > 0.5 && now < least) shownVel.multiplyScalar(least / was);
    else shownVel.copy(controller.vel);
    return shownVel;
  };

  const syncGlb = (dt: number) => {
    lightHero(dt);
    // Contact shadow stays planted directly under the hero's feet.
    contactShadow.position.set(body.x, (feetOn ? 0 : drawY) + 0.015, body.z);
    const fallScale = downTime >= 0 ? 1.35 : 1.0;
    contactShadow.scale.set(fallScale, fallScale, 1);

    if (!animator || !equipment || !glb) return;
    // (Nor on the frame a freeze runs out in: what this adds to his posture, `updateHero` takes off again, and it has
    // not been through. Drawn, he bent twice as far for that one frame, the head 18 cm down and ahead and back.)
    if (controller.hitstopTimer > 0 || frozenFrame) return;

    const speed = Math.hypot(body.vx, body.vz);

    // Optional two-handed second-hand support when a held tool defines `grip_l` and sits comfortably ahead.
    const held = equipment.held;
    let twoHanded = false;
    if (
      held &&
      !controller.equipment.shield &&
      !toolSwitch &&
      !task &&
      !carried &&
      downTime < 0 &&
      speed < 1.2 &&
      controller.state !== 'attack' &&
      controller.state !== 'dodge' &&
      controller.state !== 'hit'
    ) {
      const gripWorld = equipment.heldToolGripL(held, _gripL);
      if (gripWorld) {
        animator.worldToTorso(gripWorld, _gripLLocal);
        if (_gripLLocal.z > 0.18 && _gripLLocal.x > -0.18) {
          reaches.push({ hand: 'left', target: _gripL, weight: 0.72 });
          twoHanded = true;
        }
      }
    }

    shapeHands(twoHanded);

    // The hero looks at what they are using; otherwise where the camera is looking.
    // Eating, the head comes down a little to meet the hand at the mouth, then looks up again while he chews.
    if (task?.action === 'eat' && task.contactDone) lookTarget.set(body.x + facing.x * 4, body.y + 1.15, body.z + facing.y * 4).lerp(_ahead.set(body.x + facing.x * 0.8, body.y + 0.75, body.z + facing.y * 0.8), usePose.atMouth);
    // Drinking, the eyes are on the water while the hand fills, and the head comes up to the hand: a
    // head left bowed to the water had the hand meet the forehead, which read as a hand to the brow.
    else if (task?.action === 'drink' && task.phase === 'act') lookTarget.copy(task.point).lerp(_ahead.set(body.x + facing.x * 3, body.y + 0.9, body.z + facing.y * 3), drinkUp);
    else if (task) lookTarget.copy(task.point);
    else {
      attention.update(dt, body, facing, herds, level.usables);
      lookAround(dt, speed);
    }
    if (task) attention.threat = null;
    eyelids.update(dt, Math.atan2(lookTarget.x - body.x, lookTarget.z - body.z), controller.state === 'hit' ? controller.time : -1, downTime >= 0 && downTime < DOWN.fall + DOWN.lie, eyesInAct());
    // 0 upright .. 1 flat, through the fall, the lie and the get-up.
    const fall =
      downTime < 0
        ? 0
        : downTime < DOWN.fall
          ? downTime / DOWN.fall
          : downTime < DOWN.fall + DOWN.lie
            ? 1
            : Math.max(0, 1 - (downTime - DOWN.fall - DOWN.lie) / DOWN.rise);
    fallen = fall;

    // Work and running show: he breathes hard, and standing still after it the chest heaves, and calms again in some 15 s.
    // (Eased on and off: with a full breath, 6° of lean went in one frame as he began to walk.)
    breath = speed > 3 ? 1 - (1 - breath) * Math.exp(-dt / 7) : breath * Math.exp(-dt / 6);
    if (controller.state === 'dodge' && breathState !== 'dodge') breath = Math.min(1, breath + 0.1);
    breathState = controller.state;
    heaving += ((speed < 0.5 && !task && !chop?.active && !carried && controller.state === 'idle' ? 1 : 0) - heaving) * (1 - Math.exp(-4 * dt));
    if (breath * heaving > 0.002) {
      const heave = animator.life.breath;
      leanForward += heaving * breath * (0.07 - 0.035 * heave);
      crouch += heaving * breath * (0.06 + 0.03 * heave);
    }
    // Ready near an angry animal; bent and breathing deep when badly hurt (bearing.ts).
    {
      const free = (controller.state === 'idle' || controller.state === 'walk' || controller.state === 'run') && !task && !seatState && !trying && !ownAct && !toolSwitch && !carried && !carriedSlime && !chop?.active && downTime < 0 && depthAt(body.x, body.z) < 0.3;
      _bears.dt = dt;
      _bears.free = free;
      _bears.cut = controller.state === 'attack' || controller.state === 'dodge' || downTime >= 0;
      _bears.armed = held !== null;
      _bears.speed = speed;
      _bears.threat = attention.threat ? attention.threat.body : null;
      _bears.health = health / HEALTH;
      bearing.update(_bears, reaches);
      crouch += bearing.crouch;
      leanForward += bearing.lean;
    }
    // Swinging the axe takes over the arms, the chest, the hips and the feet.
    // (Let go of in the same frame as the strike ends: its clock is back at nought by now, and the stroke still held
    // was posed at its first moment for that frame, the edge 90 cm and a foot 60 cm away and back. And at once when he
    // rolls or is struck: given back over half a second, it kept a leg stretched out behind him in the roll.)
    if (controller.state !== 'attack') chop?.end(controller.state === 'dodge' || controller.state === 'hit' || downTime >= 0);
    const stroke = chop?.update(dt, controller.time, controller.pos, heroYaw) ?? null;
    if (stroke) {
      reaches.push(...stroke.reaches);
      twist += stroke.twist;
      leanForward += stroke.lean;
      crouch = Math.abs(stroke.crouch) > Math.abs(crouch) ? stroke.crouch : crouch;
      // Eyes on the cut.
      if (swing?.at) lookTarget.copy(swing.at);
      if (stroke.feet.weight > 0.5) animator.setHandPose('left', 'relaxed');
    }
    // A recorded strike with a target: the axe's edge onto it at the blow.
    {
      // (A strike tried with `?strike=` is bent too, at its own moment of the blow: it is otherwise played as made.)
      const tried = triedReady(controller.comboStep % 3);
      const aimed = controller.state === 'attack' && !chopSwing ? swing?.aim ?? null : null;
      const bend = strikeAim?.update(`attack${(controller.comboStep % 3) + 1}`, controller.time, tried ? tried.contact : SWING_CONTACT, aimed, _aimStands.set(body.x, drawY, body.z), !!tried);
      if (bend?.length) reaches.push(...bend);
      aimBending = !!bend?.length;
    }
    braceAgainst(dt, speed, stroke !== null);
    keepHandsDry(dt, stroke !== null);
    const holdStyle: HoldStyle = held === 'axe' || held === 'pick' || held === 'hammer' ? held : 'none';
    // A recorded lift or setting down keeps the arms where the clip and the hold put them: kept clear of the body, they
    // were pushed off the log's ends by the hair's ball as the head went down past them, and let go of too slowly.
    // (The animation check measures the real body, not the ball: see docs/animation-pipeline.md.)
    // (Kept on through a recorded lift now. It was turned off for them once, when it pushed the hands off the log's
    // ends; turned back on part of the way through, an arm that was 6 cm in a thigh was thrown clear in one frame,
    // 29 cm. With the log following the recording, and the hands going to its ends, both hands arrive with it on.)
    animator.keepClearOfBody = !NO_CLEAR;
    animator.update({
      dt,
      state: downTime >= 0 && DOWN === RECORDED ? 'hit' : stroke && controller.state === 'attack' ? 'idle' : controller.state,
      // (Or a recorded strike bent onto a target: the forearm rolls for the axe's turn, as in the chop.)
      swinging: stroke !== null || aimBending,
      comboStep: controller.comboStep,
      time01: controller.state === 'attack' && controller.comboStep !== 1 && !chopSwing && !swing?.aim && equipment.held === 'axe' && !triedStrikes[controller.comboStep % 3] ? strikeShown(controller.time) : controller.time,
      position: controller.pos,
      yaw: heroYaw,
      velocity: velocityToShow(dt),
      groundAt: groundUnderHero,
      // (A recorded clip that moves the whole body moves the head too: turned to look on top of it, the head bowed
      // twice as far, and in a lift the arms came down against it, 18 cm inside its hair.)
      lookAt: screen === 'title' || downTime >= 0 || (task?.clip && task.phase === 'act') ? null : lookTarget,
      lookFocused: task !== null || attention.eyesOn !== null || (stroke !== null && swing?.at != null),
      reaches,
      crouch: tryPosture?.crouch ?? crouch,
      leanForward: tryPosture?.lean ?? leanForward,
      feet: feetOn ?? (stroke && stroke.feet.weight > 0.01 ? stroke.feet : undefined) ?? plantedFeet(dt),
      hipShift: stroke?.hipShift,
      trunk: stroke?.trunk,
      twist,
      fall,
      hitClip,
      down: downTime >= 0 && DOWN === RECORDED ? downPose : null,
      exertion: breath,
      hurt: bearing.hurt,
      ready: bearing,
      holdStyle,
      onFootstep: onHeroFootstep,
    });
    // A slime in his arms is where the baked move has it: as the pick-up or set-down goes, and after, where the
    // pick-up ended (the upper body holds that pose: refreshStance).
    if (carriedSlime) {
      // Between his palms, wherever the hands are. (Placed where the baked move's record had it, it hung at his hips
      // 38 cm under hands held at his chest: the lab's move ends with them there and its record of the slime does
      // not, 20 December 2026, scripts/runs/slime-carry.js.)
      const palms = (['left', 'right'] as const).map((hand) => {
        const bone = animator!.handBone(hand);
        const knuckle = bone?.children.find((c) => /Middle1$/.test(c.name));
        return bone && knuckle ? bone.getWorldPosition(new THREE.Vector3()).lerp(knuckle.getWorldPosition(new THREE.Vector3()), 0.6) : null;
      });
      const clip = task?.clip === 'lift_slime' || task?.clip === 'put_slime' ? task.clip : 'lift_slime';
      const move = bakedLogMoves.get(clip);
      const at = palms[0] && palms[1] ? _slimeAt.addVectors(palms[0], palms[1]).multiplyScalar(0.5) : move && bakedPropAt(clip, 'slime', task?.clip === clip ? (animator.performing ?? 1) * move.duration : move.duration, _slimeAt);
      if (at && palms[0] && palms[1]) {
        carriedSlime.object.position.set(at.x, at.y - carriedSlime.body.height / 2, at.z);
        // Taken from the ground, it hops up into his hands (a young slime wants to be held): from where it sat, in an
        // arc, over SLIME_HOP seconds. His hands do not reach the ground for it (the move's crouch is too shallow on
        // hero_base: the wrists stop 45 cm up), and put there in one frame it jumped 25 cm.
        if (slimeHop) {
          slimeHop.time += dt;
          const u = Math.min(1, slimeHop.time / SLIME_HOP);
          const e = u * u * (3 - 2 * u);
          carriedSlime.object.position.lerpVectors(slimeHop.from, carriedSlime.object.position, e);
          carriedSlime.object.position.y += Math.sin(Math.PI * u) * 0.08;
          if (u >= 1) slimeHop = null;
        }
        carriedSlime.object.rotation.y = heroYaw + Math.PI;
      } else if (at) {
        at.applyAxisAngle(_UP, heroYaw).add(_dir.set(body.x, drawY, body.z));
        carriedSlime.object.position.set(at.x, at.y - carriedSlime.body.height / 2, at.z);
        carriedSlime.object.rotation.y = heroYaw + Math.PI;
      }
    }
    if (waitingSlime && (!task || slimeOf.get(task.usable) !== waitingSlime) && waitingSlime !== carriedSlime) {
      slimes?.hold?.(waitingSlime, null);
      waitingSlime = null;
    }
    if (toolComes.left > 0) {
      toolComes.left = toolSwitch || equipment?.held !== toolComes.id ? 0 : Math.max(0, toolComes.left - dt);
      if (toolSwitch || !equipment || equipment.held !== toolComes.id) equipment?.turnInHand(toolComes.id, null);
      else equipment.settleInHand(toolComes.id, toolComes.from, THREE.MathUtils.smoothstep(1 - toolComes.left / TOOL_COMES, 0, 1));
    }
    if (toolSwitch && equipment?.held && toolTurn.planned > 0) {
      const hand = animator.handBone('right');
      if (hand) equipment.turnInHand(equipment.held, toolTurn.tool(animator.torsoToWorldQuaternion(switchRest.identity(), switchHung), hand.getWorldQuaternion(switchHold), switchAim));
    }
    // With the hero posed, the things hanging on it rest against the body as it now is.
    equipment?.settle(animator.collider, dt);
    equipment?.updateCloakSway(speed, dt);
    equipment?.hairMesh?.update(dt, HERO_WIND);
    // While the shield rests on the arm, note where it sits, for the next time it has to find its way there.
    if (equipment && controller.equipment.shield && !toolSwitch && !shieldOnWay) {
      hero.shieldMesh.updateWorldMatrix(true, false);
      hero.shieldMesh.matrixWorld.decompose(_onArm.p, _onArm.q, _unused);
      animator.worldToTorso(_onArm.p, guardPlace);
      animator.worldToTorsoQuaternion(_onArm.q, guardTurn);
    }
    // A shield on its way between the back and the arm is put where it has got to, on the body as it now is.
    if (shieldWay !== null && equipment) {
      shieldArc(shieldWay, shieldLive, shieldPlace, shieldTurn, _unused2);
      equipment.shieldInTransit(animator.torsoToWorld(shieldPlace, shieldPlace), animator.torsoToWorldQuaternion(shieldTurn, shieldTurnWorld));
    }

    // The trail of a swing: the outer part of the blade, through the fast middle of the arc.
    if (held && controller.state === 'attack' && controller.time > (stroke ? STRIKE : 0.2) && controller.time < (stroke ? 0.44 : 0.6) && equipment.toolTipAndBase(held, _toolTip, _toolBase)) {
      const alpha = stroke ? 0.3 : Math.sin(((controller.time - 0.2) / 0.4) * Math.PI) * 0.42;
      slashRibbon.pushSample(_toolTip, _toolBase.lerp(_toolTip, 0.55), alpha);
    }
  };

  // ----- Camera (hero/followCamera.ts) -----
  /** `fall` as the hero was last posed, for the camera. */
  let fallen = 0;
  const updateCamera = (dt: number, frame: InputFrame | null, snap = false) =>
    view.update(dt, frame, { body, drawY, crouch, fall: fallen, busy: !!task, shake: controller.cameraShake, frozen: controller.hitstopTimer > 0, state: controller.state, inspecting: task?.action === 'inspect' }, snap);
  updateCamera(0, null, true);

  // ----- Loop -----
  const noInput: InputFrame = { ...input.poll(), moveX: 0, moveZ: 0 };
  let titleTime = 0;
  let played = 0;

  const step = (dt: number, render = true) => {
    const frame = input.poll();
    stepped++;
    stepDt = dt;

    if (frame.mutePressed) {
      const muted = audio.toggleMute();
      hudHint.textContent = (captureRefused
        ? HINT.replace('Click to look', 'Drag to look')
        : HINT
      ).replace('Mute M', muted ? 'Unmute M (muted)' : 'Mute M');
    }

    if (screen === 'title') {
      if (worldReady && (frame.confirmPressed || frame.rollPressed)) setScreen('playing');
      updateHero(dt, noInput);
      // A slow drift around the hero while the title is up.
      titleTime += dt;
      view.yaw = START_YAW - 0.35 + Math.sin(titleTime * 0.15) * 0.25;
    } else if (screen === 'paused') {
      const stray = frame.pausePressed && performance.now() - pausedAt < 400;
      if ((frame.pausePressed && !stray) || frame.confirmPressed) setScreen('playing');
    } else if (book.isOpen) {
      if (frame.pausePressed || frame.usePressed) book.close();
      updateHero(dt, noInput);
    } else if (holding()) {
      // (The feature reads this frame's controls itself, in its update below, and closes on Esc.)
      updateHero(dt, noInput);
    } else if (frame.pausePressed && house.builds.aiming) {
      house.builds.stopAiming();
    } else if (frame.pausePressed) {
      setScreen('paused');
    } else {
      if (OUTFITS && frame.debugArmourPressed && equipment) {
        selectGearSet(gearSetIndex + 1);
        audio.toolEquip('sword', true);
      }
      if (OUTFITS && frame.gearTierPressed !== null && equipment) {
        selectGearSet(frame.gearTierPressed);
        audio.toolEquip('sword', true);
      }
      updateHero(dt, frame);
    }

    if (screen !== 'paused') {
      if (controller.hitstopTimer <= 0) {
        wood.update(dt);
        for (const { herd } of herds) herd.update(dt, body);
        food?.update(dt);
        if (fish && water.swimmers.length < fish.list.length) water.swimmers = fish.list.map((f) => f.object);
        if (herds.length) forest.clearFor(herds.flatMap(({ herd }) => herd.inSight));
      }
      syncGlb(dt);
      updateCamera(dt, screen === 'playing' ? frame : null, snapCamera);
      snapCamera = false;
      house.update(dt, view.focus, camera.position, carriedMaterial());
      forest.update(dt, camera, view.focus, body, renderer);
      if (controller.hitstopTimer <= 0) stirWater(dt);
      weather.update(dt, camera, view.focus);
      daytime.update(dt);
      daytime.apply();
      const featureStep = { dt, time: sceneryTime, playing: screen === 'playing', hitstop: controller.hitstopTimer > 0, input: frame };
      for (const f of featureList) f.update?.(featureStep);
      water.update(dt, view.focus);
      sceneryTime += dt;
      // Who is in the rain, and how wet they are.
      const rains = weather.rain > 0.01;
      if (rains || weather.held > 0 || weather.wet > 0) rainMap.update(renderer, dt, view.focus, wetness.things, handle.manual);
      if (glb) wetness.tend(glb.root, body, STUFF.cloth, dt, weather.rain, house.warmth(body.x, body.z));
      for (const { herd, stuff } of herds) for (const one of herd.list) if (one.object.visible) wetness.tend(one.object, one.body, stuff, dt, weather.rain);
      weather.inside = rains && glb !== null && (wetness.of(glb.root)?.open ?? 1) < 0.3;
      audio.weather(screen === 'playing' ? weather.rain : weather.rain * 0.5, level.shore!(body.x, body.z), weather.inside);
      // The controls are there to be learnt: after a while in play they step back (a pause brings them up again).
      played = screen === 'playing' ? played + dt : 0;
      hudHint.style.opacity = played > 40 ? '0' : '';
      news.time = Math.max(0, news.time - dt);
      hudPlace.textContent = news.time > 0 ? news.text : (house.status(body.x, body.z, carriedMaterial()) ?? featurePlace(body.x, body.z) ?? level.placeName(body.x, body.z));
      const free = screen === 'playing' && !task && downTime < 0 && !book.isOpen && !holding();
      const aiming = house.builds.aiming;
      const fits = aiming ? house.builds.aim(body.x, body.z, facing.x, facing.y) : false;
      const usable = free && !carried && !aiming ? nearestUsable() : null;
      const site = free && carried && !aiming ? house.siteFor(body.x, body.z, carriedMaterial()!) : null;
      const text = aiming
        ? `${fits ? `Mark the place for ${aiming.title.replace(/^A /, 'the ')}` : 'No room for it here'} · Esc lets it go`
        : site ? site.say : free && carried ? `Put down ${carried.label}` : usable ? promptFor(usable) : '';
      const prompt = text ? (aiming && !fits ? text : `E  ${text}`) : '';
      hudPrompt.textContent = prompt;
      hudPrompt.classList.toggle('hidden', !prompt);
    }
    if (render) {
      const from = performance.now();
      water.reflect(renderer, scene, camera);
      drawWorld();
      lastDraw = performance.now() - from;
    }
  };
  /** How long the last frame took to hand its picture over (the mirror and the main drawing). */
  let lastDraw = 0;

  let lastTs = performance.now();
  let slowFrames = 0;
  /** The sounds made ahead between two moments, for the performance report to name in a long frame. */
  const soundsBetween = (from: number, to: number) => {
    // (Timers and frames interleave loosely: a sound begun just before a long frame is counted in it.)
    const made = madeAheadLog.filter((m) => m.at >= from - 50 && m.at <= to);
    return made.length ? `  (made sound ${made.map((m) => `${m.name} ${m.ms} ms`).join(', ')})` : '';
  };
  // How it runs on this device, as text to copy from the pause screen (perfReport.ts).
  const perf = new PerfReport(renderer, (from = 0, to = 0) => ({
    screen: book.isOpen ? 'book' : screen,
    sharpness: Math.min(window.devicePixelRatio || 1, sharpness),
    doing: `${task ? `${task.action} ${task.phase}` : controller.state}${to ? soundsBetween(from, to) : ''}`,
  }));
  addReportButton(pauseScreen, perf, () => {
    water.reflect(renderer, scene, camera);
    drawWorld();
  });
  perf.watch(scene);
  (window as unknown as Record<string, unknown>).__PERF__ = perf;
  /** How long the last frame's own work took on the processor (the game and handing the drawing to the graphics chip). */
  let lastWork = 0;
  /** A hidden tab coming back is not a slow frame. */
  let wasHidden = false;
  document.addEventListener('visibilitychange', () => (wasHidden ||= document.visibilityState !== 'visible'));
  // Not every frame the screen can show is drawn where there is a limit (quality.ts): the rest of the time the
  // processor and the graphics chip rest, which is what keeps a phone cool. (A little under the frame's length, so a
  // screen showing 60 gives every second frame and not every third.)
  const frameLength = FRAMES_PER_SECOND > 0 ? 1000 / FRAMES_PER_SECOND - 3 : 0;
  const tick = (now: number) => {
    if (frameLength && !handle.manual && now - lastTs < frameLength) {
      requestAnimationFrame(tick);
      return;
    }
    const took = now - lastTs;
    if (wasHidden) wasHidden = document.visibilityState !== 'visible';
    else if (!handle.manual) perf.frame(took, lastWork, lastDraw);
    const dt = Math.min(took / 1000, 0.05);
    // Most of a forest's cost is pixels. Kept under 50 a second for a while, the picture gets a
    // little softer rather than the game slower. (A very long frame is a hidden tab, not a slow one.)
    if (!handle.manual && took < 120) {
      slowFrames = took > Math.max(20, frameLength + 9) ? slowFrames + 1 : Math.max(0, slowFrames - 2);
      const drawn = Math.min(window.devicePixelRatio || 1, sharpness);
      if (slowFrames > 60 && drawn > 1) {
        sharpness = Math.max(1, drawn - 0.25);
        slowFrames = 0;
        resize();
      }
    }
    lastTs = now;
    // The next frame is asked for first: an error in this one is reported (errorReport.ts) and the game goes on.
    // (Asked for after, one error anywhere in a frame stopped the game for good, which looks like a freeze.)
    requestAnimationFrame(tick);
    beat();
    if (!handle.manual) {
      const from = performance.now();
      try {
        step(dt);
      } catch (e) {
        console.error('A frame failed:', e);
      }
      lastWork = performance.now() - from;
    }
  };
  setReportState(() => ({
    screen,
    task: task ? `${task.action} ${task.phase} ${task.time.toFixed(2)} s, ${task.usable.label}` : null,
    hero: [+body.x.toFixed(2), +body.y.toFixed(2), +body.z.toFixed(2)],
    held: equipment?.held ?? null,
    carried: carried?.label ?? null,
    switching: toolSwitch ? `${toolSwitch.from} to ${toolSwitch.to}` : null,
    drawSharpness: sharpness,
    // What a frame draws, for the frame-time reports from a phone (docs/playing-on-a-phone.md).
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    shaders: renderer.info.programs?.length ?? 0,
    pixels: `${canvas.width}x${canvas.height}`,
    devicePixelRatio: window.devicePixelRatio,
  }));

  // Handle for automated checks and for poking at the game from the console.
  const handle = {
    /** True while a check is stepping the game itself; the normal loop then stands still. (In the checks it never runs: how long loading took would show in the pose they begin from.) */
    manual: ['verify', 'moves', 'still'].some((mode) => query.has(mode)),
    body,
    controller,
    level,
    /** Draw the frame as play does, with the picture's own passes (picture.ts): for a script that has moved the camera itself. */
    draw: () => drawWorld(),
    wood,
    house,
    water,
    weather,
    daytime,
    wetness,
    rainMap,
    slimes,
    rabbits,
    boars,
    fish,
    birds,
    food,
    wants,
    get smallLife() {
      return features.get('smallLife')?.api ?? null;
    },
    features: Object.fromEntries([...features].map(([name, f]) => [name, f.api ?? f])),
    /** Blows from animals (docs/animal-combat.md): his health, whether he is in a faint, and a blow to try. */
    combat: {
      get health() {
        return health;
      },
      set health(value: number) {
        health = value;
      },
      get fainted() {
        return faint >= 0;
      },
      get down() {
        return downTime >= 0;
      },
      /** `from`: which side of him it comes from, in radians: 0 ahead, a quarter turn to his left, half a turn behind. */
      hurt: (harm: number, throws = false, from = 0) => {
        const [ahead, left] = [Math.cos(from), Math.sin(from)];
        return takeBlow({ from: 'script', x: body.x, y: body.y + 1, z: body.z, dx: -(facing.x * ahead + facing.y * left), dz: -(facing.y * ahead - facing.x * left), harm, throws });
      },
    },
    forest,
    get chop() {
      return chop;
    },
    get equipment() {
      return equipment;
    },
    get animator() {
      return animator;
    },
    /** A target for his next recorded strikes (a point and the surface's normal, in the world), for a check; null for none. */
    get strikeTarget() {
      return strikeTargetGiven;
    },
    set strikeTarget(target: StrikeTarget | null) {
      strikeTargetGiven = target;
    },
    get strikeAim() {
      return strikeAim;
    },
    get heroModel() {
      return glb?.root ?? null;
    },
    get task() {
      return task;
    },
    /** The uses played as baked moves (bakedMoves.ts), for the checks: scripts/runs/use-check.js tries each. */
    bakedUses: BAKED_USES,
    /**
     * For the checks: the things a baked use is for, by their label: where each is, whether he has it, and a way to put
     * it somewhere (turned some way) to begin a try from.
     */
    useThings: (label: string) => {
      if (label === 'slime')
        return slimeUsables().map((u) => {
          const one = slimeOf.get(u)!;
          return { get x() { return one.body.x; }, get z() { return one.body.z; }, get taken() { return carriedSlime === one; }, place: (x: number, z: number, yaw: number) => one.placeAt(x, z, yaw) };
        });
      return level.usables
        .filter((u) => propOf(u) === label && u.object)
        .map((u) => {
          const home = { p: u.object!.position.clone(), q: u.object!.quaternion.clone(), h: u.height };
          return {
            get x() { return u.x; },
            get z() { return u.z; },
            get taken() { return !!u.taken; },
            /** `up`: that much higher than where it lay (on a bump, a stone; negative in a hollow), for scripts/runs/log-height.js. */
            place: (x: number, z: number, yaw: number, up = 0) => {
              level.group.attach(u.object!);
              u.object!.position.set(x, home.p.y + up, z);
              u.height = home.h + up;
              u.object!.quaternion.copy(home.q);
              u.object!.rotateY(yaw);
              u.object!.visible = true;
              Object.assign(u, { x, z, taken: false });
            },
          };
        });
    },
    /** Which way he faces, in radians (for the checks). */
    get heroYaw() {
      return heroYaw;
    },
    /** For the checks: turn him, as a turn that ended off square would leave him (scripts/runs/log-sweep.js). */
    set heroYaw(yaw: number) {
      heroYaw = yaw;
    },
    get carried() {
      return carried;
    },
    /** What he watches and how he bears himself (hero/attention.ts, bearing.ts), and the act of his own that is on. */
    attention,
    bearing,
    get ownAct() {
      return ownAct;
    },
    get stance() {
      return stance;
    },
    get toolSwitch() {
      return toolSwitch;
    },
    takes,
    renderer,
    scene,
    camera,
    step,
    gearSets: GEAR_SETS.map((g) => ({ id: g.id, tier: g.tier, name: g.name })),
    setGearSet: selectGearSet,
    setCamera: (yaw: number, pitch: number, distance = CAMERA_DISTANCE, height = CAMERA_FOCUS_HEIGHT) => view.place(yaw, pitch, distance, height),
    setScreen,
    get screen() {
      return screen;
    },
    /** With `?clips`: settles when the recorded clips are ready. */
    /** The squat and the bend asked of the body this frame, and how hard each hand is reaching (for tracing a use). */
    get posture() {
      return { crouch, lean: leanForward, reaches: reaches.map((r) => `${r.hand} ${r.weight.toFixed(2)}${r.follow === false ? ' no follow' : ''}`) };
    },
    /** For measuring: hold the body at this much squat and bend, whatever it is doing (null lets go). See scripts/stress/posture-map.js. */
    set tryPosture(p: { crouch: number; lean: number } | null) {
      tryPosture = p;
    },
    /** Where the use under way wants the hand this frame (interaction.ts), to set beside where the hand is drawn. */
    get usePose() {
      return usePose;
    },
    teleport: (x: number, y: number, z = 0) => {
      body.x = x;
      body.y = y;
      body.z = z;
      body.vx = 0;
      body.vz = 0;
      drawY = y;
      updateCamera(0, null, true);
    },
  };
  (window as unknown as Record<string, unknown>).__GAME__ = handle;
  requestAnimationFrame(tick);

  // ----- The loading screen (index.html) stays up until the world is in place (docs/loading.md) -----
  // In place: the hero's body is on, the woods are planted, no file has been on its way for a moment, and every
  // material's shaders are made (the first frame would otherwise stall on them). `__LOAD__` says what took how long.
  // (Checks, labs and scripted play wait for what they need themselves, and their pictures must not show the screen.)
  if (navigator.webdriver || ['lab', 'look', 'verify', 'moves', 'stress'].some((k) => query.has(k))) document.getElementById('loading')?.remove();
  const loadingScreen = document.getElementById('loading');
  const loadingFill = document.getElementById('loading-fill');
  const loadingText = document.getElementById('loading-text');
  const loadMarks: Record<string, number> = { script: Math.round(performance.now()) };
  const mark = (name: string) => (loadMarks[name] = Math.round(performance.now()));
  void forest.ready.then(() => mark('woods'));
  const showProgress = () => {
    if (!loadingScreen?.isConnected || worldReady) return;
    const part = loading.started ? loading.done / loading.started : 0;
    if (loadingFill) loadingFill.style.width = `${Math.round(8 + 82 * part)}%`;
    if (loadingText) loadingText.textContent = `Loading the woods · ${loading.done} of ${loading.started}`;
    setTimeout(showProgress, 150);
  };
  showProgress();
  void (async () => {
    while (!equipment || !glb) await new Promise((r) => setTimeout(r, 100));
    mark('hero');
    await forest.ready;
    await Promise.all(featureList.map((f) => f.ready?.catch((e) => console.error('a feature did not get ready:', e))));
    mark('features');
    for (let quiet = 0; quiet < 3; ) {
      await new Promise((r) => setTimeout(r, 100));
      quiet = loading.count === 0 ? quiet + 1 : 0;
    }
    mark('files');
    if (loadingText) loadingText.textContent = 'Putting it in place';
    if (loadingFill) loadingFill.style.width = '94%';
    // (`?blind`, scripted play that draws nothing but its shots (scripts/play.mjs): no shaders made ahead.)
    const blind = query.has('blind');
    if (!blind) try {
      await renderer.compileAsync(scene, camera);
      // What appears only later in play: dust, chips, sparks, a notch (warmup.ts).
      await renderer.compileAsync(toWarm, camera, scene);
    } catch (e) {
      console.warn('shaders not made ahead:', e);
    }
    // compileAsync leaves out what is first made as it is drawn: shadows, the pool's mirror, what the title's view does
    // not take in. They were made when play began, a stall of 0.3 s on a Mac and of seconds in Safari on a phone
    // (docs/loading.md). So the view from behind the hero is drawn here, all four ways, under the loading screen.
    const titleYaw = view.yaw;
    for (const turn of blind ? [] : [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      view.yaw = START_YAW + turn;
      updateCamera(0, null, true);
      water.reflect(renderer, scene, camera);
      drawWorld();
      await new Promise((r) => setTimeout(r, 0));
    }
    view.yaw = titleYaw;
    updateCamera(0, null, true);
    mark('shaders');
    worldReady = true;
    // The sounds are made now, a little at a time while the title is up (foley.ts). (Checks and scripted play would
    // have their luck moved by it: they make each the first time it is heard, as before.)
    if (!navigator.webdriver && !handle.manual && !['lab', 'look', 'stress', 'trials'].some((k) => query.has(k))) {
      void makeAhead().then((ms) => console.info(`sounds made ahead: ${ms} ms of work`));
    }
    if (loadingFill) loadingFill.style.width = '100%';
    loadingScreen?.classList.add('gone');
    setTimeout(() => loadingScreen?.remove(), 700);
    const slowest = [...loading.files].sort((a, b) => b.ms - a.ms).slice(0, 8);
    const bytes = loading.files.reduce((n, f) => n + f.bytes, 0);
    const counts = new Map<string, number>();
    for (const f of loading.files) counts.set(f.path, (counts.get(f.path) ?? 0) + 1);
    /** Files fetched more than once: each time is the whole file again. */
    const twice = [...counts].filter(([, n]) => n > 1).map(([path, n]) => `${path} ×${n}`);
    const report = { marks: loadMarks, files: loading.files.length, megabytes: +(bytes / 1e6).toFixed(1), slowest, twice };
    (window as unknown as Record<string, unknown>).__LOAD__ = report;
    console.info(`loaded in ${(loadMarks.shaders / 1000).toFixed(1)} s: ${report.files} files, ${report.megabytes} MB`, loadMarks);
  })();


  // `?lab` is the hero alone on a bare stage, with time and what it does under your hand (see lab.ts).
  // `?look=wrists` keeps the game as it is in a pane and shows its joints close up beside it (see look.ts).
  const labJoint = new URLSearchParams(location.search).get('lab');
  const lookAt = new URLSearchParams(location.search).get('look');
  if (labJoint !== null) startLab(handle, root, labJoint);
  else if (lookAt !== null) startLook(handle, root, lookAt);

  // `?moves` measures how the hero goes over the ground: sliding feet, starts and stops (see heroMoves.ts).
  if (query.has('moves')) {
    const begin = () => {
      if (!animator || !equipment || !glb || gearChanging) return void setTimeout(begin, 200);
      setScreen('playing');
      void Promise.all([forest.ready, allLoaded()]).then(() => {
        fixChance(seedOf('moves'));
        for (let i = 0; i < 90; i++) step(1 / 60, false);
        const { rows, frames } = measureMoves(handle);
        showMoves(rows, root);
        (window as unknown as Record<string, unknown>).__MOVES__ = { done: true, rows, frames };
      });
    };
    begin();
  }

  // `?verify` plays the hero through everything and reports any mesh inside the body.
  const verifyOnly = new URLSearchParams(location.search).get('verify');
  if (verifyOnly !== null) {
    const status = document.createElement('div');
    status.id = 'verify-status';
    root.appendChild(status);
    const begin = () => {
      if (!animator || !equipment || gearChanging) return void setTimeout(begin, 200); // the hero's body is still loading
      const settled = Promise.all([forest.ready, allLoaded()]).then(() => fixChance(seedOf('verify')));
      void settled.then(() => runVerification(handle, (text) => (status.textContent = `Checking: ${text}`), verifyOnly)).then((rows) => {
        status.remove();
        showReport(rows, root);
        (window as unknown as Record<string, unknown>).__VERIFY__ = { done: true, rows, failed: rows.filter(failed).map((r) => r.scenario) };
      });
    };
    begin();
  }
}
