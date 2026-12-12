import './game.css';
import * as THREE from 'three';
import { HeroController3D } from '../engine3d/animator3d';
import { Particles3D, SlashRibbon3D } from '../engine3d/fx3d';
import { GearMount } from '../engine3d/gearMount';
import { loadAndToonifyGlb, setGlbRimLight, type ImportedGlbCharacter } from '../engine3d/glbLoader';
import { buildHeroRig3D } from '../engine3d/heroBuilder';
import { fetchAsset, loadStaticGlb } from './assets';
import { HeroAudio, type SurfaceKind } from './audio';
import { clearOfBody } from './bodyShape';
import { Equipment, PLACEHOLDER_TOOLS, PLACEHOLDER_WEARABLES } from './equipment';
import { Input, type InputFrame } from './input';
import { runVerification, showReport } from './verify';
import { HeroAnimator, type Hand, type HandPoseName, type HoldStyle, type ReachSpec } from './heroAnimator';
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
} from './heroBehaviour';
import { buildLevel, groundHeight, moveBody, type Body, type Usable } from './level';

type Screen = 'title' | 'playing' | 'paused';

// Movement tuning (metres, seconds).
const ACCEL = 18;
const ROLL_SPEED = 6.4;
/** Window (seconds) to remember an action press made just before the current action ends. */
const INPUT_BUFFER_SECONDS = 0.15;

// Free third-person camera: it orbits the hero, turned with the mouse, arrows or right stick.
const CAMERA_FOV = 50;
const CAMERA_DISTANCE = 5.2;
const CAMERA_ZOOM_MIN = 2.6;
const CAMERA_ZOOM_MAX = 7.8;
const CAMERA_FOCUS_HEIGHT = 1.45;
const CAMERA_PITCH_MIN = -0.25; // radians; negative looks up from below the hero's shoulder
const CAMERA_PITCH_MAX = 1.25;
const MOUSE_SENSITIVITY = 0.0026; // radians per pixel
const LOOK_RATE = 2.4; // radians per second from keys or stick
/** Keep this far from any wall the camera is pushed against. */
const CAMERA_WALL_GAP = 0.32;

const HINT = 'Click to look · Wheel to zoom · Move WASD · Walk Shift · Use E · Attack J or click · Block K · Roll Space · Tool Q · Mute M · Pause Esc';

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

export function startGame(): void {
  // The studio's markup shares index.html; the game replaces it on screen.
  document.getElementById('app')?.remove();
  document.getElementById('toast')?.remove();
  document.title = 'The Spire';

  const root = document.createElement('div');
  root.id = 'game';
  root.innerHTML = `
    <canvas id="game-canvas"></canvas>
    <div id="game-hud" class="hidden">
      <div id="hud-place"></div>
      <div id="hud-prompt" class="hidden"></div>
      <div id="hud-hint">${HINT}</div>
    </div>
    <div id="title-screen" class="overlay">
      <h1>The Spire</h1>
      <p class="tagline">Every floor has a bell. Silence it.</p>
      <p class="prompt">Press Enter</p>
      <a class="studio-link" href="?studio">Character studio</a>
    </div>
    <div id="pause-screen" class="overlay hidden">
      <h2>Paused</h2>
      <p class="prompt">Esc to resume</p>
      <a class="studio-link" href="?studio">Character studio</a>
    </div>`;
  document.body.appendChild(root);

  const canvas = root.querySelector<HTMLCanvasElement>('#game-canvas')!;
  const hud = root.querySelector<HTMLElement>('#game-hud')!;
  const hudPlace = root.querySelector<HTMLElement>('#hud-place')!;
  const hudHint = root.querySelector<HTMLElement>('#hud-hint')!;
  const hudPrompt = root.querySelector<HTMLElement>('#hud-prompt')!;
  const titleScreen = root.querySelector<HTMLElement>('#title-screen')!;
  const pauseScreen = root.querySelector<HTMLElement>('#pause-screen')!;

  const audio = new HeroAudio();
  const unlockAudio = () => audio.unlock();
  window.addEventListener('keydown', unlockAudio, { passive: true });
  root.addEventListener('pointerdown', unlockAudio, { passive: true });

  // ----- Renderer, scene, light -----
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  window.addEventListener('beforeunload', () => {
    renderer.forceContextLoss();
    renderer.dispose();
  });

  const scene = new THREE.Scene();
  const sky = new THREE.Color(0x8a93a6);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 60, 520);

  scene.add(new THREE.HemisphereLight(0xc4d0e6, 0x4a433c, 1.7));
  const keyLight = new THREE.DirectionalLight(0xfff0dc, 2.3);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 55;
  const SHADOW_HALF = 13;
  keyLight.shadow.camera.left = -SHADOW_HALF;
  keyLight.shadow.camera.right = SHADOW_HALF;
  keyLight.shadow.camera.top = SHADOW_HALF;
  keyLight.shadow.camera.bottom = -SHADOW_HALF;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight, keyLight.target);
  /** The light comes in through the tower's open front, so every storey is lit the same way. */
  const keyOffset = new THREE.Vector3(-9, 18, 12);

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 16 / 9, 0.1, 700);

  const resize = () => {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  // ----- World -----
  const level = buildLevel();
  scene.add(level.group);
  // Floor 1's bell is not in the game yet (step 2), so its gate starts open; floor 2's stays shut.
  for (const gate of level.gates) level.setGateOpen(gate, gate.floor === 1);

  // Real assets replace placeholders when their files exist (paths from docs/demo-plan.md).
  void loadStaticGlb('props/bell.glb').then((bell) => {
    if (!bell) return;
    for (const floor of level.floors) {
      const placeholder = level.group.getObjectByName(`Bell_${floor.n}`);
      if (placeholder) placeholder.visible = false;
      const copy = bell.clone();
      copy.position.copy(floor.bell);
      level.group.add(copy);
    }
  });

  // ----- Hero -----
  // The built-in rig owns the weapons, shield and slash markers; the pipeline GLB (when present)
  // is the visible body and the gear is mounted on its sockets, exactly as in the studio.
  const hero = buildHeroRig3D();
  hero.weaponMeshes.sword.name = 'held:sword';
  hero.shieldMesh.name = 'shield:arm';
  const slashRibbon = new SlashRibbon3D();
  const particles = new Particles3D();
  const contactShadow = makeContactShadow();
  const controller = new HeroController3D(hero, slashRibbon, particles);
  controller.equipment = { weapon: 'sword', shield: true, vest: false, cloak: false, hood: false };
  hero.applyEquipment(controller.equipment);
  controller.setState('idle', true, 0.01);
  scene.add(hero.group, hero.clothCape.mesh, slashRibbon.mesh, particles.group, contactShadow);
  hero.skeletonHelper.visible = false;

  const gear = new GearMount(hero);
  let glb: ImportedGlbCharacter | null = null;
  let equipment: Equipment | null = null;
  let animator: HeroAnimator | null = null;
  /** What the hero is carrying in both arms, and the point in front of the chest it rides at. */
  let carried: Usable | null = null;
  let carryAnchor: THREE.Object3D | null = null;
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
  };
  // The stance sets the shield each time it changes; start without it.
  let armourStep = 0;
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
  }
  let toolSwitch: ToolSwitch | null = null;
  const SWITCH_REACH_SECONDS = 0.5;
  /** From the shield's centre out to where the hand takes hold of it, in metres. */
  const SHIELD_RIM = 0.24;
  /** Closest the wrist comes to its own shoulder joint while travelling, in metres. */
  const SHOULDER_GAP = 0.28;
  const _shoulder = new THREE.Vector3();
  /** A tool that passes between the hands takes longer. */
  const HAND_OVER_SECONDS = 1.0;
  /** Where the hands meet in front of the chest, in the torso's own space: the left's wrist and the right's. */
  const HAND_OVER_POINT = new THREE.Vector3(0.18, 1.04, 0.42);
  const HAND_OVER_POINT_RIGHT = new THREE.Vector3(-0.14, 0.99, 0.42);
  /** Outward palm targets (torso space) during tool switches so shafts & shields sweep outside the body. */
  const RIGHT_SWITCH_PALM = new THREE.Vector3(-0.22, -0.22, -0.95).normalize();
  const LEFT_SWITCH_PALM = new THREE.Vector3(-0.88, -0.22, 0.42).normalize();

  // Hide the built-in procedural fallback while hero_master.glb downloads so the player never flashes.
  hero.group.visible = false;
  hero.clothCape.mesh.visible = false;

  void (async () => {
    const buffer = await fetchAsset('hero/hero_master.glb');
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
      scene.add(loaded.root);
      gear.mount(loaded);
      hero.group.visible = false;
      hero.clothCape.mesh.visible = false;
      glb = loaded;
      animator = new HeroAnimator(loaded);
      // A calm standing pose made in code; a recorded `idle_calm` in the hero's file replaces it.
      animator.addClip(animator.makeStandClip('stand'));
      equipment = new Equipment(loaded, hero);
      equipment.fitGrip();
      carryAnchor = equipment.anchor('Spine2', new THREE.Vector3(0, 0.98, 0.34));
      for (const tool of PLACEHOLDER_TOOLS) equipment.carry(tool);
      holdTool('sword');
    } catch (err) {
      console.warn('hero_master.glb could not be loaded; using the built-in hero', err);
      hero.group.visible = true;
      hero.applyEquipment(controller.equipment);
    }
  })();

  const body: Body = { ...level.spawn, vx: 0, vz: 0, radius: 0.22, height: 1.6 };
  /** Unit direction the hero faces on the floor plane (x, z). Starts facing the tower. */
  const facing = new THREE.Vector2(1, 0);
  const rollDir = new THREE.Vector2(1, 0);
  /** Drawn height: follows the body but eases, so stairs read as a slope rather than a judder. */
  let drawY = body.y;

  /** Camera orbit: yaw 0 puts the camera on the +z side; it starts behind the hero, facing the tower. */
  let camYaw = -Math.PI / 2;
  let camPitch = 0.22;
  let camDist = CAMERA_DISTANCE;
  /** How far back and how high the camera sits; changed only by checks that need a close look. */
  let camReach = CAMERA_DISTANCE;
  let camHeight = CAMERA_FOCUS_HEIGHT;
  const input = new Input(canvas);
  let screen: Screen = 'title';
  const setScreen = (next: Screen) => {
    if (screen === 'title' && next === 'playing') camYaw = -Math.PI / 2; // end the title drift behind the hero
    screen = next;
    titleScreen.classList.toggle('hidden', next !== 'title');
    pauseScreen.classList.toggle('hidden', next !== 'paused');
    hud.classList.toggle('hidden', next === 'title');
    if (next !== 'playing' && document.pointerLockElement === canvas) document.exitPointerLock();
  };

  // Clicking the view captures the mouse for looking around. The browser releases it on Esc
  // (without sending the key), so losing the capture mid-game is how Esc pauses.
  root.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a')) return;
    if (screen !== 'playing') setScreen('playing');
    if (document.pointerLockElement !== canvas && !captureRefused) {
      // Some hosts (an embedded preview pane) refuse mouse capture; dragging turns the camera there.
      void (async () => {
        try {
          await canvas.requestPointerLock?.();
        } catch {
          captureRefused = true;
          hudHint.textContent = HINT.replace('Click to look', 'Drag to look').replace('J or click', 'J');
        }
      })();
    }
  });
  let captureRefused = false;
  document.addEventListener('pointerlockchange', () => {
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
    const sin = Math.sin(camYaw);
    const cos = Math.cos(camYaw);
    move.set(cos * frame.moveX + sin * frame.moveZ, -sin * frame.moveX + cos * frame.moveZ);
  };

  // ----- Stance and tool decide how the hero moves -----
  let stance: StanceId = 'relaxed';
  let locomotion = { walkSpeed: 1.8, runSpeed: 4.6 };
  let stanceKey = '';
  const toolInHand = () => equipment?.held ?? 'empty';
  /** Knocked down: seconds since the blow, or -1 when on their feet. */
  let downTime = -1;
  const DOWN = { fall: 0.4, lie: 1.5, rise: 0.7 };

  // Input buffers (seconds remaining) so presses right before an action ends feel crisp and responsive.
  let bufAttack = 0;
  let bufRoll = 0;
  let bufUse = 0;
  let bufTool = 0;
  let wasBlocking = false;
  let wasInTower: boolean | null = null;
  let shakeAmp = 0;
  let shakePhase = 0;
  let curFov = CAMERA_FOV;

  const triggerShake = (amount: number) => {
    shakeAmp = Math.max(shakeAmp, amount);
  };

  const surfaceAt = (x: number, y: number, z: number): SurfaceKind => {
    if (x > -8 || y > 1.0) return 'stone';
    if (Math.abs(z) < 2.2) return 'path';
    return 'grass';
  };

  const refreshStance = () => {
    const tool = toolInHand();
    stance = downTime >= 0 ? 'down' : carried ? 'carrying' : (TOOLS[tool]?.stance ?? 'relaxed');
    const key = `${stance}/${tool}`;
    if (key === stanceKey || !animator) return;
    stanceKey = key;
    const has = (name: string) => animator!.has(name);
    const set = locomotionFor(stance, tool, has);
    animator.setLocomotion(set);
    const holdClip = resolveClip(TOOLS[tool]?.hold ?? [], stance, tool, has);
    animator.setHoldClip(holdClip);
    locomotion = set;
  };

  /** Cleanly finish an in-progress tool switch if interrupted by a dodge or hit. */
  const abortToolSwitch = () => {
    if (!toolSwitch || !equipment) return;
    const target = toolSwitch.phase === 'stow' ? toolSwitch.from : toolSwitch.to;
    equipment.release();
    holdTool(target);
    toolSwitch = null;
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
    contactDone: boolean;
  }
  let task: UseTask | null = null;

  const actionFor = (usable: Usable): ActionId =>
    usable.kind === 'notice' ? 'inspect' : usable.kind === 'carry' ? 'lift' : usable.kind === 'tree' && equipment?.held ? 'strike' : 'reach';
  const promptFor = (usable: Usable) => {
    if (usable.kind === 'notice') return 'Inspect';
    if (usable.kind === 'carry') return `Lift ${usable.label}`;
    if (usable.kind === 'item') return `Pick up ${usable.label}`;
    return TOOLS[toolInHand()]?.strikeVerb ?? 'Touch';
  };

  const nearestUsable = () => {
    let best: Usable | null = null;
    let bestScore = Infinity;
    for (const usable of level.usables) {
      if (usable.taken) continue;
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
    return best;
  };

  const startUse = () => {
    const usable = nearestUsable();
    if (!usable || !animator) return;
    const action = actionFor(usable);
    const def = ACTIONS[action];
    // Reaching stands at the distance that suits the height; other actions use their own.
    const standOff = action === 'reach' ? reachStandOff(usable.height) : def.standOff;
    const toward = new THREE.Vector2(usable.x - body.x, usable.z - body.z);
    if (toward.lengthSq() < 1e-6) toward.copy(facing);
    toward.normalize();
    // A tree is touched on its bark; anything else at its centre.
    const surface = usable.kind === 'tree' ? usable.radius : 0;
    const tool = toolInHand();
    const has = (name: string) => animator!.has(name);
    task = {
      usable,
      action,
      stand: new THREE.Vector2(usable.x - toward.x * (usable.radius + standOff), usable.z - toward.y * (usable.radius + standOff)),
      point: new THREE.Vector3(usable.x - toward.x * surface, body.y + usable.height, usable.z - toward.y * surface),
      toward,
      hand: freeHand(equipment?.held ?? null),
      phase: 'approach',
      time: 0,
      seconds: def.seconds,
      clip: resolveClip(action === 'strike' ? (TOOLS[tool]?.strike ?? []) : def.clip, stance, tool, has),
      contactDone: false,
    };
  };

  /** Put down what is carried: no walking up to anything, the act starts where the hero stands. */
  const startDrop = () => {
    if (!carried || !animator) return;
    const tool = toolInHand();
    const clip = resolveClip(ACTIONS.drop.clip, stance, tool, (name) => animator!.has(name));
    task = {
      usable: carried,
      action: 'drop',
      stand: new THREE.Vector2(body.x, body.z),
      point: new THREE.Vector3(body.x + facing.x * 0.45, body.y + 0.11, body.z + facing.y * 0.45),
      toward: facing.clone(),
      hand: 'right',
      phase: 'act',
      time: 0,
      seconds: clip ? Infinity : ACTIONS.drop.seconds,
      clip,
      contactDone: false,
    };
    if (clip) animator.perform(clip);
  };

  /** The two hands under the ends of a thing held in both arms. */
  const holdTargets = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const palmUp = new THREE.Vector3(0, 1, 0);
  const holdWithBothHands = (object: THREE.Object3D, weight: number) => {
    if (weight <= 0.001) return;
    object.updateWorldMatrix(true, false);
    const centre = object.getWorldPosition(_dir);
    // The thing's own long axis, pointing toward the hero's left.
    const axis = _axis.set(1, 0, 0).transformDirection(object.matrixWorld);
    if (axis.x * Math.cos(heroYaw) - axis.z * Math.sin(heroYaw) < 0) axis.negate();
    holdTargets.left.copy(centre).addScaledVector(axis, 0.2).y -= 0.06;
    holdTargets.right.copy(centre).addScaledVector(axis, -0.2).y -= 0.06;
    reaches.push({ hand: 'left', target: holdTargets.left, weight, palm: palmUp });
    reaches.push({ hand: 'right', target: holdTargets.right, weight, palm: palmUp });
  };
  const _axis = new THREE.Vector3();

  /** The wrist stops this far short of what is reached for, so the palm arrives on it. */
  const REACH_WRIST_BACK = 0.09;

  /** Runs once when an action reaches its contact moment. */
  const onContact = (t: UseTask) => {
    if (t.action === 'lift' && t.usable.object && carryAnchor) {
      // Taken up: from here it rides in front of the chest (and eases into place there).
      if (equipment?.held) holdTool(null);
      carryAnchor.attach(t.usable.object);
      t.usable.taken = true;
      carried = t.usable;
      audio.liftOrDrop(true);
    } else if (t.action === 'drop' && t.usable.object) {
      // Set down on the ground just ahead, where it can be lifted again.
      const object = t.usable.object;
      level.group.attach(object);
      object.position.copy(t.point);
      object.rotation.set(0, heroYaw, 0);
      t.usable.x = t.point.x;
      t.usable.z = t.point.z;
      t.usable.taken = false;
      carried = null;
      audio.liftOrDrop(false);
      particles.spawnDust(t.point.x, body.y, t.point.z, 3, 0.7);
    } else if (t.action === 'strike') {
      const tool = equipment?.held ?? null;
      const chipColor = tool === 'pick' ? 0xc8d4e0 : tool === 'axe' ? 0xd9b37c : 0xe6d2a2;
      particles.spawnSparks(t.point, 12, chipColor);
      particles.spawnDust(t.point.x, t.point.y, t.point.z, 3, 0.55);
      audio.impact(tool);
      controller.hitstopTimer = Math.max(controller.hitstopTimer, 0.045);
      triggerShake(0.08);
    } else if (t.action === 'reach' && t.usable.kind === 'item' && t.usable.object) {
      // The item changes hands: from here on it moves with the hand.
      animator?.handBone(t.hand)?.attach(t.usable.object);
      t.usable.taken = true;
      audio.pickup();
    }
  };
  const finishUse = (t: UseTask) => {
    if (t.usable.kind === 'item' && t.usable.taken) t.usable.object?.removeFromParent(); // into the bag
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
  let clearWeightLeft = 1;
  let clearWeightRight = 1;
  let shieldSwitchExtra = 0;

  const switchGrip = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const switchLocal = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const switchPoint = { left: new THREE.Vector3(), right: new THREE.Vector3() };
  const heldToolPts: THREE.Vector3[] = [];
  const shieldArmPts: THREE.Vector3[] = [];
  const _toolTip = new THREE.Vector3();
  const _toolBase = new THREE.Vector3();
  const _gripL = new THREE.Vector3();
  const _gripLLocal = new THREE.Vector3();

  /** Steers the hero through a use. Returns true while the use owns the hero's movement. */
  const runTask = (dt: number): boolean => {
    const t = task;
    if (!t) return false;
    t.time += dt;
    if (t.phase === 'approach') {
      const dx = t.stand.x - body.x;
      const dz = t.stand.y - body.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.07 && t.time < 2.5) {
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
      facing.copy(t.toward);
      const off = Math.atan2(facing.x, facing.y) - heroYaw;
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.14 || t.time > 0.65) {
        t.phase = 'act';
        t.time = 0;
        const swing = t.clip && /^attack([123])$/.exec(t.clip);
        if (swing) {
          // A combat swing goes through the game's state machine, which owns its trail and timing.
          controller.setState('attack', true, 0.06);
          controller.comboStep = Number(swing[1]) - 1;
          audio.swing(equipment?.held ?? null, controller.comboStep);
          t.clip = null;
        } else if (t.clip) {
          animator?.perform(t.clip);
          t.seconds = Infinity; // the clip decides when it is over
        }
      }
      return true;
    }

    // ----- act -----
    let progress: number;
    if (t.action === 'strike' && !t.clip) progress = controller.state === 'attack' ? controller.time : 1;
    else if (t.clip) progress = animator?.performing ?? 1;
    else progress = Math.min(1, t.time / t.seconds);

    const def = ACTIONS[t.action];
    if (!t.contactDone && progress >= def.contact) {
      t.contactDone = true;
      onContact(t);
    }

    if (t.action !== 'strike') {
      // Out, hold through the contact, and back.
      const shape = THREE.MathUtils.smoothstep(Math.min(progress / 0.38, (1 - progress) / 0.38, 1), 0, 1);
      if (t.usable.object) {
        // Lifting: the hands go under it before it leaves the ground. Putting down: they let go after.
        if (t.action === 'lift' && !t.contactDone) holdWithBothHands(t.usable.object, THREE.MathUtils.smoothstep(progress / def.contact, 0.2, 1));
        if (t.action === 'drop' && t.contactDone) holdWithBothHands(t.usable.object, 1 - THREE.MathUtils.smoothstep((progress - def.contact) / (1 - def.contact), 0, 0.6));
      }
      const posture = postureForHeight(t.usable.height);
      crouch = posture.crouch * shape;
      leanForward = (t.action === 'inspect' ? posture.lean + 0.32 : posture.lean) * shape;
      if (t.action === 'reach') {
        const forward = _dir.set(t.toward.x, 0, t.toward.y);
        // The wrist stops short of the point so the hand, not the wrist, arrives on it.
        reachTarget.copy(t.point).addScaledVector(forward, -REACH_WRIST_BACK);
        if (t.usable.kind !== 'tree' && t.usable.height <= 1.25) reachTarget.y += 0.05; // palm down onto it
        // Palm to the bark for a tree, down onto a thing lying below the shoulder, forward for one above.
        if (t.usable.kind === 'tree' || t.usable.height > 1.25) palm.copy(forward);
        else palm.set(0, -1, 0);
        reaches.push({ hand: t.hand, target: reachTarget, weight: shape, palm });
      }
    }
    if (progress >= 1) finishUse(t);
    return true;
  };
  const _dir = new THREE.Vector3();
  const _identity = new THREE.Quaternion();

  const updateHero = (dt: number, frame: InputFrame) => {
    // Hitstop freezes the hero for a few frames on a heavy hit; the world waits with it.
    if (controller.hitstopTimer > 0) {
      controller.update(dt, true);
      return;
    }
    reaches.length = 0;
    crouch = 0;
    leanForward = 0;
    twist = 0;
    clearWeightLeft = 1;
    clearWeightRight = 1;
    shieldSwitchExtra = 0;

    // Tick input buffers so presses just before an action ends execute seamlessly.
    bufAttack = frame.attackPressed ? INPUT_BUFFER_SECONDS : Math.max(0, bufAttack - dt);
    bufRoll = frame.rollPressed ? INPUT_BUFFER_SECONDS : Math.max(0, bufRoll - dt);
    bufUse = frame.usePressed ? INPUT_BUFFER_SECONDS : Math.max(0, bufUse - dt);
    bufTool = frame.toolPressed ? INPUT_BUFFER_SECONDS : Math.max(0, bufTool - dt);

    // ----- Knocked down: fall, lie, get up. Nothing else happens meanwhile -----
    if (frame.debugKnockPressed && downTime < 0) {
      downTime = 0;
      task = null;
      abortToolSwitch();
      controller.setState('hit', true, 0.05);
      audio.hit();
      triggerShake(0.16);
    }
    if (downTime >= 0) {
      downTime += dt;
      if (downTime > DOWN.fall + DOWN.lie + DOWN.rise) downTime = -1;
    }
    if (frame.debugHitPressed && downTime < 0) {
      task = null;
      abortToolSwitch();
      controller.setState('hit', true, 0.05);
      audio.hit();
      triggerShake(0.12);
    }
    refreshStance();
    const rules = STANCES[stance];

    toWorld(frame);
    if (frame.walkHeld) move.multiplyScalar(locomotion.walkSpeed / locomotion.runSpeed);
    if (!rules.canMove) move.set(0, 0);
    const before = controller.state;
    const locked = before === 'attack' || before === 'dodge' || before === 'hit';

    // Buffered tool switch fires as soon as hero is free.
    if (bufTool > 0 && equipment && !toolSwitch && !task && !carried && downTime < 0 && !locked) {
      bufTool = 0;
      const to = equipment.nextTool();
      const from = equipment.held;
      toolSwitch = { from, to, phase: from ? 'stow' : 'draw', time: 0, seconds: 0, step: 0, start: null, grabbedAt: new THREE.Vector3() };
    }

    // ----- A use in progress steers the hero; input from the player takes over again -----
    if (bufUse > 0 && !task && !locked && !toolSwitch && rules.canMove) {
      bufUse = 0;
      if (carried) startDrop();
      else startUse();
    }
    if (task && task.phase !== 'act' && (move.length() > 0.01 || bufRoll > 0 || bufAttack > 0)) task = null;
    const using = runTask(dt);
    if (carried?.object) {
      // The carried thing settles into the arms, and both hands stay under it.
      const k = 1 - Math.exp(-9 * dt);
      carried.object.position.multiplyScalar(1 - k);
      carried.object.quaternion.slerp(_identity, k);
      holdWithBothHands(carried.object, 1);
    }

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
      }
      sw.time += dt;
      const u = Math.min(1, sw.time / sw.seconds);
      const start = sw.start;
      /** Send a hand along a body-clearing path, `s` of the way from one place to another. */
      const send = (
        hand: Hand,
        from: THREE.Vector3,
        to: THREE.Vector3,
        s: number,
        weight: number,
        opts: { margin?: number; palm?: THREE.Vector3 } = {}
      ) => {
        if (weight <= 0.001) return;
        const eased = THREE.MathUtils.smootherstep(s, 0, 1);
        const point = clearOfBody(from, to, eased, hand === 'left' ? 1 : -1, switchPoint[hand], opts.margin ?? 1.56);
        // Keep the hand out from its own shoulder on the way: passing close to the joint folds
        // the arm right up and whips the elbow round. The ends are left where they are.
        const shoulder = animator!.shoulderPosition(hand, _dir);
        if (shoulder) {
          animator!.worldToTorso(shoulder, _shoulder);
          const gap = point.distanceTo(_shoulder);
          if (gap < SHOULDER_GAP && gap > 1e-4) {
            _dir.subVectors(point, _shoulder).multiplyScalar(SHOULDER_GAP / gap).add(_shoulder);
            point.lerp(_dir, Math.sin(Math.PI * eased));
          }
        }
        // Handed over in the torso's own space: the animator places it on this frame's body.
        reaches.push({ hand, target: point, weight, space: 'torso', palm: opts.palm });
      };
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
        const grips: Array<[Hand, THREE.Vector3 | null]> = [
          ['right', id ? equipment.stowPoint(id, switchGrip.right) : null],
          ['left', withShield ? equipment.shieldStowPoint(switchGrip.left) : null],
        ];
        // Ease clearance off right at the grab/release instant (u ~ 0.5) so the wrist still lands cleanly on the grip.
        const nearContact = 1 - THREE.MathUtils.smoothstep(Math.abs(u - 0.5), 0.03, 0.14);
        clearWeightRight = 1 - nearContact;
        if (withShield) {
          clearWeightLeft = 1 - nearContact;
          shieldSwitchExtra = 0.095 * bell;
        }
        const rightHasTool = (sw.phase === 'stow' && u < 0.5) || (sw.phase === 'draw' && u >= 0.5);
        const leftHasShield = withShield && ((sw.phase === 'stow' && u < 0.5) || (sw.phase === 'draw' && u >= 0.5));
        let behind = false;
        for (const [hand, grip] of grips) {
          if (!grip) continue;
          const gripLocal = animator.worldToTorso(grip, switchLocal[hand]);
          // The shield is taken by its rim at the left shoulder blade: no arm reaches the middle of the back.
          if (hand === 'left') gripLocal.x += SHIELD_RIM;
          behind ||= gripLocal.z < 0;
          const margin = hand === 'right' ? (rightHasTool ? 1.82 : 1.56) : leftHasShield ? 1.78 : 1.56;
          const switchPalm = hand === 'right' && rightHasTool ? RIGHT_SWITCH_PALM : hand === 'left' && leftHasShield ? LEFT_SWITCH_PALM : undefined;
          if (u < 0.5) send(hand, start[hand], gripLocal, part(0, 0.5), ends, { margin, palm: switchPalm });
          else send(hand, gripLocal, start[hand], part(0.5, 1), ends, { margin, palm: switchPalm });
        }
        // One hand reaching behind turns the chest that way; both at once bend forward instead.
        if (withShield) leanForward = Math.max(leanForward, 0.14 * bell);
        else if (behind) twist = -0.42 * bell;
        fire(0, 0.5, () => {
          holdTool(sw.phase === 'stow' ? null : sw.to);
          audio.toolEquip(id, sw.phase === 'draw');
        });
      } else if (id) {
        // ----- The tool hangs where only the left hand reaches: it passes between the hands -----
        const leftHand = animator.handBone('left');
        const gripLocal = animator.worldToTorso(equipment.stowPoint(id, switchGrip.left)!, switchLocal.left);
        if (sw.phase === 'draw') {
          const nearGrab = 1 - THREE.MathUtils.smoothstep(Math.abs(u - 0.4), 0.03, 0.12);
          clearWeightLeft = 1 - nearGrab;
          // Left hand to the tool, then both hands to the front, where the right takes it.
          if (sw.step === 0) send('left', start.left, gripLocal, part(0, 0.4), ends, { margin: 1.72 });
          else if (u < 0.76) send('left', sw.grabbedAt, HAND_OVER_POINT, part(0.4, 0.76), 1, { margin: 1.92, palm: LEFT_SWITCH_PALM });
          else send('left', HAND_OVER_POINT, start.left, part(0.76, 1), ends, { margin: 1.66 });
          if (u >= 0.4) {
            send('right', start.right, HAND_OVER_POINT_RIGHT, part(0.4, 0.76), THREE.MathUtils.smoothstep(Math.min(part(0.4, 0.58), (1 - u) / 0.14), 0, 1), {
              margin: 1.65,
              palm: u >= 0.76 ? RIGHT_SWITCH_PALM : undefined,
            });
          }
          fire(0, 0.4, () => {
            sw.grabbedAt.copy(gripLocal);
            if (leftHand) equipment!.grab(id, leftHand);
            audio.toolEquip(id, true);
          });
          fire(1, 0.76, () => {
            holdTool(sw.to);
            equipment!.release();
          });
          twist = 0.42 * Math.sin(Math.PI * part(0, 0.76)); // toward the left shoulder
        } else {
          const nearStow = 1 - THREE.MathUtils.smoothstep(Math.abs(u - 0.76), 0.03, 0.12);
          clearWeightLeft = 1 - nearStow;
          // Both hands to the front, the left takes it, then carries it to where it hangs.
          if (u < 0.34) send('left', start.left, HAND_OVER_POINT, part(0, 0.34), ends, { margin: 1.72 });
          else if (sw.step < 2) send('left', HAND_OVER_POINT, gripLocal, part(0.34, 0.76), 1, { margin: 1.92, palm: LEFT_SWITCH_PALM });
          else send('left', sw.grabbedAt, start.left, part(0.76, 1), ends, { margin: 1.66 });
          send('right', start.right, HAND_OVER_POINT_RIGHT, part(0, 0.34), THREE.MathUtils.smoothstep(Math.min(u / 0.16, (0.58 - u) / 0.2, 1), 0, 1), {
            margin: 1.72,
            palm: u < 0.34 ? RIGHT_SWITCH_PALM : undefined,
          });
          fire(0, 0.34, () => {
            holdTool(null);
            if (leftHand) equipment!.grab(id, leftHand, true);
          });
          fire(1, 0.76, () => {
            sw.grabbedAt.copy(gripLocal);
            equipment!.release();
            audio.toolEquip(id, false);
          });
          twist = 0.42 * Math.sin(Math.PI * part(0.3, 1));
        }
      }

      if (u >= 1) {
        if (sw.phase === 'stow' && sw.to) {
          sw.phase = 'draw';
          sw.time = 0;
          sw.seconds = 0;
          sw.step = 0;
          sw.start = null;
        } else {
          toolSwitch = null;
        }
      }
    }

    const moving = move.length() > 0.01;
    if (!locked && moving) facing.copy(move).normalize();

    // ----- Actions (with input buffering & late-attack roll-cancel) -----
    const armed = toolInHand() !== 'empty' && !toolSwitch;
    const canRollCancel = before === 'attack' && controller.time > 0.65 && !using;
    if (using || !rules.canMove) {
      // nothing else starts mid-use or on the floor
    } else if (bufRoll > 0 && rules.canRoll && before !== 'dodge' && before !== 'hit' && (before !== 'attack' || canRollCancel)) {
      bufRoll = 0;
      if (toolSwitch) abortToolSwitch();
      // Roll where the stick points, or the way the hero faces.
      if (moving) rollDir.copy(move).normalize();
      else rollDir.copy(facing);
      facing.copy(rollDir);
      controller.setState('dodge', true, 0.05);
      audio.roll();
      particles.spawnDust(body.x, body.y, body.z, 5, 0.9);
    } else if (bufAttack > 0 && armed && before !== 'dodge' && before !== 'hit' && (before !== 'attack' || controller.time > 0.45)) {
      bufAttack = 0;
      // Each swing can be aimed: turn to the held direction before it starts.
      if (moving) facing.copy(move).normalize();
      controller.setState('attack', true, 0.06);
      audio.swing(equipment?.held ?? null, controller.comboStep);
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
    if (state === 'dodge') {
      body.vx = rollDir.x * ROLL_SPEED;
      body.vz = rollDir.y * ROLL_SPEED;
    } else if (state === 'attack') {
      if (controller.time > 0.24 && controller.time < 0.52 && !using) {
        const lunge = controller.comboStep === 2 ? 2.6 : 1.8;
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
      ease(move.x * scale, move.y * scale, ACCEL);
    }

    moveBody(body, level, dt);

    // ----- State for the game's own events (slash trail, combos) -----
    if (state !== 'attack' && state !== 'dodge' && state !== 'hit') {
      const speed = Math.hypot(body.vx, body.vz);
      if (blocking) controller.setState('block', false, 0.1);
      else if (speed > (locomotion.walkSpeed + locomotion.runSpeed) / 2) controller.setState('run', false, 0.1);
      else if (speed > 0.25) controller.setState('walk', false, 0.1);
      else controller.setState('idle', false, 0.14);
    }

    // ----- Facing: each stance turns at its own rate -----
    if (rules.turnRate > 0) {
      const off = Math.atan2(facing.x, facing.y) - heroYaw;
      heroYaw += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-rules.turnRate * dt));
    }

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
    const picked = task?.action === 'reach' && task.contactDone;
    const held = equipment?.held ?? null;
    let right: HandPoseName = held ? 'grip' : 'relaxed';
    let left: HandPoseName = controller.equipment.shield ? 'fist' : twoHanded ? 'grip' : 'relaxed';
    if (carried) {
      // Flat under what is carried.
      right = 'open';
      left = 'open';
    } else if (toolSwitch) {
      // Open the reaching hand as it approaches a stowed grip, then close once it holds the tool.
      if (reaching('right') && !held) right = 'open';
      if (reaching('left')) left = toolSwitch.step >= 1 && !controller.equipment.shield ? 'grip' : controller.equipment.shield ? 'fist' : 'open';
    } else {
      if (reaching('right') && !held) right = picked && task?.hand === 'right' ? 'pinch' : 'open';
      if (reaching('left') && !controller.equipment.shield && !twoHanded) left = picked && task?.hand === 'left' ? 'pinch' : 'open';
    }
    animator.setHandPose('right', right, equipment?.gripScale(held) ?? 1);
    animator.setHandPose('left', left, twoHanded ? equipment?.gripScale(held) ?? 1 : 1);
  };

  const groundUnderHero = (x: number, z: number) => groundHeight(level, x, z, body.y);

  const onHeroFootstep = (footPos: THREE.Vector3, speed01: number) => {
    const surface = surfaceAt(body.x, body.y, body.z);
    audio.footstep(surface, speed01);
    const dustCount = speed01 > 0.65 ? 3 : 1;
    particles.spawnDust(footPos.x, Math.max(body.y, footPos.y - 0.04), footPos.z, dustCount, 0.55 + speed01 * 0.45);
  };

  const syncGlb = (dt: number) => {
    // Contact shadow stays planted directly under the hero's feet.
    contactShadow.position.set(body.x, drawY + 0.015, body.z);
    const fallScale = downTime >= 0 ? 1.35 : 1.0;
    contactShadow.scale.set(fallScale, fallScale, 1);

    if (!animator || !equipment || !glb) return;
    if (controller.hitstopTimer > 0) return;

    // Zone-matched rim light: warm sunlight outdoors, cool stone light inside the Spire.
    const inTower = body.x > -8;
    if (inTower !== wasInTower) {
      wasInTower = inTower;
      setGlbRimLight(glb.root, inTower ? 0x9ec8e8 : 0xffe9c8, inTower ? 0.22 : 0.18);
    }

    const speed = Math.hypot(body.vx, body.vz);
    const rolling = controller.state === 'dodge';
    const spineFlex = Math.max(crouch, leanForward * 0.9, Math.abs(twist) * 1.4, speed > 2.2 ? 0.45 : 0);
    equipment.updateStowedGear(dt, speed, spineFlex, rolling, shieldSwitchExtra);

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

    // Gather held tool & left-hand (shield or handover tool) sample points for the body-clearance pass.
    equipment.heldToolPoints(held, heldToolPts);
    shieldArmPts.length = 0;
    if (controller.equipment.shield && hero.shieldMesh.visible) {
      hero.shieldMesh.updateWorldMatrix(true, false);
      const r = 0.24;
      for (const [sx, sy, sz] of [
        [0, 0, 0],
        [r, 0, 0],
        [-r, 0, 0],
        [0, r, 0],
        [0, -r, 0],
      ]) {
        shieldArmPts.push(new THREE.Vector3(sx, sy, sz).applyMatrix4(hero.shieldMesh.matrixWorld));
      }
    } else if (toolSwitch) {
      const swId = toolSwitch.phase === 'stow' ? toolSwitch.from : toolSwitch.to;
      if (swId && equipment.stowHand(swId) === 'left' && toolSwitch.step === 1) {
        equipment.stowedToolPoints(swId, shieldArmPts);
      }
    }

    // The hero looks at what they are using; otherwise where the camera is looking.
    if (task) lookTarget.copy(task.point);
    else lookTarget.copy(camFocus).addScaledVector(camDir, -9);
    // 0 upright .. 1 flat, through the fall, the lie and the get-up.
    const fall =
      downTime < 0
        ? 0
        : downTime < DOWN.fall
          ? downTime / DOWN.fall
          : downTime < DOWN.fall + DOWN.lie
            ? 1
            : Math.max(0, 1 - (downTime - DOWN.fall - DOWN.lie) / DOWN.rise);

    const holdStyle: HoldStyle = held === 'axe' || held === 'pick' || held === 'hammer' ? held : 'none';
    animator.update({
      dt,
      state: controller.state,
      comboStep: controller.comboStep,
      time01: controller.time,
      position: controller.pos,
      yaw: heroYaw,
      velocity: controller.vel,
      groundAt: groundUnderHero,
      lookAt: screen === 'title' || downTime >= 0 ? null : lookTarget,
      lookFocused: task !== null,
      reaches,
      crouch,
      leanForward,
      twist,
      fall,
      holdStyle,
      heldToolPoints: heldToolPts,
      shieldArmPoints: shieldArmPts,
      clearWeight: { left: clearWeightLeft, right: clearWeightRight },
      onFootstep: onHeroFootstep,
    });

    // Stylized swing trails for non-sword tools (axe, pick, hammer) during active swing frames.
    if (held && held !== 'sword') {
      if (controller.state === 'attack' && controller.time > 0.18 && controller.time < 0.62) {
        if (equipment.toolTipAndBase(held, _toolTip, _toolBase)) {
          const alpha = Math.sin(((controller.time - 0.18) / 0.44) * Math.PI) * 0.72;
          slashRibbon.pushSample(_toolTip, _toolBase, alpha);
        }
        slashRibbon.update(dt, 'dagger');
      } else {
        slashRibbon.clear();
      }
    }
  };

  // ----- Camera -----
  const camFocus = new THREE.Vector3(body.x, body.y + CAMERA_FOCUS_HEIGHT, body.z);
  const camDir = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const rayOrigin = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const updateCamera = (dt: number, frame: InputFrame | null, snap = false) => {
    if (frame) {
      camYaw -= frame.lookDX * MOUSE_SENSITIVITY + frame.lookRateX * LOOK_RATE * dt;
      camPitch += frame.lookDY * MOUSE_SENSITIVITY + frame.lookRateY * LOOK_RATE * dt;
      camPitch = Math.min(CAMERA_PITCH_MAX, Math.max(CAMERA_PITCH_MIN, camPitch));
      if (Math.abs(frame.zoomDelta) > 1e-4) {
        camReach = THREE.MathUtils.clamp(camReach + frame.zoomDelta * 0.55, CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX);
      }
    }
    // The focus follows the drawn hero closely; a little lag takes the edge off stairs and rolls.
    const k = snap ? 1 : 1 - Math.exp(-14 * dt);
    camFocus.x += (body.x - camFocus.x) * k;
    camFocus.y += (drawY + camHeight - crouch * 0.28 - camFocus.y) * k;
    camFocus.z += (body.z - camFocus.z) * k;

    // Multi-ray wall avoidance (center + 4 near-plane corners) so grazing walls never clips through.
    camDir.set(Math.cos(camPitch) * Math.sin(camYaw), Math.sin(camPitch), Math.cos(camPitch) * Math.cos(camYaw));
    camRight.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
    camUp.crossVectors(camRight, camDir).normalize();
    let minDist = camReach;
    const offsets: Array<[number, number]> = [
      [0, 0],
      [0.2, 0.14],
      [-0.2, 0.14],
      [0.2, -0.14],
      [-0.2, -0.14],
    ];
    raycaster.far = camReach + CAMERA_WALL_GAP;
    for (const [ox, oy] of offsets) {
      rayOrigin.copy(camFocus).addScaledVector(camRight, ox).addScaledVector(camUp, oy);
      raycaster.set(rayOrigin, camDir);
      const hit = raycaster.intersectObjects(level.cameraSolids, false)[0];
      if (hit) minDist = Math.min(minDist, Math.max(0.55, hit.distance - CAMERA_WALL_GAP));
    }
    // Pull in at once (never show the inside of a wall), ease back out.
    camDist = minDist < camDist || snap ? minDist : camDist + (minDist - camDist) * (1 - Math.exp(-6 * dt));

    // Smooth framerate-independent harmonic camera shake.
    const ctrlShake = controller.cameraShake > 0 ? controller.cameraShake * 0.08 : 0;
    shakeAmp = Math.max(shakeAmp * Math.exp(-14 * dt), ctrlShake);
    shakePhase += dt * 42;
    const sx = Math.sin(shakePhase) * shakeAmp;
    const sy = Math.cos(shakePhase * 1.37) * shakeAmp * 0.7;

    // Subtle dynamic FOV framing (widens gently during sprint/roll, tightens slightly on block/inspect).
    const speed = Math.hypot(body.vx, body.vz);
    const targetFov =
      controller.state === 'dodge'
        ? CAMERA_FOV + 4.0
        : controller.state === 'block' || task?.action === 'inspect'
          ? CAMERA_FOV - 2.5
          : CAMERA_FOV + THREE.MathUtils.clamp((speed - 2.5) * 1.1, 0, 2.8);
    curFov = snap ? CAMERA_FOV : curFov + (targetFov - curFov) * (1 - Math.exp(-7 * dt));
    if (Math.abs(camera.fov - curFov) > 0.02) {
      camera.fov = curFov;
      camera.updateProjectionMatrix();
    }

    camera.position.copy(camFocus).addScaledVector(camDir, camDist);
    camera.position.addScaledVector(camRight, sx).addScaledVector(camUp, sy);
    camera.lookAt(camFocus);

    // Snap directional shadow target to texel grid to eliminate shadow-edge shimmer while moving.
    const texel = (SHADOW_HALF * 2) / 2048;
    const snapX = Math.round(camFocus.x / texel) * texel;
    const snapY = Math.round(camFocus.y / texel) * texel;
    const snapZ = Math.round(camFocus.z / texel) * texel;
    keyLight.target.position.set(snapX, snapY, snapZ);
    keyLight.position.set(snapX, snapY, snapZ).add(keyOffset);
  };
  updateCamera(0, null, true);

  // ----- Loop -----
  const noInput: InputFrame = { ...input.poll(), moveX: 0, moveZ: 0 };
  let titleTime = 0;

  const step = (dt: number, render = true) => {
    const frame = input.poll();

    if (frame.mutePressed) {
      const muted = audio.toggleMute();
      hudHint.textContent = (captureRefused
        ? HINT.replace('Click to look', 'Drag to look').replace('J or click', 'J')
        : HINT
      ).replace('Mute M', muted ? 'Unmute M (muted)' : 'Mute M');
    }

    if (screen === 'title') {
      if (frame.confirmPressed || frame.rollPressed) setScreen('playing');
      updateHero(dt, noInput);
      // A slow drift around the hero while the title is up.
      titleTime += dt;
      camYaw = -Math.PI / 2 - 0.35 + Math.sin(titleTime * 0.15) * 0.25;
    } else if (screen === 'paused') {
      const stray = frame.pausePressed && performance.now() - pausedAt < 400;
      if ((frame.pausePressed && !stray) || frame.confirmPressed) setScreen('playing');
    } else if (frame.pausePressed) {
      setScreen('paused');
    } else {
      if (frame.debugArmourPressed && equipment) {
        // Dev: one more placeholder piece per press, then all off.
        armourStep = (armourStep + 1) % (PLACEHOLDER_WEARABLES.length + 1);
        if (armourStep === 0) for (const w of PLACEHOLDER_WEARABLES) equipment.unwear(w.slot);
        else equipment.wear(PLACEHOLDER_WEARABLES[armourStep - 1]);
      }
      if (frame.debugGatesPressed) {
        const open = !level.gates.every((g) => g.open);
        for (const gate of level.gates) level.setGateOpen(gate, open);
      }
      updateHero(dt, frame);
    }

    if (screen !== 'paused') {
      syncGlb(dt);
      updateCamera(dt, screen === 'playing' ? frame : null);
      hudPlace.textContent = level.placeName(body.x, body.y);
      const free = screen === 'playing' && !task && downTime < 0;
      const usable = free && !carried ? nearestUsable() : null;
      const prompt = free && carried ? `Put down ${carried.label}` : usable ? promptFor(usable) : '';
      hudPrompt.textContent = prompt ? `E  ${prompt}` : '';
      hudPrompt.classList.toggle('hidden', !prompt);
    }
    if (render) renderer.render(scene, camera);
  };

  let lastTs = performance.now();
  const tick = (now: number) => {
    const dt = Math.min((now - lastTs) / 1000, 0.05);
    lastTs = now;
    if (!handle.manual) step(dt);
    requestAnimationFrame(tick);
  };

  // Handle for automated checks and for poking at the game from the console.
  const handle = {
    /** True while a check is stepping the game itself; the normal loop then stands still. */
    manual: false,
    body,
    controller,
    level,
    get equipment() {
      return equipment;
    },
    get animator() {
      return animator;
    },
    get heroModel() {
      return glb?.root ?? null;
    },
    get task() {
      return task;
    },
    get carried() {
      return carried;
    },
    get stance() {
      return stance;
    },
    get toolSwitch() {
      return toolSwitch;
    },
    camera,
    step,
    setCamera: (yaw: number, pitch: number, distance = CAMERA_DISTANCE, height = CAMERA_FOCUS_HEIGHT) => {
      camYaw = yaw;
      camPitch = pitch;
      camReach = distance;
      camHeight = height;
    },
    setScreen,
    get screen() {
      return screen;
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

  // `?verify` plays the hero through everything and reports any mesh inside the body.
  if (new URLSearchParams(location.search).has('verify')) {
    const status = document.createElement('div');
    status.id = 'verify-status';
    root.appendChild(status);
    const begin = () => {
      if (!animator || !equipment) return void setTimeout(begin, 200); // the hero is still loading
      void runVerification(handle, (text) => (status.textContent = `Checking: ${text}`)).then((rows) => {
        status.remove();
        showReport(rows, root);
        (window as unknown as Record<string, unknown>).__VERIFY__ = { done: true, rows };
      });
    };
    begin();
  }
}
