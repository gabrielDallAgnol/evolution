/**
 * The pose lab: `?pose`.
 *
 * The hero's own body alone on a floor, put in a pose by hand. Drag a white dot (hips, chest, head, a hand, its
 * fingers, an elbow, a foot, its toes, a knee) and the body follows as far as the rules of poseRig.ts let it: joint ranges, folds, reach,
 * no limb inside the body or the ground, balance, strength. What stopped it is written at the right. Each joint
 * wears a spot that goes from green to red with its stress: the turning force gravity asks of it over its strength,
 * or how far it is from where a person keeps that joint at ease, whichever is more. On the floor are what he stands on and the point under
 * his centre of mass.
 *
 * Nothing is animated and no clip is played: every pose is solved from where the dots are.
 *
 * From a script: `__POSE__` (see the end of this file).
 */
import * as THREE from 'three';
import { gaitForBody, rest, RUN, stride, WALK } from './moveBook';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { addDaylight, setPicture, SUN_OFFSET } from '../world/daylight';
import { loadBodyGlb } from '../assets';
import { BASE_BODY } from '../hero/bodySkeleton';
import { tidySkinWeights } from '../hero/skinWeights';
import { SkinStrain } from './skinStrain';
import { BODY_LIMITS, TWO_HAND_HOLD } from '../hero/bodyModel';
import { PLACEHOLDER_TOOLS } from '../hero/equipment';
import { bushFor, BERRY } from '../world/food';
import { PoseRig, SEAT_FRONT, badness, clonePose, lerpPose, type Broken, type Pose, type Reading } from './poseRig';
import { SkinInside } from './poseSkin';

const DEG = THREE.MathUtils.RAD2DEG;
/** Moves flow through their keys (poseAt); `?keyed` stops at every key as before, to compare. */
const FLOWING = typeof location === 'undefined' || !new URLSearchParams(location.search).has('keyed');
const PRESETS = ['stand', 'squat', 'bend', 'reach up', 'reach forward', 'one leg', 'sit', 'sit on the floor', 'take from the floor'];

interface Handle {
  name: string;
  /** The bone the dot sits on. */
  bone: string;
  /** Change the pose so that the dot would be at `point`. */
  pull: (pose: Pose, point: THREE.Vector3, rig: PoseRig) => void;
  dot: THREE.Mesh;
}

export async function startPoseLab(): Promise<void> {
  document.getElementById('app')?.remove();
  document.getElementById('toast')?.remove();
  document.title = 'Pose lab';
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#8f96a3';
  const font = 'font:13px/1.35 ui-monospace,Menlo,monospace;color:#fff';
  const bar = document.createElement('div');
  bar.id = 'pose-bar';
  bar.style.cssText = `position:fixed;left:0;top:0;padding:8px;display:flex;flex-direction:column;gap:6px;${font};z-index:2;max-width:330px;user-select:none;text-shadow:0 1px 2px #0008`;
  const panel = document.createElement('div');
  panel.id = 'pose-panel';
  panel.style.cssText = `position:fixed;right:0;top:0;bottom:0;width:min(380px,46vw);padding:10px;box-sizing:border-box;overflow:auto;background:#1c2028e0;${font};z-index:2`;
  document.body.append(bar, panel);

  // The body the hero wears (`?body=hero_base` for the one at a person's proportions: bodySkeleton.ts).
  const body = await loadBodyGlb(`armour/set_${BASE_BODY}.glb`);
  if (!body) {
    bar.textContent = `The hero body (public/assets/armour/set_${BASE_BODY}.glb) could not be loaded.`;
    return;
  }
  body.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    tidySkinWeights(m);
    m.castShadow = true;
    m.frustumCulled = false;
  });

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  setPicture(renderer);
  renderer.domElement.style.cssText = 'display:block';
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8f96a3);
  const sun = addDaylight(scene);
  sun.target.position.set(0, 0.8, 0);
  sun.position.copy(sun.target.position).add(SUN_OFFSET);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ color: 0x767d6c, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const grid = new THREE.GridHelper(12, 120, 0x4c5246, 0x686e5f);
  grid.position.y = 0.001;
  scene.add(floor, grid, body);

  const rig = new PoseRig(body);
  const strain = new SkinStrain(rig.mesh);
  const skin = new SkinInside(rig.mesh);
  let pose = rig.pose;
  let enforce = true;
  /** The rest of the body goes where it is least stressed as a dot is dragged; what was dragged itself stays put. */
  let follow = true;
  const placed = new Set<string>();
  rig.cap = 0.7;
  const isPlaced = (name: string) => placed.has(name) || (name === 'left hand' && !pose.hang[0]) || (name === 'right hand' && !pose.hang[1]);

  // ----- The view -----
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.8, 0);
  /** Look from a place, at the middle of him or at a place given: `view(x, y, z, tx, ty, tz)`. */
  const lookFrom = (x: number, y: number, z: number, tx = 0, ty = 0.8, tz = 0) => {
    camera.position.set(x, y, z);
    controls.target.set(tx, ty, tz);
    controls.update();
  };
  lookFrom(2.6, 1.3, 3.6);
  const fit = () => {
    const w = Math.max(200, window.innerWidth - panel.offsetWidth);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, window.innerHeight);
    camera.aspect = w / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  fit();
  window.addEventListener('resize', fit);

  // ----- What is drawn over the body -----
  const over = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });
  const ball = new THREE.SphereGeometry(1, 20, 14);
  const spots = new Map<string, THREE.Mesh>();
  const spotFor = (name: string) => {
    let spot = spots.get(name);
    if (!spot) {
      spot = new THREE.Mesh(ball, over(0x44cc44, 0.8));
      spot.renderOrder = 5;
      scene.add(spot);
      spots.set(name, spot);
    }
    return spot;
  };
  const stressColor = (s: number) => (s > 1 ? new THREE.Color(0xd020c0) : new THREE.Color().setHSL(0.33 * (1 - Math.min(1, s)), 0.9, 0.48));

  const chestBone = () => rig.bone('Spine2');
  const chestBack = () => chestBone().getWorldQuaternion(new THREE.Quaternion()).invert();
  const hand = (k: number) => (p: Pose, at: THREE.Vector3) => {
    p.hang[k] = false;
    p.aim[k] = false;
    p.handWorld[k].copy(at);
    p.hand[k].copy(chestBone().worldToLocal(at.clone()));
  };
  const elbow = (k: number, side: string) => (p: Pose, at: THREE.Vector3, r: PoseRig) => {
    const way = at.clone().sub(r.at(`${side}Arm`).lerp(r.at(`${side}Hand`), 0.5));
    if (way.length() > 0.02) p.elbow[k].copy(way.normalize().applyQuaternion(chestBack()));
  };
  const foot = (k: number) => (p: Pose, at: THREE.Vector3, r: PoseRig) => {
    p.foot[k].copy(at);
    // Near the ground it is on the ground.
    if (p.foot[k].y < r.ankleUp + 0.025) p.foot[k].y = r.ankleUp;
  };
  const knee = (k: number, side: string) => (p: Pose, at: THREE.Vector3, r: PoseRig) => {
    const way = at.clone().sub(r.at(`${side}UpLeg`).lerp(r.at(`${side}Foot`), 0.5));
    if (way.length() > 0.02) p.knee[k].copy(way.normalize());
  };
  const fingers = (k: number, side: string) => (p: Pose, at: THREE.Vector3, r: PoseRig) => {
    const way = at.clone().sub(r.at(`${side}Hand`));
    if (way.length() > 0.02) p.palm[k].copy(way.normalize().applyQuaternion(r.bone(`${side}ForeArm`).getWorldQuaternion(new THREE.Quaternion()).invert()));
  };
  // Turning a foot turns the knee with it: the leg turns at the hip.
  const toes = (k: number) => (p: Pose, at: THREE.Vector3, r: PoseRig) => {
    const way = at.clone().sub(p.foot[k]);
    if (Math.hypot(way.x, way.z) < 0.03) return;
    const turn = Math.atan2(way.x, way.z) - r.footWay[k];
    p.knee[k].applyAxisAngle(new THREE.Vector3(0, 1, 0), turn - p.footTurn[k]);
    p.footTurn[k] = turn;
  };
  const made: Array<Omit<Handle, 'dot'>> = [
    { name: 'hips', bone: 'Hips', pull: (p, at) => p.hips.copy(at) },
    {
      name: 'chest',
      bone: 'Neck',
      pull: (p, at, r) => {
        const u = at.clone().sub(p.hips);
        const lean = Math.atan2(u.z, u.y);
        p.side = Math.atan2(u.x, Math.hypot(u.y, u.z));
        // The pelvis goes with the lean as far as the hips let it; past that the back rounds by itself. Worked out
        // from where the dot is asked to be and not from the pose he is in, so that it comes out the same each time.
        const hipsStop = (with_: number) => {
          const tried = clonePose(p);
          [tried.lean, tried.curl] = [with_, 0];
          return r.read(tried).broken.some((b) => b.rule === 'range' && / hip /.test(b.text));
        };
        let far = lean;
        if (lean > 0 && hipsStop(lean)) {
          let [lo, hi] = [Math.min(0, lean), lean];
          for (let n = 0; n < 6; n++) {
            const mid = (lo + hi) / 2;
            if (hipsStop(mid)) hi = mid;
            else lo = mid;
          }
          far = lo;
        }
        r.solve(pose);
        [p.lean, p.curl] = [far, Math.min(0.85, (lean - far) * 1.6)];
      },
    },
    {
      name: 'head',
      bone: 'HeadTop_End',
      pull: (p, at, r) => {
        const v = at.clone().sub(r.at('Neck')).applyQuaternion(chestBack());
        p.nod = Math.atan2(v.z, v.y);
        p.tilt = Math.atan2(v.x, Math.hypot(v.y, v.z));
      },
    },
    { name: 'left hand', bone: 'LeftHand', pull: hand(0) },
    { name: 'right hand', bone: 'RightHand', pull: hand(1) },
    { name: 'left fingers', bone: 'LeftHandMiddle1', pull: fingers(0, 'Left') },
    { name: 'right fingers', bone: 'RightHandMiddle1', pull: fingers(1, 'Right') },
    { name: 'left toes', bone: 'LeftToeBase', pull: toes(0) },
    { name: 'right toes', bone: 'RightToeBase', pull: toes(1) },
    { name: 'left elbow', bone: 'LeftForeArm', pull: elbow(0, 'Left') },
    { name: 'right elbow', bone: 'RightForeArm', pull: elbow(1, 'Right') },
    { name: 'left foot', bone: 'LeftFoot', pull: foot(0) },
    { name: 'right foot', bone: 'RightFoot', pull: foot(1) },
    { name: 'left knee', bone: 'LeftLeg', pull: knee(0, 'Left') },
    { name: 'right knee', bone: 'RightLeg', pull: knee(1, 'Right') },
  ];
  const handles: Handle[] = made.map((h) => {
    const dot = new THREE.Mesh(ball, over(0xffffff, 1));
    dot.renderOrder = 9;
    dot.scale.setScalar(0.017);
    const rim = new THREE.Mesh(ball, over(0x14161a, 1));
    rim.renderOrder = 8;
    rim.scale.setScalar(1.45);
    dot.add(rim);
    scene.add(dot);
    return { ...h, dot };
  });

  // On the floor: what he stands on, and the point under his centre of mass.
  const ring = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x40e060, depthTest: false }));
  ring.renderOrder = 4;
  const drop = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x40a0ff, depthTest: false }));
  drop.renderOrder = 4;
  const comDot = new THREE.Mesh(ball, over(0x40a0ff, 1));
  comDot.renderOrder = 6;
  comDot.scale.setScalar(0.022);
  const underDot = new THREE.Mesh(new THREE.CircleGeometry(0.025, 20), over(0x40a0ff, 1));
  underDot.renderOrder = 6;
  underDot.rotation.x = -Math.PI / 2;
  const seatBox = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1, 0.5), new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9 }));
  seatBox.castShadow = seatBox.receiveShadow = true;
  seatBox.visible = false;
  scene.add(ring, drop, comDot, underDot, seatBox);

  // ----- The bar -----
  const row = (label: string) => {
    const el = document.createElement('div');
    el.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;align-items:center';
    if (label) el.append(Object.assign(document.createElement('span'), { textContent: label }));
    bar.appendChild(el);
    return el;
  };
  const button = (host: HTMLElement, label: string, press: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'font:inherit;padding:3px 8px;border:1px solid #0006;border-radius:4px;background:#2a2f3a;color:#fff;cursor:pointer';
    b.onclick = press;
    host.appendChild(b);
    return b;
  };
  const slider = (label: string, min: number, max: number, step: number, get: (p: Pose) => number, set: (p: Pose, v: number) => void, unit: string) => {
    const el = row(label);
    const input = Object.assign(document.createElement('input'), { type: 'range', min: String(min), max: String(max), step: String(step) });
    input.style.width = '130px';
    const value = document.createElement('span');
    el.append(input, value);
    input.oninput = () => move((p) => set(p, Number(input.value)));
    return () => {
      input.value = String(get(pose));
      value.textContent = `${get(pose).toFixed(0)}${unit}`;
    };
  };
  const title = row('');
  title.innerHTML = '<b>Pose lab</b>&nbsp; drag a white dot; drag elsewhere to turn the view';
  const poses = row('pose');
  for (const name of PRESETS) button(poses, name, () => api.preset(name));
  const views = row('view');
  button(views, 'corner', () => lookFrom(2.6, 1.3, 3.6));
  button(views, 'front', () => lookFrom(0, 0.9, 4.6));
  button(views, 'side', () => lookFrom(-4.6, 0.9, 0));
  button(views, 'top', () => lookFrom(0, 5.4, 0.01));
  const handButton = button(views, 'hand: auto', () => {
    handView = handView === 'auto' ? 'left' : handView === 'left' ? 'right' : handView === 'right' ? 'off' : 'auto';
    handButton.textContent = `hand: ${handView}`;
  });
  const rules = row('rules');
  const rulesButton = button(rules, 'stop me', () => api.enforce(!enforce));
  const pinButton = button(rules, 'hands go with the body', () => move((p) => (p.pinned = !p.pinned)));
  const bodyRow = row('body');
  const followButton = button(bodyRow, 'follows', () => {
    follow = !follow;
    show();
  });
  button(bodyRow, 'let go of all', () => api.letGo());
  const capRow = row('most stress');
  const capInput = Object.assign(document.createElement('input'), { type: 'range', min: '20', max: '100', step: '5', value: '70' });
  capInput.style.width = '130px';
  const capValue = document.createElement('span');
  capRow.append(capInput, capValue);
  capInput.oninput = () => api.cap(Number(capInput.value) / 100);
  const sliders = [
    slider('carried', 0, 60, 1, (p) => p.load, (p, v) => (p.load = v), ' kg'),
    slider('turn chest', -70, 70, 1, (p) => p.twist * DEG, (p, v) => (p.twist = v / DEG), '°'),
    slider('round back', -20, 50, 1, (p) => p.curl * DEG, (p, v) => (p.curl = v / DEG), '°'),
    slider('turn head', -90, 90, 1, (p) => p.turn * DEG, (p, v) => (p.turn = v / DEG), '°'),
  ];
  sliders.push(
    slider('heels up', 0, 60, 1, (p) => Math.max(p.heel[0], p.heel[1]) * DEG, (p, v) => (p.heel = [v / DEG, v / DEG]), '°'),
    slider('seat', 0, 60, 1, () => (rig.seat ?? 0) * 100, (_p, v) => api.seat(v < 15 ? null : v / 100), ' cm')
  );
  const hands = row('carried in');
  const handButtons = (['both', 'left', 'right'] as const).map((which) => button(hands, which, () => move((p) => (p.loadIn = which))));

  // ----- Moving -----
  let reading: Reading;
  let stopped: Broken[] = [];
  let crushed = 0;
  const show = () => {
    for (const j of reading.joints) {
      const spot = spotFor(j.name);
      spot.scale.setScalar(0.03 + 0.035 * Math.min(1.2, j.stress));
      (spot.material as THREE.MeshBasicMaterial).color.copy(stressColor(j.stress));
    }
    place();
    const fine = reading.margin >= 0;
    (ring.material as THREE.LineBasicMaterial).color.set(fine ? 0x40e060 : 0xff3030);
    ring.geometry.setFromPoints(reading.support.map((q) => new THREE.Vector3(q.x, 0.004, q.y)));
    comDot.position.copy(reading.com);
    underDot.position.set(reading.com.x, 0.005, reading.com.z);
    (underDot.material as THREE.MeshBasicMaterial).color.set(fine ? 0x40a0ff : 0xff3030);
    drop.geometry.setFromPoints([reading.com, new THREE.Vector3(reading.com.x, 0.004, reading.com.z)]);

    seatBox.visible = rig.seat !== null;
    if (rig.seat !== null) {
      seatBox.scale.y = rig.seat;
      seatBox.position.set(0, rig.seat / 2, SEAT_FRONT - 0.25);
    }
    rulesButton.textContent = enforce ? 'rules: stop me' : 'rules: only show';
    followButton.textContent = follow ? 'follows the dot' : 'stays as put';
    capInput.value = String(Math.round(rig.cap * 100));
    capValue.textContent = rig.cap < 1 ? `${Math.round(rig.cap * 100)}%` : 'no cap';
    for (const h of handles) if (h !== lit) (h.dot.material as THREE.MeshBasicMaterial).color.set(isPlaced(h.name) ? 0x8fd0ff : 0xffffff);
    pinButton.textContent = pose.pinned ? 'hands: stay in place' : 'hands: go with the body';
    handButtons.forEach((b, i) => (b.style.background = ['both', 'left', 'right'][i] === pose.loadIn ? '#4a6fa5' : '#2a2f3a'));
    for (const set of sliders) set();

    const css = (s: number) => `#${stressColor(s).getHexString()}`;
    const lines = reading.joints
      .map((j) => {
        const width = Math.round(Math.min(1, j.stress) * 100);
        return `<tr title="${j.note}"><td>${j.name}</td><td style="text-align:right">${j.torque.toFixed(0)}</td><td style="text-align:right">${(j.effort * 100).toFixed(0)}%</td><td style="text-align:right">${(j.used * 100).toFixed(0)}%</td><td style="width:90px"><div style="height:9px;background:#0006"><div style="height:9px;width:${width}%;background:${css(j.stress)}"></div></div></td></tr>`;
      })
      .join('');
    const list = (items: Broken[], head: string, color: string) =>
      items.length ? `<div style="margin:8px 0;padding:6px;border-left:3px solid ${color};background:#0004"><b>${head}</b><br>${[...new Set(items.map((b) => b.text))].join('<br>')}</div>` : '';
    const worst = [...reading.joints].sort((a, b) => b.stress - a.stress)[0];
    panel.innerHTML =
      list(stopped, 'Stopped by', '#ffb020') +
      list(reading.broken, 'Rules broken', '#ff3030') +
      `<div>most stressed: <b style="color:${css(worst.stress)}">${worst.name}</b> (${worst.note})</div>` +
      `<div>balance: centre of mass ${fine ? `${(reading.margin * 100).toFixed(0)} cm inside` : `<b style="color:#ff5050">${(-reading.margin * 100).toFixed(0)} cm outside</b>`} what he stands on${reading.propped ? '; a hand or knee is on the ground, so the leg and back numbers are too high' : ''}</div>` +
      `<div>skin crushed: <span style="color:${crushed > BODY_LIMITS.skinCrushed ? '#ff5050' : '#fff'}">${crushed}</span> triangles (limit ${BODY_LIMITS.skinCrushed}; counted when a drag ends)</div>` +
      `<table style="border-collapse:collapse;margin-top:8px;width:100%"><thead><tr style="text-align:left;color:#aab"><th>joint</th><th style="text-align:right">N·m</th><th style="text-align:right">of strength</th><th style="text-align:right">from ease</th><th>stress</th></tr></thead><tbody>${lines}</tbody></table>` +
      '<div style="color:#aab;margin-top:8px">Hover a row for the angles. From ease: 0% where a person keeps that joint without thinking, 100% at the end of its range. Stress is the larger of the two shares.</div>';
  };
  /** The dots and spots go where the bones are now. */
  const SPOT_BONE = (name: string) => {
    const side = name.startsWith('left') ? 'Left' : name.startsWith('right') ? 'Right' : '';
    const part = name.replace(/^(left|right) /, '');
    return side + ({ neck: 'Neck', back: 'Spine', shoulder: 'Arm', elbow: 'ForeArm', wrist: 'Hand', hip: 'UpLeg', knee: 'Leg', ankle: 'Foot' }[part] ?? 'Hips');
  };
  const place = () => {
    for (const [name, spot] of spots) spot.position.copy(rig.at(SPOT_BONE(name)));
    for (const h of handles) h.dot.position.copy(rig.at(h.bone));
  };
  /** Change the pose as far as the rules let it be changed. */
  const move = (change: (p: Pose) => void): Broken[] => {
    const to = clonePose(pose);
    change(to);
    const result = rig.tryMove(pose, to, enforce);
    pose = result.pose;
    reading = result.reading;
    stopped = result.stopped;
    show();
    return stopped;
  };
  /**
   * With a dot pulled to a place, let the parts of the body nobody has placed go where the whole is least stressed:
   * the hips, the lean of the trunk, its turn, the nod of the head. Each is tried a step either way, a few times
   * round, and a change is kept when the cost comes down. The cost is every joint's stress squared, with what is
   * asked for besides: a hand as near where it was pulled as it can come, the centre of mass well inside the feet,
   * the head level. A pose that breaks a rule is never taken.
   */
  const FREE: Array<{ of: string; step: number; get: (p: Pose) => number; set: (p: Pose, v: number) => void }> = [
    { of: 'hips', step: 0.02, get: (p) => p.hips.y, set: (p, v) => (p.hips.y = v) },
    { of: 'hips', step: 0.02, get: (p) => p.hips.z, set: (p, v) => (p.hips.z = v) },
    { of: 'hips', step: 0.02, get: (p) => p.hips.x, set: (p, v) => (p.hips.x = v) },
    { of: 'chest', step: 0.04, get: (p) => p.lean, set: (p, v) => (p.lean = v) },
    { of: 'chest', step: 0.04, get: (p) => p.side, set: (p, v) => (p.side = v) },
    { of: 'chest', step: 0.04, get: (p) => p.twist, set: (p, v) => (p.twist = v) },
    { of: 'back', step: 0.05, get: (p) => p.curl, set: (p, v) => (p.curl = v) },
    { of: 'head', step: 0.04, get: (p) => p.nod, set: (p, v) => (p.nod = v) },
    // Each hand bent at the wrist, two ways: so that fingers can lie along the ground and not go into it.
    ...[0, 1].flatMap((k) =>
      [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)].map((axis) => ({
        of: k ? 'right fingers' : 'left fingers',
        step: 0.15,
        get: () => 0,
        set: (p: Pose, v: number) => void p.palm[k].applyAxisAngle(axis, v).normalize(),
      }))
    ),
    // A hand that holds nothing and is held with the chest (not hanging, not aimed) goes where it is least in the way:
    // left where it was put, it ends inside a thigh as he gets low, and then no move is allowed at all.
    ...[0, 1].flatMap((k) =>
      (['x', 'y', 'z'] as const).map((axis) => ({
        of: k ? 'right free hand' : 'left free hand',
        step: 0.03,
        get: (p: Pose) => p.hand[k][axis],
        set: (p: Pose, v: number) => {
          if (!p.aim[k] && !p.hang[k]) p.hand[k][axis] = v;
        },
      }))
    ),
    // Each heel off the ground (never under it).
    { of: 'left heel', step: 0.1, get: (p) => p.heel[0], set: (p, v) => (p.heel[0] = Math.max(0, v)) },
    { of: 'right heel', step: 0.1, get: (p) => p.heel[1], set: (p, v) => (p.heel[1] = Math.max(0, v)) },
    // Which way each elbow points: swung about the line ahead of the chest, and about the line up it.
    ...[0, 1].flatMap((k) =>
      [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)].map((axis) => ({
        of: k ? 'right elbow' : 'left elbow',
        step: 0.1,
        get: () => 0,
        set: (p: Pose, v: number) => void p.elbow[k].applyAxisAngle(axis, v),
      }))
    ),
  ];
  /** How far down and back the hips go, the lean of the trunk and the lift of the heels, for each way of getting low. */
  const WAYS = [
    { name: 'stand', down: 0, back: 0, lean: 0, heels: 0 },
    { name: 'stoop', down: -0.03, back: -0.12, lean: 1.2, heels: 0 },
    { name: 'half squat', down: -0.2, back: -0.14, lean: 0.6, heels: 0 },
    { name: 'squat', down: -0.33, back: -0.15, lean: 0.85, heels: 0 },
    { name: 'squat on the toes', down: -0.4, back: -0.04, lean: 0.7, heels: 0.5 },
  ];
  let luck = 12345;
  let bold = false;
  const chance = () => (luck = (Math.imul(luck, 1664525) + 1013904223) >>> 0) / 4294967296;
  /** With `both`, the two hands are held at two places at once (and `handle` and `at` are the left one's). */
  const settleRound = (handle: Handle, at: THREE.Vector3, rounds: number, both?: [THREE.Vector3, THREE.Vector3]): boolean => {
    const k = handle.name === 'left hand' ? 0 : handle.name === 'right hand' ? 1 : -1;
    const hold: [THREE.Vector3 | null, THREE.Vector3 | null] = both ?? [k === 0 ? at : null, k === 1 ? at : null];
    const base = enforce ? badness(rig.read(pose)) + 1e-6 : Infinity;
    const weigh = (q: Pose, still = true) => {
      const made = clonePose(q);
      if (k < 0) handle.pull(made, at, rig);
      const r = rig.read(made, hold);
      // What it breaks costs most of all, so that from a pose that breaks a rule (a weight just taken that tips him
      // forward) the body goes where it breaks less; and nothing is taken that breaks more than he does now.
      const bad = enforce ? badness(r) : 0;
      const over = Math.max(0, bad - base);
      // Every joint's stress squared, and the worst of them counted three times: a person spreads the work.
      let cost = r.joints.reduce((sum, j) => sum + j.stress * j.stress, 0) + 2 * Math.max(...r.joints.map((j) => j.stress)) ** 2 + 50 * bad;
      // Past 70% a joint costs steeply more, so that no one joint is run to its end while others have room.
      cost += r.joints.reduce((sum, j) => sum + 40 * Math.max(0, j.stress - 0.7) ** 2, 0);
      for (const n of [0, 1]) if (hold[n] || made.aim[n]) cost += (rig.handShort(n) / 0.03) ** 2;
      cost += Math.max(0, (0.04 - r.margin) / 0.04) ** 2;
      cost += 0.5 * (made.lean + made.curl + made.nod) ** 2;
      // Standing on the toes is for when it is needed.
      cost += 3 * (made.heel[0] ** 2 + made.heel[1] ** 2);
      // Moving at all costs a little: a change that gains next to nothing is not made, so the body does not wander.
      if (still) cost += 0.15 * ((q.hips.distanceTo(pose.hips) / 0.04) ** 2 + ((q.lean - pose.lean) ** 2 + (q.side - pose.side) ** 2 + (q.twist - pose.twist) ** 2 + (q.curl - pose.curl) ** 2 + (q.nod - pose.nod) ** 2) / 0.15 ** 2);
      if (still) cost += 0.15 * (q.palm[0].angleTo(pose.palm[0]) ** 2 + q.palm[1].angleTo(pose.palm[1]) ** 2 + q.elbow[0].angleTo(pose.elbow[0]) ** 2 + q.elbow[1].angleTo(pose.elbow[1]) ** 2 + (q.heel[0] - pose.heel[0]) ** 2 + (q.heel[1] - pose.heel[1]) ** 2) / 0.3 ** 2;
      return { cost, made, fine: over === 0 };
    };
    const free = FREE.filter((f) => f.of !== handle.name && !placed.has(f.of));
    let best = weigh(pose);
    const first = best.cost;
    let base0 = clonePose(pose);
    /**
     * Working out an action (`bold`), a whole other way of standing is not charged for the moving, and is taken
     * only for a gain of a tenth: or he stays squatting with a log at his chest because standing up is a long way.
     * Under a dragged dot it is charged like any move, or the body jumps about.
     */
    const attempt = (change: (q: Pose) => void, way = false) => {
      const q = clonePose(base0);
      change(q);
      const free = way && bold;
      const tried = weigh(q, !free);
      if (tried.cost < (free ? best.cost * 0.9 : best.cost - 2e-3)) {
        best = tried;
        base0 = q;
      }
    };
    // The ways a person gets low or stands back up, each tried part of the way and all the way from where he is:
    // small steps alone get caught (the knees go forward until the ankles stop them, and sitting back is then
    // uphill both ways).
    const loose = (of: string) => of !== handle.name && !placed.has(of);
    for (const way of WAYS) {
      for (const t of [0.3, 0.6, 1]) {
        attempt((q) => {
          if (loose('hips')) q.hips.lerp(new THREE.Vector3(q.hips.x, rig.standing.hips.y + way.down, rig.standing.hips.z + way.back), t);
          if (loose('chest')) q.lean += (way.lean - q.lean) * t;
          q.heel = [q.heel[0] + (way.heels - q.heel[0]) * t, q.heel[1] + (way.heels - q.heel[1]) * t];
        }, true);
      }
    }
    for (let round = 0; round < rounds; round++) {
      // Each part by itself, a step either way.
      for (const f of free) for (const way of [1, -1]) attempt((q) => f.set(q, f.get(q) + way * f.step * (round % 2 ? 0.5 : 1)));
      // And several at once, by chance: sitting back takes the hips going down and back while the trunk leans, and
      // no one of those is better by itself.
      for (let i = 0; i < 24; i++) {
        const size = [0.5, 1, 2.5][Math.floor(chance() * 3)];
        const parts = free.map((f) => (chance() < 0.5 ? (chance() * 2 - 1) * f.step * size : 0));
        attempt((q) => free.forEach((f, n) => parts[n] && f.set(q, f.get(q) + parts[n])));
      }
    }
    if (best.cost >= first - 2e-3) {
      rig.solve(pose);
      return false;
    }
    if (best.fine) {
      reading = rig.adopt(best.made, hold);
      pose = best.made;
      return true;
    }
    // The dot cannot be all the way there yet, but the body has found a way to give: take that much, with the dot
    // where it is, if that by itself breaks nothing. The next pull then goes further.
    if (enforce && badness(rig.read(base0)) > base) {
      rig.solve(pose);
      return false;
    }
    reading = rig.adopt(base0);
    pose = base0;
    return true;
  };
  /** Pull a dot toward a place, as one move of the mouse does. */
  const dragTo = (handle: Handle, at: THREE.Vector3): void => {
    if (/^(hips|chest|head|left elbow|right elbow)$/.test(handle.name)) placed.add(handle.name);
    const first = move((p) => handle.pull(p, at, rig));
    if (follow && settleRound(handle, at, 2)) {
      // The body gave way: what stopped the dot may not stop it now.
      stopped = move((p) => handle.pull(p, at, rig));
      return show();
    }
    if (first.length === 0) return;
    // Stopped on the way: go on along each direction by itself, so that the dot slides along what stopped it.
    for (const axis of ['x', 'y', 'z'] as const) {
      const along = handle.dot.position.clone();
      along[axis] = at[axis];
      move((p) => handle.pull(p, along, rig));
    }
    stopped = first;
    show();
  };
  const countSkin = () => {
    crushed = strain.sample().crushed;
    show();
  };

  // ----- Dragging -----
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane();
  const pointer = new THREE.Vector2();
  let held: Handle | null = null;
  /** The dot the pointer is over, and where the held dot was last pulled to. */
  let lit: Handle | null = null;
  let wanted: THREE.Vector3 | null = null;
  /** The body has settled under the held dot: nothing more is tried until the dot moves again. */
  let resting = false;
  /** The small close view of a hand: of whichever hand is aimed at a grip, of one hand always, or none. */
  let handView: 'auto' | 'left' | 'right' | 'off' = 'auto';
  /** The pose as drawn, which follows the pose he is in. */
  let shown = clonePose(pose);
  const smooth = true;
  const nearest = (e: PointerEvent): Handle | null => {
    const box = renderer.domElement.getBoundingClientRect();
    let best: Handle | null = null;
    let least = 20;
    for (const h of handles) {
      const s = h.dot.position.clone().project(camera);
      const d = Math.hypot(((s.x + 1) / 2) * box.width + box.left - e.clientX, ((1 - s.y) / 2) * box.height + box.top - e.clientY);
      if (d < least) [least, best] = [d, h];
    }
    return best;
  };
  const tint = (h: Handle | null) => {
    lit = h;
    for (const each of handles) (each.dot.material as THREE.MeshBasicMaterial).color.set(each === h ? 0xffd040 : isPlaced(each.name) ? 0x8fd0ff : 0xffffff);
    renderer.domElement.style.cursor = h ? 'grab' : '';
  };
  renderer.domElement.addEventListener(
    'pointerdown',
    (e) => {
      held = nearest(e);
      e.preventDefault();
      if (!held) return;
      controls.enabled = false;
      plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), held.dot.position);
      renderer.domElement.setPointerCapture(e.pointerId);
    },
    true
  );
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!held) return tint(nearest(e));
    const box = renderer.domElement.getBoundingClientRect();
    pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
    ray.setFromCamera(pointer, camera);
    const at = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (!at) return;
    wanted = at;
    resting = false;
    dragTo(held, at);
  });
  const release = () => {
    if (!held) return;
    held = null;
    wanted = null;
    controls.enabled = true;
    countSkin();
  };
  renderer.domElement.addEventListener('pointerup', release);
  renderer.domElement.addEventListener('pointercancel', release);

  // ----- From a script -----
  const api = {
    rig,
    /** The pose now. */
    pose: () => clonePose(pose),
    /** Change the pose: `__POSE__.move((p) => { p.hips.y -= 0.2 })`. Returns the rules that stopped it. */
    move: (change: (p: Pose) => void) => {
      const by = move(change).map((b) => b.text);
      countSkin();
      return by;
    },
    /** Pull a dot to a place, as a drag does: `__POSE__.pull('left hand', 0.2, 1.4, 0.3)`. */
    pull: (name: string, x: number, y: number, z: number) => {
      const handle = handles.find((h) => h.name === name);
      if (!handle) return [`there is no dot called ${name}: ${handles.map((h) => h.name).join(', ')}`];
      const at = new THREE.Vector3(x, y, z);
      // As a drag held there does: pulled again and again until the dot no longer moves.
      luck = 12345;
      for (let i = 0, still = 0; i < 150 && still < 4; i++) {
        const was = JSON.stringify(pose);
        dragTo(handle, at);
        still = was === JSON.stringify(pose) ? still + 1 : 0;
      }
      countSkin();
      return stopped.map((b) => b.text);
    },
    /**
     * A drag played back, to measure how steadily the body follows: the dot is pulled along a straight line from
     * where it is to a place in `steps` moves of the mouse, with `frames` frames after each, and then held still
     * for 60 frames. Returns how far the hips travelled over how far they ended from where they began (1 is a
     * straight, steady move; much more is flicker), the same for the trunk's lean, and how many of the last 60
     * frames still changed the pose.
     */
    replay: (name: string, x: number, y: number, z: number, steps = 30, frames = 2) => {
      const handle = handles.find((h) => h.name === name)!;
      const from = rig.at(handle.bone);
      const to = new THREE.Vector3(x, y, z);
      const start = clonePose(pose);
      let [hipsPath, leanPath, last] = [0, 0, clonePose(pose)];
      const note = () => {
        hipsPath += pose.hips.distanceTo(last.hips);
        leanPath += Math.abs(pose.lean - last.lean) + Math.abs(pose.twist - last.twist) + Math.abs(pose.side - last.side);
        last = clonePose(pose);
      };
      for (let i = 1; i <= steps; i++) {
        const at = from.clone().lerp(to, i / steps);
        resting = false;
        dragTo(handle, at);
        note();
        for (let f = 0; f < frames; f++) {
          settleFrame(handle, at);
          note();
        }
      }
      let moving = 0;
      for (let f = 0; f < 60; f++) {
        const was = JSON.stringify(pose);
        settleFrame(handle, to);
        note();
        if (was !== JSON.stringify(pose)) moving++;
      }
      countSkin();
      const net = pose.hips.distanceTo(start.hips);
      const turn = Math.abs(pose.lean - start.lean) + Math.abs(pose.twist - start.twist) + Math.abs(pose.side - start.side);
      return { hips: Number((hipsPath / Math.max(net, 0.01)).toFixed(1)), trunk: Number((leanPath / Math.max(turn, 0.02)).toFixed(1)), stillMoving: moving, hipsCm: Math.round(net * 100) };
    },
    /** Both hands pulled to two places at once, the body following: as taking a thing in two hands. */
    pullBoth: (left: [number, number, number], right: [number, number, number]) => {
      const both: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(...left), new THREE.Vector3(...right)];
      const [l, r] = [handles.find((h) => h.name === 'left hand')!, handles.find((h) => h.name === 'right hand')!];
      luck = 12345;
      for (let i = 0, still = 0; i < 200 && still < 4; i++) {
        const was = JSON.stringify(pose);
        move((p) => {
          l.pull(p, both[0], rig);
          r.pull(p, both[1], rig);
        });
        settleRound(l, both[0], 2, both);
        still = was === JSON.stringify(pose) ? still + 1 : 0;
      }
      stopped = move((p) => {
        l.pull(p, both[0], rig);
        r.pull(p, both[1], rig);
      });
      countSkin();
      return stopped.map((b) => b.text);
    },
    /**
     * Aim a hand: its palm at a place, the fingers pointing one way and the palm facing another, in the world.
     * `__POSE__.aim('left', [0.2, 1, 0.3], [0, 0, 1], [0, 1, 0])` is a left hand held out palm up.
     */
    aim: (side: 'left' | 'right', at: number[], fingers: number[], facing: number[]) => {
      const k = side === 'left' ? 0 : 1;
      return api.move((p) => {
        p.aim[k] = true;
        p.hang[k] = false;
        p.palmAt[k].fromArray(at);
        p.palmF[k].fromArray(fingers).normalize();
        p.palmN[k].fromArray(facing).normalize();
      });
    },
    /** The rest of the body follows a dragged dot (true) or stays as put. */
    follow: (on: boolean) => {
      follow = on;
      show();
    },
    /** The most stress any joint may be under, 0 to 1; 1 is no cap. */
    cap: (most: number) => {
      rig.cap = most;
      move(() => {});
    },
    /** Do an action in time, on the page: 'pick up the log', 'put the log down', 'pick a mushroom', 'take from the shelf', 'sit down'. */
    play: (name: string) => {
      const keys = keysOf(name);
      said.textContent = `${name}:\n` + keys.slice(1).map((k) => `  ${k.name} (${k.seconds} s): ${k.note}`).join('\n');
      playing = { keys, t: 0, name };
    },
    /**
     * Go through an action frame by frame without drawing it, and say how it went: each key pose as the solver
     * left it; then, over every frame between, how many broke a rule (and the first that did), the most stress and
     * when, and the deepest a limb was in the body's real skin (asked every fourth frame).
     */
    rehearse: (name: string) => {
      const keys = keysOf(name);
      const total = lengthOf(keys);
      const out = { keys: keys.slice(1).map((k) => `${k.name}: ${k.note}`), frames: 0, brokeIn: 0, first: '', mostStress: '', skinCm: 0 };
      const broke = new Map<string, number>();
      let most = 0;
      for (let t = 0, n = 0; t <= total + 1e-6; t += 1 / 30, n++) {
        const at = poseAt(keys, t);
        thingsAt(name, at);
        const r = rig.adopt(at.q);
        out.frames++;
        if (r.broken.length) {
          out.brokeIn++;
          if (!out.first) out.first = `${t.toFixed(2)} s (${at.key}): ${r.broken[0].text}`;
          for (const b of r.broken) broke.set(b.rule, (broke.get(b.rule) ?? 0) + 1);
        }
        const worst = [...r.joints].sort((a, b) => b.stress - a.stress)[0];
        if (worst.stress > most) [most, out.mostStress] = [worst.stress, `${worst.name} ${(worst.stress * 100).toFixed(0)}% at ${t.toFixed(2)} s (${at.key})`];
        if (n % 4 === 0) for (const h of skin.measure()) out.skinCm = Math.max(out.skinCm, Number(h.cm.toFixed(1)));
      }
      const end = poseAt(keys, total);
      pose = end.q;
      reading = rig.adopt(pose);
      holding = end.held;
      heldOffset.copy(end.offset);
      placeThings(end.held, end.offset);
      show();
      // And of the hands, over every key at which they closed on the thing: fingers taking part and not on it,
      // fingertips bent and turned away from it, thumbs not on it, and how deep a finger is in the thing and in what is beside it.
      const g = gripFaults.get(name === 'put the log down' ? 'pick up the log' : name);
      const hands = g ? `not reaching ${g.onAir}, turned away ${g.astray}, thumbs off ${g.thumbOff}, in the thing ${g.inThingCm.toFixed(1)} cm, in what is beside it ${g.inOtherCm.toFixed(1)} cm` : '';
      return { ...out, byRule: Object.fromEntries(broke), hands };
    },
    /** The gaits' numbers, to try others: `__POSE__.gaits.walk.duty = 0.62`. */
    gaits: { walk: WALK, run: RUN },
    /** A move baked into a clip, every frame judged by the rules: `__POSE__.bake('walk')` (see moveBook.ts). */
    bake: (name: string, fps = 30) => bake(name, fps),
    /**
     * Bake a move given as the bones' turns (frames as the bake keeps them: the hips' place, then each named bone's
     * turn), over `duration` seconds, looping unless `loop` is false: the rules judge every frame of it as of any move
     * (a recording from Mixamo: scripts/runs/bake-mixamo.js).
     */
    bakeFrom: (name: string, move: { bones: string[]; frames: number[][]; duration: number; speed: number; cap: number; loop?: boolean; skip?: string[]; rests?: (t: number) => string[][] }, fps = 30) => {
      const looping = move.loop ?? true;
      const posed = (t: number) => {
        const last = move.frames.length - 1;
        const f = looping ? ((((t / move.duration) % 1) + 1) % 1) * move.frames.length : Math.min(1, Math.max(0, t / move.duration)) * last;
        const [a, b] = looping ? [move.frames[Math.floor(f) % move.frames.length], move.frames[(Math.floor(f) + 1) % move.frames.length]] : [move.frames[Math.floor(f)], move.frames[Math.min(last, Math.floor(f) + 1)]];
        const u = f - Math.floor(f);
        rig.putFrame(move.bones, a, b, u);
      };
      posedMoves.set(name, () => ({
        duration: move.duration,
        loop: looping,
        cap: move.cap,
        skip: move.skip ?? ['balance'],
        speed: move.speed,
        // The rules judge the pose the bones are in, read the lab's way (PoseRig.readPose): judged as standing, a
        // recording's raised heel or a foot in the air read as faults (Mixamo's walk, 22 of 31 frames "broken").
        at: (t: number) => {
          posed(t);
          const q = rig.readPose();
          // (What a hand is laid on at this moment, over its own hip and thigh: a written act says so, bones cannot.)
          const on = move.rests?.(t);
          if (on) for (let k = 0; k < 2; k++) if (on[k].length) q.rests![k] = [...q.rests![k]!, ...on[k]];
          return { q, held: null, offset: new THREE.Vector3(), key: name };
        },
        posed,
      }));
      // A recording is judged against what a person can do (PoseRig.ranges).
      const wasRanges = rig.ranges;
      rig.ranges = 'person';
      try {
        return bake(name, fps);
      } finally {
        rig.ranges = wasRanges;
      }
    },
    /**
     * A recording bent onto a thing (docs/mixamo-keys.md, step 3): motion warping. Every frame of `rec` (as
     * bakeFrom takes it) is read as a lab pose. At each of `keys`, the pose at that moment is fitted: the hands
     * named are pulled so that their palms are at the places given, the body following under the rules from the
     * recorded pose (the search charges for every change from where it starts, so it keeps as much of the recording
     * as the body allows). What the fit changed is spread smoothly over the time between keys (none at the start and
     * the end unless a key is there) and added to every frame, so the recording's timing and small motions stay.
     * A hand not named keeps its place on the chest as recorded. A hand sent to another place keeps the wrist it had
     * in the recording (its palm turns as its forearm has turned). Both hands are kept out of the body: every tenth
     * of a second, where the frame has a hand inside him (the recording's arms on his thicker thighs), it is moved
     * out sideways, a centimetre at a time and 8 cm at most, until it is clear, and that is eased between; only at a
     * key that is a contact (not marked `through`) is a hand left where it was sent. A key may have no palms, and one
     * is put at the start and at the end if none is there. Then it is baked like any move: every frame judged.
     * Returns the bake, with `fits` (for each key, how far each palm ended from its place in the fit of the body,
     * and the most stressed joint) and `cleared` (which hands were moved out of him, when and how far).
     */
    warp: (name: string, rec: { bones: string[]; frames: number[][]; duration: number; cap: number }, keys: Array<{ t: number; palms: Array<[number, [number, number, number]]>; hips?: [number, number, number]; through?: boolean; exact?: { lean?: number; curl?: number; nod?: number; palmDown?: boolean } }>, fps = 30, onlyFit = false) => {
      const chest = rig.bone('Spine2');
      /** Which way a forearm lies, elbow to wrist, as the bones are now. */
      const forearm = (k: number) => rig.at(`${k ? 'Right' : 'Left'}Hand`).sub(rig.at(`${k ? 'Right' : 'Left'}ForeArm`)).normalize();
      /**
       * The recording at a time: the pose read, the chest's place and turn in it, and which way each forearm lies
       * once that pose is solved (the solver's own arm, so that a frame nothing was changed in has its hand as read).
       */
      const recorded = (t: number) => {
        const last = rec.frames.length - 1;
        const f = Math.min(1, Math.max(0, t / rec.duration)) * last;
        const [a, b] = [rec.frames[Math.floor(f)], rec.frames[Math.min(last, Math.floor(f) + 1)]];
        const u = f - Math.floor(f);
        // (PoseRig.putFrame puts every bone back first: without it a fit depended on what had been fitted before it.)
        rig.putFrame(rec.bones, a, b, u);
        const q = rig.readPose();
        const chestWas = chest.matrixWorld.clone();
        rig.solve(q);
        return { q, chest: chestWas, fore: [forearm(0), forearm(1)] as [THREE.Vector3, THREE.Vector3] };
      };
      const contact = new Set(keys.flatMap((k) => k.palms.map(([n]) => n)));
      /**
       * The recording at a moment (`rc`, from `recorded`) with a fit's differences `d` added, and each hand moved by
       * `clear`, which is in the chest's frame: what a frame of the warped move is, and what a key's hand is cleared on.
       */
      const bent = (rc: { q: Pose; chest: THREE.Matrix4; fore: [THREE.Vector3, THREE.Vector3] }, d: Pose, clear: [THREE.Vector3, THREE.Vector3]) => {
        const q = clonePose(rc.q);
        q.hips.add(d.hips);
        for (const f of ['lean', 'side', 'twist', 'curl', 'nod', 'tilt', 'turn'] as const) q[f] += d[f];
        q.yaw = (q.yaw ?? 0) + (d.yaw ?? 0);
        q.sideCurl = (q.sideCurl ?? 0) + (d.sideCurl ?? 0);
        for (const k of [0, 1]) {
          q.foot[k].add(d.foot[k]);
          q.knee[k].add(d.knee[k]);
          q.elbow[k].add(d.elbow[k]);
          q.footTurn[k] += d.footTurn[k];
          q.heel[k] = Math.max(0, q.heel[k] + d.heel[k]);
        }
        // The hands that take the thing: their palms moved by the difference; the others carried by the chest.
        rig.solve(q);
        const carry = chest.matrixWorld.clone().multiply(rc.chest.clone().invert());
        const turn = new THREE.Quaternion().setFromRotationMatrix(carry);
        const chestTurn = chest.getWorldQuaternion(new THREE.Quaternion());
        for (const k of [0, 1]) {
          if (contact.has(k)) q.palmAt[k].add(d.palmAt[k]);
          else {
            q.palmAt[k].applyMatrix4(carry);
            q.palmF[k].applyQuaternion(turn);
            q.palmN[k].applyQuaternion(turn);
          }
          q.palmAt[k].add(clear[k].clone().applyQuaternion(chestTurn));
        }
        // A hand sent to another place keeps the wrist it had, not the way it pointed in the world: its palm is
        // turned as its forearm has turned from the recording's (twice: the turn moves the wrist, and so the
        // forearm, a little). Left pointing as recorded, a hand taken from the ground to his chest was bent back
        // on its forearm past the wrist's range (145% at 90 cm, and broken to look at).
        for (let pass = 0; pass < 2; pass++) {
          rig.solve(q);
          for (const k of [0, 1]) {
            if (!contact.has(k)) continue;
            const swing = new THREE.Quaternion().setFromUnitVectors(rc.fore[k], forearm(k));
            q.palmF[k].copy(rc.q.palmF[k]).applyQuaternion(swing);
            q.palmN[k].copy(rc.q.palmN[k]).applyQuaternion(swing);
          }
        }
        return q;
      };
      // The keys, in time. (One with no palms asks nothing of the body, and is left out: as a mark with no
      // differences it would undo the fits either side of it. The hands are cleared on a time line of their own.)
      const timed = keys.filter((k) => k.palms.length || k.hips).sort((x, y) => x.t - y.t);
      // The fits.
      /**
       * Hands kept out of the body on one frame of the move (the recording `rc` with the differences `d`): each of
       * `free` that a rule finds inside him (its wrist, hand, fingers, thumb or forearm) is moved along the line
       * through his shoulders, away from the middle of the thigh it is in, a centimetre at a time and 8 cm at most,
       * until none does, and then a centimetre more. Returns the moves, in the chest's frame, and for each hand how
       * deep it was and how deep it still is, in cm.
       */
      const clearing = (rc: ReturnType<typeof recorded>, d: Pose, free: number[]) => {
        const clear: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];
        const was = [0, 0];
        const still = [0, 0];
        for (const k of free) {
          const side = k ? 'right' : 'left';
          const fault = new RegExp(`^inside: the ${side} (?:wrist|hand|fingers|thumb|forearm) is ([\\d.]+) cm inside the (.+)$`);
          const deepest = () => {
            let found = { cm: 0, into: '' };
            for (const b of rig.read(bent(rc, d, clear)).broken) {
              const m = b.rule === 'inside' ? b.text.match(fault) : null;
              // (A fault printed as 0.0 cm is still a fault to the bake: it is never read as clear.)
              if (m && Math.max(0.05, +m[1]) > found.cm) found = { cm: Math.max(0.05, +m[1]), into: m[2] };
            }
            return found;
          };
          const first = deepest();
          if (!first.cm) continue;
          // Which way is out, along the line through his shoulders: his own side first (a hand in its thigh comes
          // out sideways), the other way if that does not clear it (a hand on the inner side of a shin).
          const chestBack = chest.getWorldQuaternion(new THREE.Quaternion()).invert();
          const across = rig.at('LeftArm').sub(rig.at('RightArm')).normalize().applyQuaternion(chestBack);
          let best = { n: 0, way: 1, cm: first.cm };
          for (const way of [k ? -1 : 1, k ? 1 : -1]) {
            for (let n = 1; n <= 8 && best.cm > 0; n++) {
              clear[k].copy(across).multiplyScalar(way * 0.01 * n);
              const now = deepest();
              if (now.cm < best.cm) best = { n, way, cm: now.cm };
            }
          }
          clear[k].copy(across).multiplyScalar(best.way * 0.01 * Math.min(8, best.cm ? best.n : best.n + 1));
          [was[k], still[k]] = [first.cm, best.cm];
        }
        return { clear, was, still };
      };
      const fits: Array<{ t: number; delta: Pose; palms: Array<[number, THREE.Vector3]>; note: string; score: number }> = [];
      const wasFollow = follow;
      follow = true;
      // A whole other way of standing (up from a crouch) is tried as an action's search tries it: the touch may be at
      // another height than the recording's, and charged as a change from the recorded crouch he stayed down.
      const wasBold = bold;
      bold = true;
      // A recording, and what is bent from it, is fitted and judged against what a person can do (PoseRig.ranges).
      const wasRanges = rig.ranges;
      rig.ranges = 'person';
      for (const key of timed) {
        const r = recorded(key.t).q;
        const start = clonePose(r);
        const named = new Set(key.palms.map(([k]) => k));
        // A hand not named rides on the chest as recorded while the body is fitted.
        for (const k of [0, 1]) if (!named.has(k)) [start.aim[k], start.pinned] = [false, false];
        pose = start;
        reading = rig.adopt(pose);
        // `window.WARP_DEBUG = true` (the run's `&debug`): what the recorded pose breaks, and what standing up would.
        if ((window as unknown as { WARP_DEBUG?: boolean }).WARP_DEBUG) {
          const r0 = rig.read(pose);
          const up = rig.tryMove(pose, (() => { const x = clonePose(pose); x.hips.y += 0.1; x.lean *= 0.5; x.curl *= 0.5; return x; })(), enforce);
          ((window as unknown as { WARP_LOG?: string[] }).WARP_LOG ??= []).push(`WARP ${key.t}: starts broken: ${r0.broken.map((b) => b.text).join(' | ')}; up 10 cm stopped by: ${up.stopped.map((b) => b.text).join(' | ')}; lean ${pose.lean.toFixed(2)} curl ${pose.curl.toFixed(2)} hips ${pose.hips.y.toFixed(2)}`);
        }
        const wrists = key.palms.map(([k, at]) => [k, new THREE.Vector3(...at).add(r.handWorld[k].clone().sub(r.palmAt[k]))] as const);
        if ((window as unknown as { WARP_DEBUG?: boolean }).WARP_DEBUG) {
          const st = clonePose(pose);
          st.hips.copy(rig.standing.hips);
          st.lean = 0;
          st.curl = 0;
          const hold: [THREE.Vector3 | null, THREE.Vector3 | null] = [null, null];
          for (const [k, w] of wrists) hold[k] = w;
          const rs = rig.read(st, hold);
          ((window as unknown as { WARP_LOG?: string[] }).WARP_LOG ??= []).push(`stand with the hand held: broken ${rs.broken.map((b) => b.text).join(' | ')}; short ${wrists.map(([k]) => (rig.handShort(k) * 100).toFixed(0)).join(',')} cm; hand aim ${pose.aim.join(',')} hang ${pose.hang.join(',')} pinned ${pose.pinned}`);
        }
        let stoppedBy: string[] = [];
        // An exact key: the pose is put, not searched for. The hips and the palms go where they are sent, the back and
        // the head are set as given, and the limbs are solved once, the feet where the recording has them. For a known
        // pose the search cannot reach from the recorded one (kneeling on tucked toes, the rules see no feet under him
        // and refuse every step: seiza, docs/sitting.md). The rules still judge every frame when it is baked.
        if (key.exact) {
          const x = clonePose(pose);
          if (key.hips) x.hips.set(...key.hips);
          for (const f of ['lean', 'curl', 'nod'] as const) if (key.exact[f] !== undefined) x[f] = key.exact[f]!;
          for (const [k, at] of key.palms) {
            x.aim[k] = true;
            x.hang[k] = false;
            x.palmAt[k].set(...at);
            if (key.exact.palmDown) {
              x.palmN[k].set(0, -1, 0);
              x.palmF[k].set(k ? -0.25 : 0.25, -0.2, 1).normalize();
            }
          }
          pose = x;
          reading = rig.adopt(pose);
        } else if (key.hips) {
          stoppedBy = api.pull('hips', ...key.hips);
          placed.delete('hips');
        }
        if (!wrists.length || key.exact) {
          // (A key with no palms: nothing is pulled; only the hands are cleared, below.)
        } else if (wrists.length === 2) {
          const [l, rr] = [wrists.find(([k]) => k === 0)![1], wrists.find(([k]) => k === 1)![1]];
          stoppedBy = api.pullBoth(l.toArray() as [number, number, number], rr.toArray() as [number, number, number]);
        } else stoppedBy = api.pull(wrists[0][0] === 0 ? 'left hand' : 'right hand', ...(wrists[0][1].toArray() as [number, number, number]));
        const fit = clonePose(pose);
        rig.solve(fit);
        const palms: Array<[number, THREE.Vector3]> = key.palms.map(([k, at]) => [k, new THREE.Vector3(...at)]);
        const missed = key.palms.map(([k, at]) => `${k ? 'right' : 'left'} palm ${(rig.palm(k).at.distanceTo(new THREE.Vector3(...at)) * 100).toFixed(1)} cm off`);
        const hipsOff = key.hips ? fit.hips.distanceTo(new THREE.Vector3(...key.hips)) * 100 : 0;
        if (key.hips) missed.push(`hips ${hipsOff.toFixed(1)} cm off`);
        const fitRead = rig.read(fit);
        const worst = [...fitRead.joints].sort((x, y) => y.stress - x.stress)[0];
        // How good a fit is, lower better: the palms' miss in cm, the worst stress, and what it breaks.
        const score = Math.max(hipsOff, ...key.palms.map(([k, at]) => rig.palm(k).at.distanceTo(new THREE.Vector3(...at)) * 100)) + 10 * worst.stress + 20 * badness(fitRead);
        // What the fit changed, said as a pose of differences (the hands' palms are given whole, below).
        const d = clonePose(fit);
        d.hips.sub(r.hips);
        for (const f of ['lean', 'side', 'twist', 'curl', 'nod', 'tilt', 'turn'] as const) d[f] = fit[f] - r[f];
        d.yaw = (fit.yaw ?? 0) - (r.yaw ?? 0);
        d.sideCurl = (fit.sideCurl ?? 0) - (r.sideCurl ?? 0);
        for (const k of [0, 1]) {
          d.foot[k].sub(r.foot[k]);
          d.knee[k].sub(r.knee[k]);
          d.elbow[k].sub(r.elbow[k]);
          d.footTurn[k] = fit.footTurn[k] - r.footTurn[k];
          d.heel[k] = fit.heel[k] - r.heel[k];
          d.palmAt[k].set(0, 0, 0);
        }
        for (const [k, at] of palms) d.palmAt[k].copy(at).sub(r.palmAt[k]);
        fits.push({ t: key.t, delta: d, palms, score, note: `${missed.length ? missed.join(', ') : 'no palm sent'}; ${worst.name} ${(worst.stress * 100).toFixed(0)}%${stoppedBy.length ? `; stopped by ${[...new Set(stoppedBy)].slice(0, 3).join('; ')}` : ''}; hips ${(fit.hips.y * 100).toFixed(0)} cm (recorded ${(r.hips.y * 100).toFixed(0)})` });
      }
      follow = wasFollow;
      bold = wasBold;
      // (Only the fits: for choosing where the thing is before the whole move is made. Each fit's palm miss in cm, and
      // the most stress and the rules it breaks.)
      if (onlyFit) {
        rig.ranges = wasRanges;
        return { fits: fits.map((f) => `${f.t.toFixed(2)} s: ${f.note}`), score: fits.map((f) => f.score) };
      }
      // The differences over time: none before the first key and after the last, unless a key is there; from one key
      // to the next, eased in and out.
      const zero = (() => {
        const z = clonePose(rig.standing);
        z.hips.set(0, 0, 0);
        for (const f of ['lean', 'side', 'twist', 'curl', 'nod', 'tilt', 'turn'] as const) z[f] = 0;
        z.yaw = 0;
        z.sideCurl = 0;
        for (const k of [0, 1]) {
          for (const v of [z.foot[k], z.knee[k], z.elbow[k], z.palmAt[k]]) v.set(0, 0, 0);
          z.footTurn[k] = 0;
          z.heel[k] = 0;
        }
        return z;
      })();
      const marks = [...(!fits.length || fits[0].t > 0 ? [{ t: 0, delta: zero }] : []), ...fits, ...(!fits.length || fits[fits.length - 1].t < rec.duration ? [{ t: rec.duration, delta: zero }] : [])];
      const deltaAt = (t: number): Pose => {
        let i = 0;
        while (i < marks.length - 2 && t > marks[i + 1].t) i++;
        const [a, b] = [marks[i], marks[Math.min(i + 1, marks.length - 1)]];
        const u = b.t > a.t ? THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1) : 1;
        return lerpPose(a.delta, b.delta, u * u * (3 - 2 * u));
      };
      // The hands kept out of the body, on a time line of their own: every tenth of a second, on the frame as it
      // is eased there, and eased between. A hand is left where it was sent only at a key that is a contact (one
      // not marked `through`): on its way to the thing and back, the place it was sent gives way to his own body.
      // (Cleared only at the keys, 0.3 s apart, a thumb was back in the thigh between them; and the working hand,
      // named at every key, went through the thigh on its way down.)
      const EVERY = 0.1;
      const firm = timed.filter((k) => !k.through);
      const clears: Array<{ t: number; clear: [THREE.Vector3, THREE.Vector3] }> = [];
      const moved = [{ from: -1, to: -1, cm: 0, was: 0, still: 0 }, { from: -1, to: -1, cm: 0, was: 0, still: 0 }];
      for (let n = 0; ; n++) {
        const t = Math.min(rec.duration, n * EVERY);
        const sent = new Set(firm.filter((k) => Math.abs(k.t - t) < EVERY / 2).flatMap((k) => k.palms.map(([h]) => h)));
        const c = clearing(recorded(t), deltaAt(t), [0, 1].filter((k) => !sent.has(k)));
        clears.push({ t, clear: c.clear });
        for (const k of [0, 1]) {
          if (!c.was[k]) continue;
          const m = moved[k];
          if (m.from < 0) m.from = t;
          [m.to, m.cm, m.was, m.still] = [t, Math.max(m.cm, c.clear[k].length() * 100), Math.max(m.was, c.was[k]), Math.max(m.still, c.still[k])];
        }
        if (t >= rec.duration) break;
      }
      const cleared = moved.map((m, k) => (m.from < 0 ? '' : `${k ? 'right' : 'left'} hand up to ${m.was.toFixed(1)} cm in him between ${m.from.toFixed(1)} and ${m.to.toFixed(1)} s, moved out ${m.cm.toFixed(0)} cm at most${m.still ? ` (still ${m.still.toFixed(1)} cm in at worst)` : ''}`)).filter(Boolean).join('; ') || 'both hands clear as recorded';
      const at = (t: number) => {
        const i = Math.min(clears.length - 2, Math.max(0, Math.floor(t / EVERY)));
        const [a, b] = [clears[i], clears[i + 1]];
        const u = b.t > a.t ? THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1) : 1;
        const w = u * u * (3 - 2 * u);
        return bent(recorded(t), deltaAt(t), [a.clear[0].clone().lerp(b.clear[0], w), a.clear[1].clone().lerp(b.clear[1], w)]);
      };
      // (A recording has no things of its own, as a loop has none: the lab's log and shelf are put away for it.)
      posedMoves.set(name, () => ({ duration: rec.duration, loop: false, cap: rec.cap, skip: [], speed: 0, at: (t: number) => ((propsNow = {}), { q: at(t), held: null, offset: new THREE.Vector3(), key: name }) }));
      const baked = bake(name, fps);
      rig.ranges = wasRanges;
      return { ...baked, fits: fits.map((f) => `${f.t.toFixed(2)} s: ${f.note}`), score: fits.map((f) => f.score), cleared };
    },
    /** Show a move at a time through it, loops included: `__POSE__.show('walk', 0.3)`. */
    showAt: (name: string, t: number) => {
      const at = motionOf(name).at(t);
      pose = at.q;
      reading = rig.adopt(pose);
      shown = clonePose(pose);
      holding = at.held;
      heldOffset.copy(at.offset);
      placeThings(at.held, at.offset);
      show();
      draw();
      return reading.broken.map((b) => b.text);
    },
    /** Stand him at a time through an action, to look at it: `__POSE__.seek('pick up the log', 1.2)`. */
    seek: (name: string, t: number) => {
      const keys = acts.get(name) ?? keysOf(name);
      const at = poseAt(keys, t);
      pose = at.q;
      reading = rig.adopt(pose);
      shown = clonePose(pose);
      holding = at.held;
      heldOffset.copy(at.offset);
      placeThings(at.held, at.offset);
      show();
      draw();
      return at.key;
    },
    /** A seat behind him, its top this many metres up; null takes it away. */
    seat: (height: number | null) => {
      rig.seat = height;
      move(() => {});
    },
    /** Let go of what was placed by hand (hips, chest, head), so that it follows again. */
    letGo: () => {
      placed.clear();
      move((p) => (p.hang = [true, true]));
    },
    preset: (name: string): string[] => {
      placed.clear();
      if (name === 'sit') {
        // On the seat: the hips go back and down onto it, and the body follows.
        if (rig.seat === null) api.seat(0.28);
        api.preset('stand');
        return api.pull('hips', 0, (rig.seat ?? 0.28) + 0.095, SEAT_FRONT - 0.2);
      }
      if (name === 'sit on the floor') {
        // Put there and not led there: between standing and sitting on the ground there is no pose that balances
        // without the hands, which is how a person gets down. Then the body settles under the hips.
        api.seat(null);
        api.preset('stand');
        const down = clonePose(rig.standing);
        down.hips.set(0, 0.097, -0.2);
        down.lean = -0.2;
        for (const k of [0, 1]) down.foot[k].z = down.hips.z + 0.52;
        api.put(down);
        placed.add('hips');
        const hips = handles.find((h) => h.name === 'hips')!;
        luck = 12345;
        for (let i = 0; follow && i < 80 && settleRound(hips, down.hips, 2); i++);
        show();
        countSkin();
        return reading.broken.map((b) => b.text);
      }
      if (name === 'take from the floor') {
        // Both hands to a thing on the ground ahead of his feet: one, which then stays there, and the other.
        api.preset('stand');
        return api.pullBoth([0.14, 0.14, 0.3], [-0.14, 0.14, 0.3]);
      }
      const steps = name === 'stand' ? [clonePose(rig.standing)] : rig.preset(name);
      return steps.flatMap((to) => api.move((p) => Object.assign(p, { ...clonePose(to), load: p.load, loadIn: p.loadIn, pinned: p.pinned })));
    },
    enforce: (on: boolean) => {
      enforce = on;
      move(() => {});
    },
    /** What the pose costs, as plain numbers. */
    read: () => ({
      broken: reading.broken.map((b) => b.text),
      stopped: stopped.map((b) => b.text),
      balanceCm: Math.round(reading.margin * 100),
      skinCrushed: crushed,
      joints: Object.fromEntries(reading.joints.map((j) => [j.name, { torque: Math.round(j.torque), effort: Number(j.effort.toFixed(2)), used: Number(j.used.toFixed(2)), stress: Number(j.stress.toFixed(2)), note: j.note }])),
    }),
    view: lookFrom,
    /** The small close view of a hand: 'auto' (whichever is aimed at a grip), 'left', 'right' or 'off'. */
    handView: (which: 'auto' | 'left' | 'right' | 'off') => {
      handView = which;
      handButton.textContent = `hand: ${which}`;
    },
    /** Show or hide the dots and the spots of stress, to see the body and hands bare. */
    marks: (on: boolean) => {
      for (const h of handles) h.dot.visible = on;
      for (const spot of spots.values()) spot.visible = on;
      comDot.visible = drop.visible = on;
    },
    /** Look closely at a hand from the side its palm faces: `__POSE__.lookAtHand('left')`. */
    lookAtHand: (side: 'left' | 'right', far = 0.55) => {
      const palm = rig.palm(side === 'left' ? 0 : 1);
      const from = palm.at.clone().addScaledVector(palm.facing, far * 0.5).addScaledVector(new THREE.Vector3().crossVectors(palm.fingers, palm.facing), far * 0.7).add(new THREE.Vector3(0, far * 0.35, 0));
      lookFrom(from.x, from.y, from.z, palm.at.x, palm.at.y, palm.at.z);
    },
    /** How deep each forearm, hand, shin and foot is inside the rest of the body's real skin, now. */
    skin: () => skin.measure().map((h) => ({ ...h, cm: Number(h.cm.toFixed(1)) })),
    /** Ask the skin the slow way it was asked before 20 December 2026 (every point the whole sum), to compare: poseSkin.ts. */
    skinExact: (on = true) => ((skin.exact = on), { asked: skin.asked, summed: skin.summed, spent: skin.spent, points: rig.mesh.geometry.attributes.position.count }),
    /**
     * The rules tried against the real skin: many pulls of dots chosen by chance (the same chance for the same
     * `seed`) to places in and round the body, with the rules stopping them, and after each the skin asked whether
     * a limb is inside the body. Returns the worst cases over `overCm`, deepest first, each with the pose that made
     * it (`__POSE__.put(found[0].pose)` shows it), and any pull after which a rule was left broken.
     */
    fuzz: (steps = 200, seed = 1, overCm: number = BODY_LIMITS.insideCm) => {
      let state = seed >>> 0 || 1;
      const chance = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
      const was = enforce;
      enforce = true;
      const worst = new Map<string, { cm: number; limb: string; part: string; into: string; dot: string; pose: Pose }>();
      const left: string[] = [];
      move((p) => Object.assign(p, clonePose(rig.standing)));
      for (let i = 0; i < steps; i++) {
        if (i % 30 === 29) move((p) => Object.assign(p, clonePose(rig.standing)));
        const handle = handles[Math.floor(chance() * handles.length)];
        // Half the pulls go at the body itself, the rest anywhere he could reach.
        const at = chance() < 0.5 ? rig.at(['Head', 'Neck', 'Spine2', 'Spine', 'Hips', 'LeftUpLeg', 'RightLeg', 'RightUpLeg', 'LeftLeg', 'LeftForeArm', 'RightForeArm'][Math.floor(chance() * 11)]) : new THREE.Vector3();
        at.add(new THREE.Vector3((chance() - 0.5) * (at.lengthSq() ? 0.2 : 1.4), at.lengthSq() ? (chance() - 0.5) * 0.2 : chance() * 1.9, (chance() - 0.5) * (at.lengthSq() ? 0.2 : 1.3)));
        move((p) => handle.pull(p, at, rig));
        if (reading.broken.length) left.push(`${handle.name}: ${reading.broken[0].text}`);
        for (const hit of skin.measure()) {
          const key = `${hit.limb} in ${hit.into}`;
          if (hit.cm > overCm && hit.cm > (worst.get(key)?.cm ?? 0)) worst.set(key, { ...hit, cm: Number(hit.cm.toFixed(1)), dot: handle.name, pose: clonePose(pose) });
        }
      }
      enforce = was;
      move((p) => Object.assign(p, clonePose(rig.standing)));
      countSkin();
      return { found: [...worst.values()].sort((a, b) => b.cm - a.cm), left };
    },
    /** Take a pose as it is, rules or not: to look at one the random test found. */
    put: (to: Pose) => {
      const was = enforce;
      enforce = false;
      move((p) => Object.assign(p, clonePose(to)));
      enforce = was;
      countSkin();
    },
    /** Where each dot is on the page, in pixels: for a script that drags with the mouse. */
    dots: () => {
      const box = renderer.domElement.getBoundingClientRect();
      camera.updateMatrixWorld();
      return Object.fromEntries(
        handles.map((h) => {
          const s = h.dot.position.clone().project(camera);
          return [h.name, [Math.round(((s.x + 1) / 2) * box.width + box.left), Math.round(((1 - s.y) / 2) * box.height + box.top)]];
        })
      );
    },
  };
  (window as unknown as { __POSE__: typeof api }).__POSE__ = api;


  // ----- Grips -----
  // A thing says where a hand can take it, by its shape; nothing says how the hand is held. A grip is where the
  // palm goes, which way it faces and which way the fingers point. A shape gives many (anywhere round a log, any
  // way round on top of a small thing) and the one taken is the one that costs the arm least.
  interface Grip {
    at: THREE.Vector3;
    fingers: THREE.Vector3;
    facing: THREE.Vector3;
    /** Taken in the fingertips: thumb, index and middle close on it and the other two curl in out of the way. */
    tips?: boolean;
  }
  type Away = (at: THREE.Vector3) => number;
  /** Whatever else is there that a hand may not be in, while an action is worked out: a shelf, the log beside a mushroom. */
  let inTheWay: Away | null = null;
  /** The grips last taken, by hand. */
  let lastTaken: Array<Grip | null> = [null, null];
  /** How far off a thing's surface the middle of the palm sits. */
  const PALM_OFF = 0.012;
  /**
   * Round a cylinder (a log, a handle, a jar): the palm on its side at `along` from its middle and `round` from its
   * top (radians, toward the +z side for an axis along x), the fingers wrapping one way or the other.
   */
  const wrap = (middle: THREE.Vector3, axis: THREE.Vector3, radius: number, along: number, round: number, flip: 1 | -1): Grip => {
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(axis, -axis.y).normalize();
    const side = new THREE.Vector3().crossVectors(axis, up);
    const out = up.multiplyScalar(Math.cos(round)).addScaledVector(side, Math.sin(round));
    return { at: middle.clone().addScaledVector(axis, along).addScaledVector(out, radius + PALM_OFF), facing: out.clone().negate(), fingers: new THREE.Vector3().crossVectors(axis, out).multiplyScalar(flip) };
  };
  /** Round a cylinder whose axis may go any way (a handle hanging down): `round` turns the palm about the axis. */
  const wrapAbout = (middle: THREE.Vector3, axis: THREE.Vector3, radius: number, round: number, flip: 1 | -1): Grip => {
    const a = axis.clone().normalize();
    const start = Math.abs(a.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const out = start.addScaledVector(a, -start.dot(a)).normalize().applyAxisAngle(a, round);
    return { at: middle.clone().addScaledVector(out, radius + PALM_OFF), facing: out.clone().negate(), fingers: new THREE.Vector3().crossVectors(a, out).multiplyScalar(flip) };
  };
  /** On a small round thing (a mushroom, an apple): the palm on it from `from`'s side, the fingers `turn` round. */
  const cup = (middle: THREE.Vector3, radius: number, from: THREE.Vector3, turn: number): Grip => {
    const out = from.clone().normalize();
    const a = Math.abs(out.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const u = a.addScaledVector(out, -a.dot(out)).normalize();
    const v = new THREE.Vector3().crossVectors(out, u);
    return { at: middle.clone().addScaledVector(out, radius + PALM_OFF), facing: out.clone().negate(), fingers: u.multiplyScalar(Math.cos(turn)).addScaledVector(v, Math.sin(turn)) };
  };
  /** A small thing taken in the fingertips: the fingers pointing at it from `from`'s side, the palm facing `turn` round. */
  const pinch = (k: number, middle: THREE.Vector3, radius: number, from: THREE.Vector3, turn: number): Grip => {
    // The thing's near side ends where this hand's thumb and first finger meet when they pinch (measured on the
    // hand): the hand stands off by most of the thing's size, so that the fingertips come down on it and not past it.
    const g = cup(middle, 0, from, turn);
    const [fingers, facing] = [g.facing, g.fingers];
    const meet = rig.pinchIn[k];
    const at = middle.clone().addScaledVector(fingers, -meet.x - radius * 0.8).addScaledVector(facing, -meet.y).addScaledVector(new THREE.Vector3().crossVectors(fingers, facing), -meet.z);
    return { at, fingers, facing, tips: true };
  };
  const setAim = (p: Pose, k: number, g: Grip) => {
    p.aim[k] = true;
    p.hang[k] = false;
    p.palmAt[k].copy(g.at);
    p.palmF[k].copy(g.fingers);
    p.palmN[k].copy(g.facing);
  };
  /** Of the grips a shape offers one hand, the one that costs that arm least in the pose he is in. */
  const choose = (k: number, offered: Grip[]): Grip => {
    const side = k ? 'right' : 'left';
    let [best, least] = [offered[0], Infinity];
    for (const g of offered) {
      const q = clonePose(pose);
      setAim(q, k, g);
      const r = rig.read(q);
      const arm = r.joints.filter((j) => j.name.startsWith(side) && /shoulder|elbow|wrist/.test(j.name));
      // The arm's own stress, how far short the hand falls, and whether the hand ends inside something.
      let cost = arm.reduce((sum, j) => sum + j.stress * j.stress, 0) + (rig.handShort(k) / 0.1) ** 2 + 5 * r.broken.filter((b) => (b.rule === 'inside' || b.rule === 'ground' || b.rule === 'range') && b.text.includes(side)).length;
      // And whether the hand, laid open as it comes, would be in something else that is there.
      if (inTheWay) {
        const s = k ? 'Right' : 'Left';
        const deepest = Math.min(...['Hand', 'HandIndex1', 'HandPinky1', 'HandMiddle3', 'HandIndex3', 'HandPinky3', 'HandThumb3'].map((bone) => inTheWay!(rig.at(s + bone))));
        if (deepest < 0.012) cost += 5 + (0.012 - deepest) * 200;
      }
      if (cost < least) [best, least] = [g, cost];
    }
    rig.solve(pose);
    return best;
  };
  const noDot = { name: 'grip', bone: 'Hips', pull: () => {}, dot: new THREE.Mesh() } as Handle;
  /** Take what each hand is offered (null leaves that hand be), the body following: chosen, followed, and chosen again from where that left him. */
  const takeHold = (offered: [Grip[] | null, Grip[] | null]): Array<Grip | null> => {
    let taken: Array<Grip | null> = [null, null];
    bold = true;
    for (let pass = 0; pass < 2; pass++) {
      taken = offered.map((list, k) => (list ? choose(k, list) : null));
      const aimAll = (p: Pose) => taken.forEach((g, k) => g && setAim(p, k, g));
      luck = 12345;
      for (let i = 0, still = 0; i < 160 && still < 4; i++) {
        const was = JSON.stringify(pose);
        move(aimAll);
        settleRound(noDot, new THREE.Vector3(), 2);
        still = was === JSON.stringify(pose) ? still + 1 : 0;
      }
      stopped = move(aimAll);
    }
    bold = false;
    countSkin();
    lastTaken = taken;
    return taken;
  };
  /** One hand to a thing by way of a place half way there, the hand already turned as it will take it; two keys. */
  const reachTo = (keys: Key[], k: number, offered: Grip[], name: string, seconds: number) => {
    const g = choose(k, offered);
    // Half way there, and half way turned: given the hand's last way of holding at once, the forearm had rolled most of
    // the way by the middle of the reach (the high berry: the wrist at 81% under a 70% cap, 17 December 2026).
    const now = rig.palm(k);
    const half = [{ ...g, at: now.at.clone().lerp(g.at, 0.5), fingers: now.fingers.clone().lerp(g.fingers, 0.5).normalize(), facing: now.facing.clone().lerp(g.facing, 0.5).normalize() }];
    const only = (list: Grip[]): [Grip[] | null, Grip[] | null] => (k ? [null, list] : [list, null]);
    keys.push(keyNow(`toward ${name}`, seconds / 2, null, new THREE.Vector3(), palmShort(takeHold(only(half)))));
    keys.push(keyNow(name, seconds / 2, null, new THREE.Vector3(), palmShort(takeHold(only(offered)))));
  };
  /** A hand holding a small thing brought to a place: palm up, or palm in with the thumb up, whichever is easier. */
  const holdAt = (k: number, at: THREE.Vector3): Grip[] => {
    const side = k ? -1 : 1;
    return [
      { at, fingers: new THREE.Vector3(0, 0, 1), facing: new THREE.Vector3(0, 1, 0) },
      { at, fingers: new THREE.Vector3(0, 0.3, 1).normalize(), facing: new THREE.Vector3(-side, 0.3, 0).normalize() },
      { at, fingers: new THREE.Vector3(-side * 0.4, 0.2, 1).normalize(), facing: new THREE.Vector3(-side * 0.5, 1, 0).normalize() },
    ];
  };
  /** How far a place is from a thing's surface (negative inside it), by the thing's shape. */
  const roundThing = (middle: THREE.Vector3, radius: number) => (at: THREE.Vector3) => at.distanceTo(middle) - radius;
  const cylinder = (middle: THREE.Vector3, axis: THREE.Vector3, radius: number, length: number) => (at: THREE.Vector3) => {
    const from = at.clone().sub(middle);
    const along = from.dot(axis);
    return Math.max(from.addScaledVector(axis, -along).length() - radius, Math.abs(along) - length / 2);
  };
  const boxThing = (middle: THREE.Vector3, half: THREE.Vector3) => (at: THREE.Vector3) => {
    const d = new THREE.Vector3(Math.abs(at.x - middle.x) - half.x, Math.abs(at.y - middle.y) - half.y, Math.abs(at.z - middle.z) - half.z);
    return Math.min(Math.max(d.x, d.y, d.z), 0) + new THREE.Vector3(Math.max(d.x, 0), Math.max(d.y, 0), Math.max(d.z, 0)).length();
  };
  const ground: Away = (at) => at.y;
  /** What the closings of the hands in the action being worked out have come to: the faults a grip can have. */
  const faults = { onAir: 0, astray: 0, thumbOff: 0, inThingCm: 0, inOtherCm: 0 };
  const gripFaults = new Map<string, typeof faults>();
  /** The thing last held and what was beside it: what may be between the hand and the small view of it. */
  let seen: Away | null = null;
  /** Close the aimed hands on a thing, keeping out of the ground and whatever else is in the way; says how it went. */
  const grasp = (away: Away): string => {
    rig.solve(pose);
    const blocked: Away = (at) => Math.min(ground(at), inTheWay ? inTheWay(at) : Infinity);
    seen = (at) => Math.min(away(at), inTheWay ? inTheWay(at) : Infinity);
    const said = [0, 1].filter((k) => pose.aim[k]).map((k) => {
      const got = rig.closeHand(pose, k, away, blocked, lastTaken[k]?.tips === true);
      faults.onAir += got.onAir;
      faults.astray += got.astray;
      faults.thumbOff += got.thumb ? 0 : 1;
      faults.inThingCm = Math.max(faults.inThingCm, got.deepCm);
      faults.inOtherCm = Math.max(faults.inOtherCm, got.inOtherCm);
      return `${k ? 'right' : 'left'} hand ${got.on} fingers on it${got.thumb ? ', the thumb across from them' : ', the thumb not on it'}${got.onAir ? `, ${got.onAir} not reaching it` : ''}${got.astray ? `, ${got.astray} FINGERTIPS TURNED AWAY` : ''}${got.deepCm > 0.3 ? `, ${got.deepCm.toFixed(1)} cm into it` : ''}${got.inOtherCm > 0.3 ? `, ${got.inOtherCm.toFixed(1)} cm into what is beside it` : ''}`;
    });
    reading = rig.adopt(pose);
    show();
    return said.join('; ');
  };
  /** How far each palm is from the grip it took, in metres. */
  const palmShort = (taken: Array<Grip | null>) => Math.max(0, ...taken.map((g, k) => (g ? rig.palm(k).at.distanceTo(g.at) : 0)));

  // ----- Things, and what he does with them -----
  // An action is a few key poses, each worked out by the solver from where the thing is (no pose is written down
  // and no clip is played), gone through in time with the ease of a hand's own movement. `rehearse` goes through
  // one frame by frame and says where a rule broke on the way.
  // (8 kg: the owner wants a log one carries easily, 5 to 10 kg, 16 December 2026; it was 17.)
  // (0.66 m by 0.224, as the game's logs are, house.ts and the trial log: made 0.62 here, his hands on its ends were
  // 2 cm inside the game's, 16 December 2026.)
  const LOG = { kg: 8, length: 0.66, across: 0.224, at: new THREE.Vector3(0, 0.112, 0.36) };
  const MUSHROOM = new THREE.Vector3(0.43, 0.05, 0.3);
  const APPLE = new THREE.Vector3(-0.16, 1.47, 0.42);
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.9 });
  const logMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.66, 16), wood);
  logMesh.rotation.z = Math.PI / 2;
  const mushroomMesh = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), new THREE.MeshStandardMaterial({ color: 0xc8503c, roughness: 0.7 }));
  const appleMesh = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), new THREE.MeshStandardMaterial({ color: 0xb8c040, roughness: 0.6 }));
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.2), wood);
  shelf.position.set(APPLE.x, APPLE.y - 0.055, APPLE.z + 0.03);
  for (const m of [logMesh, mushroomMesh, appleMesh, shelf]) {
    m.castShadow = true;
    scene.add(m);
  }
  type Thing = 'log' | 'mushroom' | 'apple' | null;
  interface Key {
    name: string;
    /** How long he takes to come to this pose from the one before. */
    seconds: number;
    pose: Pose;
    /** What is in his hands in this pose, and where the log is. */
    held: Thing;
    offset: THREE.Vector3;
    /** What the solver left: the most stressed joint, rules broken, and how far the hands are from where they were sent. */
    note: string;
    /** Where each of the other things is (moveBook actions): in the world, on a bone, in a palm, or gone. */
    props?: Record<string, Attach>;
    /** The way to this key is a moment of motion (rocking back onto the ground): balance standing still is not asked of it. */
    moving?: boolean;
    /**
     * He goes on through this key without stopping: a place on the way, not a pose he comes to. Between keys he
     * otherwise eases in and out, and a move of many keys stopped at every one (the log lift stopped eight times in
     * four seconds, and read as robotic). Leave it off where a hand comes onto something, and at the end.
     */
    through?: boolean;
    /**
     * He comes to rest at this key even though moves flow (FLOW): where going on through it breaks a rule. A key where
     * something is taken or let go is a stop without being marked.
     */
    stop?: boolean;
  }
  let holding: Thing = null;
  // ----- Other things, and the actions made with them (docs/hero-moves.md) -----
  // A thing is somewhere in the world, on a bone (the axe on his belt), in a palm (taken there by the hand that
  // closed on it, and kept as the hand held it), or gone (eaten).
  type Attach = { to: 'world'; m: THREE.Matrix4 } | { to: 'palm'; k: number; rel: THREE.Matrix4 } | { to: 'bone'; bone: string; rel: THREE.Matrix4 } | { to: 'gone' };
  let propState: Record<string, Attach> = {};
  let propsNow: Record<string, Attach> | undefined;
  let movingNow = false;
  let building = false;
  const palmMatrix = (k: number) => {
    const p = rig.palm(k);
    const f = p.fingers.clone().normalize();
    const n = p.facing.clone().addScaledVector(f, -p.facing.dot(f)).normalize();
    return new THREE.Matrix4().makeBasis(f, n, new THREE.Vector3().crossVectors(f, n)).setPosition(p.at);
  };
  const worldOf = (a: Attach): THREE.Matrix4 | null => {
    if (a.to === 'gone') return null;
    if (a.to === 'world') return a.m.clone();
    if (a.to === 'palm') return palmMatrix(a.k).multiply(a.rel);
    rig.bone(a.bone).updateWorldMatrix(true, false);
    return rig.bone(a.bone).matrixWorld.clone().multiply(a.rel);
  };
  /** Hand a thing to a palm or a bone where it is now, or leave it in the world where it is. */
  const attach = (name: string, to: 'world' | 'gone' | { palm: number } | { bone: string }) => {
    const now = worldOf(propState[name]) ?? new THREE.Matrix4();
    if (to === 'gone') propState[name] = { to: 'gone' };
    else if (to === 'world') propState[name] = { to: 'world', m: now };
    else if ('palm' in to) propState[name] = { to: 'palm', k: to.palm, rel: palmMatrix(to.palm).invert().multiply(now) };
    else {
      rig.bone(to.bone).updateWorldMatrix(true, false);
      propState[name] = { to: 'bone', bone: to.bone, rel: rig.bone(to.bone).matrixWorld.clone().invert().multiply(now) };
    }
  };
  const placed4 = (at: THREE.Vector3, q = new THREE.Quaternion()) => new THREE.Matrix4().compose(at, q, new THREE.Vector3(1, 1, 1));
  const extras: Record<string, THREE.Object3D> = {};
  const addExtra = (name: string, object: THREE.Object3D) => {
    object.matrixAutoUpdate = false;
    object.visible = false;
    object.traverse((o) => (o.castShadow = true));
    scene.add(object);
    extras[name] = object;
  };
  addExtra('berry', new THREE.Mesh(new THREE.SphereGeometry(BERRY, 12, 8), new THREE.MeshStandardMaterial({ color: 0xe0283c, roughness: 0.35 })));
  addExtra('bush', new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: 0x3f6b35, roughness: 0.9, flatShading: true })));
  addExtra('axe', PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')!.build!());
  addExtra('slime', new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: 0x3fa9f8, roughness: 0.2, transparent: true, opacity: 0.85 })));
  addExtra('rabbit', new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshStandardMaterial({ color: 0xc9b9a0, roughness: 0.9 })));
  /** The young slime: half the size of the one in the woods (0.33 m across, 0.23 m tall) and light enough to carry. */
  const SLIME = { across: 0.33, tall: 0.23, kg: 5 };
  const RABBIT = { length: 0.3, tall: 0.2 };
  const placeProps = (props: Record<string, Attach> | undefined) => {
    for (const m of [logMesh, mushroomMesh, appleMesh, shelf]) m.visible = !props;
    for (const [name, object] of Object.entries(extras)) {
      const a = props?.[name];
      const m = a ? worldOf(a) : null;
      object.visible = m !== null;
      if (!m) continue;
      if (name === 'slime') m.multiply(new THREE.Matrix4().makeScale(SLIME.across / 2, SLIME.tall / 2, SLIME.across / 2));
      if (name === 'rabbit') m.multiply(new THREE.Matrix4().makeScale(RABBIT.tall / 2, RABBIT.tall / 2, RABBIT.length / 2));
      object.matrix.copy(m);
      object.matrixWorldNeedsUpdate = true;
    }
  };
  /** The middle of his mouth, on the skin, in the head's own frame: found on the mesh, as the front of the lips under the nose. */
  let mouthLocal: THREE.Vector3 | null = null;
  const mouth = (): THREE.Vector3 => {
    if (!mouthLocal) {
      const was = clonePose(pose);
      rig.solve(rig.standing);
      const mesh = rig.mesh;
      const pos = mesh.geometry.attributes.position;
      const si = mesh.geometry.attributes.skinIndex;
      const sw = mesh.geometry.attributes.skinWeight;
      const head = mesh.skeleton.bones.findIndex((b) => /Head$/.test(b.name));
      const face: THREE.Vector3[] = [];
      for (let i = 0; i < pos.count; i++) {
        let [best, most] = [0, -1];
        for (let c = 0; c < 4; c++) if (sw.getComponent(i, c) > most) [most, best] = [sw.getComponent(i, c), si.getComponent(i, c)];
        if (best !== head) continue;
        const v = new THREE.Vector3().fromBufferAttribute(pos, i);
        mesh.applyBoneTransform(i, v);
        face.push(v.applyMatrix4(mesh.matrixWorld));
      }
      // Down the middle of the face, the front of it at each centimetre of height. From the chin up: the lips are
      // the front-most between 4 and 10 cm above it. (The front-most point of the head is not the nose but the
      // fringe of his hair, 25.8 cm out at 1.51 m, against the nose's 20.8 at 1.40: taken for the nose, it put the
      // mouth at his eyes.)
      const middle = face.filter((v) => Math.abs(v.x) < 0.012);
      const chin = middle.filter((v) => v.z > 0.12).reduce((a, b) => (b.y < a.y ? b : a));
      const lips = middle.filter((v) => v.y > chin.y + 0.04 && v.y < chin.y + 0.1).reduce((a, b) => (b.z > a.z ? b : a));
      mouthLocal = rig.bone('Head').worldToLocal(lips.clone());
      rig.solve(was);
    }
    return rig.bone('Head').localToWorld(mouthLocal.clone());
  };
  const debugSit = () => (window as unknown as { DEBUG_SIT?: boolean }).DEBUG_SIT === true;
  const MORE = ['eat a low berry', 'eat a berry', 'eat a high berry', 'draw the axe', 'sit on the floor', 'pick up the slime', 'feed the rabbit', 'stretch', 'look at his hand'];
  const BACKWARD: Record<string, string> = { 'put the axe back': 'draw the axe', 'stand up from the floor': 'sit on the floor', 'put the slime down': 'pick up the slime' };
  /** A hand's grip moved with a thing it holds, the thing going from `was` to `now` (world matrices). */
  const carriedGrip = (k: number, was: THREE.Matrix4, now: THREE.Matrix4): Grip => {
    const m = now.clone().multiply(was.clone().invert()).multiply(palmMatrix(k));
    const at = new THREE.Vector3().setFromMatrixPosition(m);
    const f = new THREE.Vector3().setFromMatrixColumn(m, 0).normalize();
    const n = new THREE.Vector3().setFromMatrixColumn(m, 1).normalize();
    return { at, fingers: f, facing: n };
  };
  /** A free hand laid on the top of its knee, wherever the knee now is: on the skin of the thigh just above the knee. */
  const onKnee = (k: number): Grip[] => onThighOf(k, 0.88);
  /** A hand round the front of its own shin, `along` of the way down from the knee, the fingers toward the middle. */
  const onShin = (k: number, along: number): Grip[] => {
    const s = k ? 'Right' : 'Left';
    const shin = rig.at(`${s}Foot`).sub(rig.at(`${s}Leg`)).normalize();
    const forward = V(0, 0, 1).addScaledVector(shin, -shin.z).normalize();
    const at = rig.onSurface(`${s}Leg`, along, forward).addScaledVector(forward, PALM_OFF + 0.004);
    const inward = V(k ? 1 : -1, 0, 0);
    return [0, 0.4, -0.4].map((turn) => ({ at, facing: forward.clone().negate(), fingers: inward.clone().applyAxisAngle(forward, turn).addScaledVector(forward, -inward.dot(forward)).normalize() }));
  };
  /** A hand on the top of its own thigh, `along` of the way from hip to knee, on the thigh's skin as the rig has it. */
  const onThighOf = (k: number, along: number): Grip[] => {
    const s = k ? 'Right' : 'Left';
    const thigh = rig.at(`${s}Leg`).sub(rig.at(`${s}UpLeg`)).normalize();
    const side = new THREE.Vector3().crossVectors(thigh, V(1, 0, 0)).normalize();
    const up = side.y < 0 ? side.negate() : side;
    const at = rig.onSurface(`${s}UpLeg`, along, up).addScaledVector(up, PALM_OFF + 0.004);
    return [0, 0.4, -0.4].map((turn) => ({ at, facing: up.clone().negate(), fingers: thigh.clone().applyAxisAngle(up, turn).addScaledVector(up, -thigh.dot(up)).normalize() }));
  };
  /** The right hand to what it is offered, the body following; then the left laid on its knee, where the knee has come to. */
  const withKnee = (offered: Grip[]): Array<Grip | null> => {
    takeHold([pose.aim[0] && lastTaken[0] ? [lastTaken[0]] : null, offered]);
    const right = lastTaken[1]!;
    move((p) => (p.rests = [['LeftUpLeg', 'LeftLeg'], null]));
    return takeHold([onKnee(0), [right]]);
  };
  /** The free left hand held a little forward, going with the chest: hanging, it goes into the thigh as he gets low. */
  const leftForward = () =>
    move((p) => {
      rig.solve(p);
      p.hang[0] = false;
      p.aim[0] = false;
      p.pinned = false;
      // Where it hangs standing, out from the thigh, and a little forward and up: clear of the body.
      p.hand[0].copy(chestBone().worldToLocal(rig.standing.handWorld[0].clone().add(V(0.04, 0.1, 0.14))));
    });
  /** A free left hand on the top of its thigh, toward the knee by `along` (0 at the hip, 1 at the knee). */
  const onThigh = (along: number): Grip[] => onThighOf(0, along);
  /**
   * Down to a place in steps, the right hand going to it and the left sliding down the thigh to the knee: each step
   * the right hand first, the left after it, onto the thigh where it has come to. A key at each step.
   */
  const goDown = (keys: Key[], target: Grip[], keyName: string, seconds: number, steps = 3) => {
    const from = rig.palm(1).at;
    const end = choose(1, target);
    // A hand laid on the body lies flat, the thumb along the fingers: curled, it goes round into the thigh.
    const flatHand = () =>
      move((p) => {
        p.fingers[0] = p.fingers[0].map((x, i) => (i < 3 ? 0.05 : Math.min(x, 0.12)));
        p.thumbRound[0] = 0;
        p.rests = [['LeftUpLeg', 'LeftLeg', 'Hips', 'Spine', 'Spine1'], p.rests?.[1] ?? null];
      });
    if (!pose.aim[0]) {
      flatHand();
      takeHold([onThigh(0.35), pose.aim[1] && lastTaken[1] ? [lastTaken[1]] : null]);
    }
    for (let n = 1; n <= steps; n++) {
      const share = n / steps;
      const toward = n === steps ? target : [{ ...end, at: from.clone().lerp(end.at, share) }];
      takeHold([lastTaken[0] ? [lastTaken[0]] : null, toward]);
      const right = lastTaken[1]!;
      flatHand();
      thighAlong = Math.max(thighAlong, 0.35 + 0.53 * share);
      const short = palmShort(takeHold([onThigh(thighAlong), [right]]));
      keys.push(keyNow(n === steps ? keyName : `toward ${keyName}`, seconds / steps, null, none0, short));
    }
  };
  const none0 = new THREE.Vector3();
  /**
   * Up from a crouch as a person gets up: both hands flat on the thighs, pushing, the hips raised a step at a time
   * and the body solved at each (straight up from the crouch the ankles go past their ease).
   */
  const riseUp = (keys: Key[], seconds: number, steps = 3) => {
    const flat = (k: number) =>
      move((p) => {
        p.fingers[k] = p.fingers[k].map((x, i) => (i < 3 ? 0.05 : Math.min(x, 0.12)));
        p.thumbRound[k] = 0;
      });
    flat(0);
    flat(1);
    move((p) => (p.rests = [['LeftUpLeg', 'LeftLeg', 'Hips', 'Spine', 'Spine1'], ['RightUpLeg', 'RightLeg', 'Hips', 'Spine', 'Spine1']]));
    const from = pose.hips.clone();
    takeHold([onThighOf(0, 0.8), onThighOf(1, 0.8)]);
    keys.push(keyNow('hands on his thighs', seconds / (steps + 1), null, none0));
    for (let n = 1; n <= steps; n++) {
      const to = from.clone().lerp(rig.standing.hips, n / steps);
      api.pull('hips', to.x, to.y, to.z);
      const along = 0.8 - 0.45 * (n / steps);
      keys.push(keyNow('rises', seconds / (steps + 1), null, none0, palmShort(takeHold([onThighOf(0, along), onThighOf(1, along)]))));
    }
    api.letGo();
    move((p) => {
      p.aim = [false, false];
      p.rests = undefined;
    });
    openHand(0);
    openHand(1);
  };
  const none0b = 0;
  /** How far down the thigh the resting hand has slid: it only goes on toward the knee. */
  let thighAlong = 0;
  /** Change what the pose asks, whatever the rules say of it (they judge the pose that comes of it). */
  const put = (change: (p: Pose) => void) => {
    const q = clonePose(pose);
    change(q);
    api.put(q);
  };
  /** The fingers as they hang, open. */
  const openHand = (k: number) => move((p) => (p.fingers[k] = [...rig.standing.fingers[k]]));
  const buildMore = (name: string): Key[] => {
    building = true;
    propState = {};
    thighAlong = 0;
    const none = V(0, 0, 0);
    // Lifting from the ground is held to the log's cap (docs/pose-lab.md, eighth round); the rest to 70%.
    api.cap(name === 'pick up the slime' || name === 'sit on the floor' ? 0.8 : 0.7);
    api.preset('stand');
    move((p) => (p.load = 0));
    const keys: Key[] = [];
    const stand = () => {
      const q = clonePose(rig.standing);
      q.fingers = [[...pose.fingers[0]], [...pose.fingers[1]]];
      q.load = pose.load;
      q.rests = undefined;
      move((p) => Object.assign(p, q));
    };
    if (name === 'eat a low berry' || name === 'eat a berry' || name === 'eat a high berry') {
      // A berry on a bush ahead of him and to his right, low, at his waist, or up over his head; the right hand takes it
      // in the fingertips and brings it to his mouth.
      const height = { 'eat a low berry': 0.24, 'eat a berry': 0.82, 'eat a high berry': 1.5 }[name];
      // From low, once the berry is up before his chest it is the berry at his waist from there on: its keys are
      // taken as they were solved (worked out again from where the low one leaves him, the search finds a worse way).
      let fromWaist: Key[] | null = null;
      if (height < 0.5) {
        fromWaist = buildMore('eat a berry');
        building = true;
        propState = {};
        thighAlong = 0;
        api.cap(0.7);
        api.preset('stand');
        move((p) => (p.load = 0));
      }
      // (At his waist it hangs a little further out: nearer, the forearm brushes his belly on the way.)
      const berry = height < 1.2 ? V(-0.22, height, 0.42) : V(-0.13, height, 0.36);
      // The game's own bush, with the fruit on its side toward him (food.ts bushFor); its lobes are what the hand keeps
      // out of. (It was a ball of 19 cm drawn on the stage as green spheres: 18 December 2026.)
      const real = bushFor(berry);
      propState.bush = { to: 'world', m: placed4(real.at).multiply(new THREE.Matrix4().makeScale(real.scale, real.scale, real.scale)) };
      propState.berry = { to: 'world', m: placed4(berry) };
      inTheWay = real.shape;
      keys.push(keyNow('stands', 0, null, none));
      const from = [V(0, 0, -1), V(0, 0.5, -1), V(0, -0.6, -1), V(0.5, 0.2, -1), V(0, 1, -0.4), V(-0.5, 0, -1), V(-0.4, -0.5, -1), V(0.3, -0.4, -1)];
      // (One of the fruit's berries, the game's size: 2.6 cm across the radius, where it was 1.3.)
      const offered = [0, 1.57, 3.14, -1.57].flatMap((turn) => from.map((f) => pinch(1, berry, BERRY, f, turn)));
      // Low, the left hand slides down its thigh as he goes down (hanging, it goes into the thigh).
      if (height < 0.5) goDown(keys, offered, 'reaches it', 1.1, 3);
      else reachTo(keys, 1, offered, 'reaches it', height > 1.2 ? 0.9 : 0.75);
      fingersSaid = grasp(roundThing(berry, BERRY));
      keys.push(keyNow('closes on it', 0.18, null, none));
      attach('berry', { palm: 1 });
      fingersSaid = '';
      // Picked: the hand comes back a little, and the berry leaves the bush.
      const g = lastTaken[1]!;
      // (Out and up a little, away from the bush: straight back toward him the forearm meets his thigh when low.)
      const back = { ...g, at: g.at.clone().add(V(-0.03, 0.03, -0.035)) };
      keys.push(keyNow('picks it', 0.22, null, none, palmShort(takeHold([null, [back]]))));
      inTheWay = null;
      // The hand comes away from the bush and up before his chest by places out in front of him: straight to the
      // mouth from the bush, the forearm goes through the thigh or the chest.
      if (height < 0.5) keys.push(keyNow('comes up with it', 0.55, null, none, palmShort(takeHold([null, holdAt(1, V(-0.2, 0.45, 0.44))]))));
      if (height < 0.5) {
        // Up again, the left hand going from the thigh to where it hangs when he stands, as an aimed hand: let go
        // to hang at once, a hand is blended toward where it was last aimed, and through the waist.
        const was = clonePose(pose);
        rig.solve(rig.standing);
        const hangs = rig.palm(0);
        rig.solve(was);
        move((p) => (p.rests = undefined));
        openHand(0);
        keys.push(keyNow('brings it up', 0.6, null, none, palmShort(takeHold([[{ at: hangs.at, fingers: hangs.fingers, facing: hangs.facing }], holdAt(1, V(-0.18, 0.98, 0.34))]))));
        move((p) => {
          p.aim[0] = false;
          p.hang[0] = true;
        });
        if (fromWaist) {
          const from = fromWaist.findIndex((k) => k.name === 'brings it up');
          for (const k of fromWaist.slice(from + 1)) keys.push({ ...k, props: { ...k.props, bush: propState.bush } });
          fingersSaid = '';
          inTheWay = null;
          building = false;
          gripFaults.set(name, { ...faults });
          acts.set(name, keys);
          return keys;
        }
      } else if (height < 1.2) keys.push(keyNow('brings it up', 0.45, null, none, palmShort(takeHold([null, holdAt(1, V(-0.18, 0.98, 0.34))]))));
      // To the mouth: held in the fingertips, the fingers coming from below and to the side.
      const lips = mouth();
      // Just before his lips, where the fingers can be without going into the rules' shape of his head, which is an
      // oval far rounder than his face; he leans his head in to take it (docs/hero-moves.md, what is left).
      const at = lips.clone().add(V(0, -0.015, 0.06));
      // Every way the fingers can come at it from in front, below or his right side, turned every way: the one that costs the arm least is taken.
      const ways: THREE.Vector3[] = [];
      for (const x of [-1, -0.5, 0, 0.4]) for (const y of [-1, -0.5, 0, 0.5]) for (const z of [0, 0.5, 1]) if (x || y || z) ways.push(V(x, y, z).normalize());
      const toMouth = [0, 0.8, 1.57, 2.4, 3.14, -2.4, -1.57, -0.8].flatMap((turn) => ways.map((f) => pinch(1, at, BERRY, f, turn)));
      // From over his head, down in front of his face first: straight to the mouth the elbow swings out past its range.
      // (Held as it was picked: turned to a new way of holding on the way down, the forearm rolls over past its end.)
      // The fingers come to his lips: the hand rests against his face, as a hand on his knee rests on it.
      move((p) => (p.rests = [p.rests?.[0] ?? null, ['Head', 'Neck']]));
      if (height > 1.2) {
        keys.push(keyNow('brings it down', 0.25, null, none, palmShort(takeHold([null, [{ ...lastTaken[1]!, at: V(-0.19, 1.42, 0.38) }]]))));
        keys.push(keyNow('brings it down', 0.25, null, none, palmShort(takeHold([null, [{ ...lastTaken[1]!, at: V(-0.2, 1.3, 0.36) }]]))));
      }
      // (Short of the mouth by 3 cm to his left, 17 down and 18 out, where it was 5, 12 and 10: from closer the forearm
      // rolled 69 degrees of its 80 on the way there, the wrist at 80% under a 70% cap. Now 50%.)
      keys.push(keyNow('brings it near', 0.35, null, none, palmShort(takeHold([null, toMouth.map((g) => ({ ...g, at: g.at.clone().add(V(-0.03, -0.17, 0.18)) }))]))));
      keys.push(keyNow('to his mouth', height > 1.2 ? 0.75 : 0.6, null, none, palmShort(takeHold([null, toMouth]))));
      move((p) => {
        p.nod += 0.16;
        p.lean += 0.03;
      });
      keys.push(keyNow('leans in to it', 0.25, null, none));
      attach('berry', 'gone');
      keys.push(keyNow('eats it', 0.15, null, none));
      // The hand goes away from the face and down in front of him, and then hangs, as he chews: the head nods a little, twice.
      // Away from his face and down, held as it was (turned to another hold on the way, the forearm rolls over).
      keys.push(keyNow('lowers his hand', 0.4, null, none, palmShort(takeHold([null, [{ ...lastTaken[1]!, at: V(-0.27, 0.95, 0.32) }, ...holdAt(1, V(-0.27, 0.95, 0.32))]]))));
      move((p) => (p.rests = undefined));
      move((p) => {
        p.aim[1] = false;
        p.hang[1] = true;
      });
      openHand(1);
      stand();
      move((p) => (p.nod += 0.07));
      keys.push(keyNow('chews', 0.55, null, none));
      move((p) => (p.nod -= 0.09));
      keys.push(keyNow('chews', 0.3, null, none));
      move((p) => (p.nod += 0.06));
      keys.push(keyNow('chews', 0.3, null, none));
      stand();
      keys.push(keyNow('swallows', 0.4, null, none));
    } else if (name === 'draw the axe') {
      // The hand axe hangs head down from his belt at the right hip, as the game carries it (equipment.ts, hip_right):
      // the hand closes on the top of the handle, lifts it out of the loop along its own line, and turns it up before him.
      // (2 cm further out than the game's loop, clear of the thigh as it comes forward under it.)
      const grip = V(-0.225, 0.74, -0.06);
      const down = V(0.04, -1, -0.12).normalize();
      const edge = V(-0.8, 0, -0.6);
      edge.addScaledVector(down, -edge.dot(down)).normalize();
      const hung = new THREE.Matrix4().makeBasis(edge, down, new THREE.Vector3().crossVectors(edge, down)).setPosition(grip);
      propState.axe = { to: 'world', m: hung };
      attach('axe', { bone: 'Hips' });
      // The left hand held with the chest where it hangs, from the start, so that the search may move it as the trunk
      // turns (hanging, it brushes the pelvis); and so that putting the axe back, the same keys the other way, ends
      // with it held where it hangs and not switched to hanging on the last frame.
      put((p) => {
        rig.solve(p);
        p.hang[0] = false;
        p.hand[0].copy(chestBone().worldToLocal(rig.at('LeftHand')));
      });
      keys.push(keyNow('stands', 0, null, none));
      const handle = grip.clone().addScaledVector(down, 0.055);
      const offered = [0, 0.8, 1.57, 2.4, 3.14, -2.4, -1.57, -0.8].flatMap((round) => ([1, -1] as const).map((flip) => wrapAbout(handle, down, 0.021, round, flip)));
      inTheWay = cylinder(handle.clone().addScaledVector(down, 0.17), down, 0.02, 0.4);
      // The hips stay as they stand while the arm goes to it (the trunk may lean over it): the axe hangs from his own
      // hips, so getting low to reach it takes it down with him.
      placed.add('hips');
      reachTo(keys, 1, offered, 'hand on the handle', 0.7);
      fingersSaid = grasp(cylinder(handle, down, 0.021, 0.12));
      keys.push(keyNow('closes on it', 0.2, null, none));
      inTheWay = null;
      fingersSaid = '';
      attach('axe', { palm: 1 });
      const held = worldOf(propState.axe)!;
      // Out of the loop: up along the handle's own line, until the head is clear of the belt.
      const out = held.clone().premultiply(new THREE.Matrix4().makeTranslation(...down.clone().multiplyScalar(-0.34).add(V(-0.08, 0, 0.06)).toArray()));
      keys.push(keyNow('lifts it out', 0.4, null, none, palmShort(takeHold([null, [carriedGrip(1, held, out)]]))));
      // Before him, the head up and a little forward, the edge ahead: the grip at his right hip's height.
      const ready: Grip[] = [];
      // Head up, forward, or still down and ahead of him, whichever the hand that took it can most easily hold.
      for (const tilt of [0.15, 0.35, 0.55, 0.8, 1.1, 1.4, 2.2, 2.6]) for (const yaw of [-0.8, -0.5, -0.2, 0.1]) {
        const upWay = V(Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), Math.cos(yaw) * Math.sin(tilt));
        const edgeWay = V(Math.sin(yaw), 0, Math.cos(yaw)).addScaledVector(upWay, -Math.cos(yaw) * Math.sin(tilt)).normalize();
        for (const at of [V(-0.27, 0.7, 0.18), V(-0.25, 0.76, 0.22), V(-0.24, 0.66, 0.24)]) {
          const m = new THREE.Matrix4().makeBasis(edgeWay, upWay, new THREE.Vector3().crossVectors(edgeWay, upWay)).setPosition(at);
          ready.push(carriedGrip(1, held, m));
        }
      }
      // Round by a place out at his side and forward, the head turning up: straight from where it came out of the
      // loop, the forearm goes across his waist.
      const side = ready.map((g) => ({ ...g, at: rig.palm(1).at.lerp(g.at, 0.5).add(V(-0.13, 0.04, 0.05)) }));
      placed.clear();
      const mid = takeHold([null, side]);
      keys.push(keyNow('brings it round', 0.35, null, none, palmShort(mid)));
      keys.push(keyNow('holds it ready', 0.4, null, none, palmShort(takeHold([null, ready]))));
      keys.push(keyNow('holds it ready', 0.6, null, none));
    } else if (name === 'sit on the floor') {
      // Down into a squat, the right hand going toward the ground ahead and the left held with the chest; the hands
      // to the knees; then he rocks back onto his seat, the feet staying where they are, and sits with his knees up
      // and his hands on them. (A hand flat on the ground behind him to lower himself is a wrist bent past its end
      // with the forearm upright, and an arm in the lab takes no weight: docs/posing-without-clips.md.)
      keys.push(keyNow('stands', 0, null, none));
      const low = [0, 0.6, -0.6].map((turn) => ({ at: V(-0.26, 0.24, 0.36), fingers: V(Math.sin(turn) * -0.4, -0.6, 1).normalize(), facing: V(0.3, -1, 0).normalize() }));
      goDown(keys, low, 'squats', 1.1);
      move((p) => (p.rests = [['LeftUpLeg', 'LeftLeg', 'Hips', 'Spine', 'Spine1'], ['RightUpLeg', 'RightLeg', 'Hips', 'Spine', 'Spine1']]));
      // The right hand up off the ground and out over its knee first: straight there, it goes through the thigh.
      const over = onKnee(1).map((g) => ({ ...g, at: g.at.clone().add(V(-0.06, 0.12, 0.06)) }));
      takeHold([[lastTaken[0]!], over]);
      keys.push(keyNow('a hand up off the ground', 0.35, null, none));
      keys.push(keyNow('hands to his knees', 0.4, null, none, palmShort(takeHold([onKnee(0), onKnee(1)]))));
      const squat = clonePose(pose);
      const knees = clonePose(squat);
      knees.hips.set(0, 0.097, (squat.foot[0].z + squat.foot[1].z) / 2 - 0.4);
      knees.lean = 0.05;
      knees.heel = [0, 0];
      // Back in steps, solved, the arms reaching forward with the chest to balance as he goes (holding the knees,
      // the hands go round on the knees' arc and into the thighs on the way); then round the front of his shins.
      // (Put, not moved: a change of what the hands are asked to do is not a move the rules may stop half way, and a
      // half-way change leaves the hands still aimed at the knees.)
      const reach = () =>
        api.put(clonePose(pose)) ??
        put((p) => {
          rig.solve(p);
          for (const k of [0, 1]) {
            p.aim[k] = false;
            p.hang[k] = false;
            p.hand[k].copy(chestBone().worldToLocal(rig.at(k ? 'RightArm' : 'LeftArm').add(V(k ? 0.05 : -0.05, -0.2, 0.3))));
            // The hands in line with the forearms, the fingers easy: not bent at the wrist as they were on the knees.
            p.palm[k].copy(rig.standing.palm[k]);
            // Arms held forward have their elbows down and a little out, not back as hanging arms have.
            p.elbow[k].set(k ? -0.4 : 0.4, -1, 0).normalize();
            p.fingers[k] = [...rig.standing.fingers[k]];
            p.thumbRound[k] = rig.standing.thumbRound[k];
          }
          p.pinned = false;
          p.rests = undefined;
        });
      reach();
      keys.push(keyNow('arms forward', 0.3, null, none));
      // At each step the seat is held where it is and the trunk and arms settle where they are least stressed.
      const settleSeat = () => {
        placed.add('hips');
        takeHold([null, null]);
        placed.delete('hips');
      };
      for (const share of [0.25, 0.5, 0.75]) {
        // The seat goes back before it goes down, on an arc, as a person rolls back: straight down first, the hips
        // fold past their end.
        const q = lerpPose(squat, knees, share);
        q.hips.z = squat.hips.z + (knees.hips.z - squat.hips.z) * Math.min(1, share * 1.6);
        q.hips.y = squat.hips.y + (knees.hips.y - squat.hips.y) * share * share;
        api.put(q);
        reach();
        if (debugSit()) console.log('after reach', share, JSON.stringify(api.read().joints['left wrist']), JSON.stringify(pose.aim), JSON.stringify(pose.hang));
        settleSeat();
        if (debugSit()) console.log('after settle', share, JSON.stringify(api.read().joints['left wrist']));
        keys.push({ ...keyNow('rocks back', 0.15, null, none), moving: true });
      }
      api.put(knees);
      reach();
      settleSeat();
      keys.push({ ...keyNow('onto the ground', 0.2, null, none), moving: true });
      move((p) => (p.rests = [['LeftUpLeg', 'LeftLeg', 'Hips', 'Spine', 'Spine1'], ['RightUpLeg', 'RightLeg', 'Hips', 'Spine', 'Spine1']]));
      keys.push(keyNow('hands round his shins', 0.5, null, none, palmShort(takeHold([onShin(0, 0.2), onShin(1, 0.2)]))));
      move((p) => (p.nod -= 0.05));
      keys.push(keyNow('sits, knees up', 0.8, null, none));
      move((p) => (p.nod += 0.1));
      keys.push(keyNow('sits, knees up', 1.6, null, none));
    } else if (name === 'pick up the slime') {
      // A young slime before him on the ground: both hands under its sides, the body going down to it, and up to
      // his chest, where he holds it.
      const at = V(0, SLIME.tall / 2, 0.4);
      propState.slime = { to: 'world', m: placed4(at) };
      const shape = (c: THREE.Vector3) => (q: THREE.Vector3) => {
        const d = q.clone().sub(c);
        return Math.hypot(d.x / (SLIME.across / 2), d.y / (SLIME.tall / 2), d.z / (SLIME.across / 2)) * Math.min(SLIME.across, SLIME.tall) / 2 - Math.min(SLIME.across, SLIME.tall) / 2;
      };
      const sides = (c: THREE.Vector3, k: number): Grip[] => {
        const side = k ? -1 : 1;
        return [-0.25, -0.1, 0.1].flatMap((under) =>
          [-0.4, 0, 0.4].map((round) => {
            const out = V(side * Math.cos(round), under, Math.sin(round)).normalize();
            const on = c.clone().add(V(out.x * SLIME.across / 2, out.y * SLIME.tall / 2, out.z * SLIME.across / 2)).addScaledVector(out, PALM_OFF);
            return { at: on, facing: out.clone().negate(), fingers: V(0, -0.2, 1).addScaledVector(out, -V(0, -0.2, 1).dot(out)).normalize() };
          })
        );
      };
      keys.push(keyNow('stands', 0, null, none));
      const first = [0, 1].map((k) => choose(k, sides(at, k)));
      // (Stopped at, not passed through: through it the left wrist went into the thigh on the way, 23 frames broken.)
      keys.push({ ...keyNow('goes down to it', 0.7, null, none, palmShort(takeHold(first.map((g, k) => [{ ...g, at: rig.palm(k).at.lerp(g.at, 0.5) }]) as [Grip[], Grip[]]))) });
      // (Not `through`: a curve through it took his right hip to 81% as his hands came under it, over the cap.)
      keys.push(keyNow('hands under it', 0.6, null, none, palmShort(takeHold([sides(at, 0), sides(at, 1)]))));
      fingersSaid = grasp(shape(at));
      api.enforce(false);
      move((p) => (p.load = SLIME.kg));
      api.enforce(true);
      keys.push(keyNow('takes its weight', 0.35, null, none));
      fingersSaid = '';
      attach('slime', { palm: 0 });
      const held = worldOf(propState.slime)!;
      const grips = [carriedGrip(0, held, held), carriedGrip(1, held, held)];
      const carry = (to: THREE.Vector3, keyName: string, seconds: number, steps: number) => {
        const from = new THREE.Vector3().setFromMatrixPosition(worldOf(propState.slime)!);
        for (let n = 1; n <= steps; n++) {
          const there = placed4(from.clone().lerp(to, n / steps));
          const moved = [0, 1].map((k) => {
            const g = grips[k];
            const m = there.clone().multiply(held.clone().invert());
            return { at: g.at.clone().applyMatrix4(m), fingers: g.fingers, facing: g.facing };
          });
          // (On through the places on the way, and through where it is lifted to the chest: one movement up.)
          keys.push({ ...keyNow(n === steps ? keyName : `toward ${keyName}`, seconds / steps, null, none, palmShort(takeHold([[moved[0]], [moved[1]]]))), through: n < steps || keyName === 'lifts it' });
        }
      };
      carry(V(0, 0.45, 0.34), 'lifts it', 0.5, 2);
      // (Held 0.30 out. At 0.35 the elbows were at 73% where here they are at 82%, over the 80% cap, but in the game he
      // then stopped 14.7 cm short of where he takes it, coming at a run: kept at 0.30 until the spot is made to follow.)
      carry(V(0, 0.92, 0.3), 'holds it to him', 0.6, 2);
      // A small lift of it: it is alive in his hands. (Once: twice made the pick-up 5.2 s before he could walk on.)
      carry(V(0, 0.96, 0.31), 'lifts it a little', 0.4, 1);
      carry(V(0, 0.92, 0.3), 'holds it to him', 0.5, 1);
    } else if (name === 'feed the rabbit') {
      // A berry on his open right palm; he goes down slowly before a rabbit and holds it out low and still; it is
      // eaten; his left hand strokes the rabbit's back; he stands.
      const bunny = V(-0.14, RABBIT.tall / 2, 0.62);
      propState.rabbit = { to: 'world', m: placed4(bunny, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI)) };
      // Held out flat, palm up, or turned up toward his middle as a hand most easily is low down.
      const startDown = keys.length;
      const offer = (at: THREE.Vector3): Grip[] =>
        [0, 0.3, -0.3, 0.6].flatMap((turn) =>
          [V(0, 1, 0), V(0.4, 1, 0), V(0.8, 1, 0), V(1, 0.6, 0)].map((up) => {
            const facing = up.clone().normalize();
            const f = V(Math.sin(turn) * 0.5, -0.25, 1);
            return { at, fingers: f.addScaledVector(facing, -f.dot(facing)).normalize(), facing };
          })
        );
      takeHold([null, offer(V(-0.17, 0.82, 0.24))]);
      move((p) => (p.fingers[1] = p.fingers[1].map((x, i) => (i < 3 ? x * 0.5 : x * 0.4))));
      const palm = rig.palm(1);
      propState.berry = { to: 'world', m: placed4(palm.at.clone().addScaledVector(palm.facing, 0.016)) };
      attach('berry', { palm: 1 });
      keys.push(keyNow('stands, a berry in his hand', 0, null, none));
      const firstDown = keys.length;
      const low = V(-0.18, 0.26, 0.43);
      goDown(keys, offer(low.clone().add(V(-0.04, 0.16, -0.06))), 'crouches slowly', 1.0);
      goDown(keys, offer(low), 'holds it out', 0.9, 2);
      const heldOut = keys.length - 1;
      keys.push(keyNow('waits', 1.4, null, none));
      attach('berry', 'gone');
      keys.push(keyNow('it is eaten', 0.3, null, none));
      // Having eaten, it comes a hop nearer, to his hand.
      bunny.z -= 0.16;
      propState.rabbit = { to: 'world', m: placed4(bunny, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI)) };
      // The same hand, empty now, over its back and along it toward its tail, twice; the left stays on its knee.
      // (Its head, which is at his hand: stroking along its back is at the very end of his reach, crouched.)
      const back = bunny.clone().add(V(0, RABBIT.tall / 2 - 0.03, -0.09));
      const down = keys.length;
      const stroke = (at: THREE.Vector3): Grip[] => [0, 0.4, -0.4].map((turn) => ({ at: at.clone().add(V(0, PALM_OFF + 0.02, 0)), fingers: V(Math.sin(turn), -0.1, Math.cos(turn)).normalize(), facing: V(0, -1, 0) }));
      inTheWay = (q: THREE.Vector3) => {
        const d = q.clone().sub(bunny);
        return Math.hypot(d.x / (RABBIT.tall / 2), d.y / (RABBIT.tall / 2), d.z / (RABBIT.length / 2)) * (RABBIT.tall / 2) - RABBIT.tall / 2;
      };
      openHand(1);
      // It comes to his hand: where the hand gets to, reaching for its head, is where its head is.
      const before = clonePose(pose);
      goDown([], stroke(back.clone().add(V(0, 0.03, -0.06))), 'reach', 0.7, 2);
      const reached = rig.palm(1).at.sub(V(0, PALM_OFF + 0.05, 0));
      api.put(before);
      bunny.add(reached.clone().sub(back));
      back.copy(reached);
      propState.rabbit = { to: 'world', m: placed4(bunny, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI)) };
      goDown(keys, stroke(back.clone().add(V(0, 0.03, -0.06))), 'reaches to stroke it', 0.7, 2);
      for (const [z, sec] of [[0.05, 0.6], [-0.04, 0.4], [0.05, 0.6]] as const) goDown(keys, stroke(back.clone().add(V(0, 0, z))), 'strokes it', sec, 1);
      inTheWay = null;
      move((p) => {
        p.aim = [false, false];
        p.hang = [true, true];
      });
      openHand(0);
      openHand(1);
      // Up the way he came down, the hand empty now: each of those poses was solved going down.
      void down;
      void startDown;
      const now = { ...propState };
      keys.push({ ...keys[heldOut], name: 'draws his hand back', seconds: 0.5, props: now });
      for (let i = heldOut - 1; i >= firstDown - 1; i--) keys.push({ ...keys[i], name: 'gets up', seconds: keys[i + 1].seconds, props: now });
      api.put(keys[keys.length - 1].pose);
      move((p) => {
        p.aim = [false, false];
        p.hang = [true, true];
        p.rests = undefined;
      });
      openHand(0);
      openHand(1);
      stand();
      keys.push(keyNow('stands', 0.6, null, none));
    } else if (name === 'stretch') {
      keys.push(keyNow('stands', 0, null, none));
      // Forward first, then up: straight up from hanging folds the elbows hard on the way.
      api.pullBoth([0.2, 1.05, 0.42], [-0.2, 1.05, 0.42]);
      keys.push(keyNow('arms forward', 0.6, null, none));
      api.pullBoth([0.27, 1.62, 0.06], [-0.27, 1.62, 0.06]);
      move((p) => (p.nod -= 0.2));
      keys.push(keyNow('reaches up', 0.8, null, none));
      move((p) => (p.heel = [0.25, 0.25]));
      keys.push(keyNow('on his toes', 0.7, null, none));
      keys.push(keyNow('holds it', 0.6, null, none));
      move((p) => (p.heel = [0, 0]));
      keys.push(keyNow('down off his toes', 0.5, null, none));
      api.pullBoth([0.3, 1.1, 0.3], [-0.3, 1.1, 0.3]);
      keys.push(keyNow('brings his arms down', 0.7, null, none));
      move((p) => {
        p.aim = [false, false];
        p.hang = [true, true];
      });
      stand();
      keys.push(keyNow('lets his arms fall', 0.7, null, none));
    } else if (name === 'look at his hand') {
      keys.push(keyNow('stands', 0, null, none));
      const look = V(-0.12, 1.05, 0.3);
      takeHold([null, [0, 0.4, 0.8].map((turn) => ({ at: look, fingers: V(-0.2 + turn * 0.3, 0.3, 1).normalize(), facing: V(0.2, 1, -0.3 + turn * 0.2).normalize() }))]);
      move((p) => {
        p.nod += 0.35;
        p.turn -= 0.25;
      });
      keys.push(keyNow('looks at his hand', 1.0, null, none));
      move((p) => (p.fingers[1] = p.fingers[1].map((x) => x + 0.5)));
      keys.push(keyNow('closes it', 0.6, null, none));
      openHand(1);
      keys.push(keyNow('opens it', 0.6, null, none));
      move((p) => {
        p.aim[1] = false;
        p.hang[1] = true;
      });
      stand();
      keys.push(keyNow('lets it fall', 0.9, null, none));
    }
    fingersSaid = '';
    inTheWay = null;
    building = false;
    gripFaults.set(name, { ...faults });
    acts.set(name, keys);
    return keys;
  };
  const heldOffset = new THREE.Vector3();
  let playing: { keys: Key[]; t: number; name: string } | null = null;
  const acts = new Map<string, Key[]>();
  const inHand = new THREE.Vector3();
  const inPalmFrame = (k: number, thing: THREE.Vector3) => {
    const palm = rig.palm(k);
    const from = thing.clone().sub(palm.at);
    return new THREE.Vector3(from.dot(palm.fingers), from.dot(palm.facing), from.dot(new THREE.Vector3().crossVectors(palm.fingers, palm.facing)));
  };
  /** Where each thing is drawn: in his hands, or where it lies. */
  const placeThings = (held: Thing, offset: THREE.Vector3) => {
    // The log is where its key says it is; a small thing is in the palm that holds it.
    logMesh.position.copy(held === 'log' ? offset : LOG.at);
    // (Where it was in the hand when the fingers closed on it: along the fingers, off the palm, and across.)
    const inPalm = (k: number) => {
      const palm = rig.palm(k);
      return palm.at.addScaledVector(palm.fingers, inHand.x).addScaledVector(palm.facing, inHand.y).addScaledVector(new THREE.Vector3().crossVectors(palm.fingers, palm.facing), inHand.z);
    };
    mushroomMesh.position.copy(held === 'mushroom' ? inPalm(0) : MUSHROOM);
    appleMesh.position.copy(held === 'apple' ? inPalm(1) : APPLE);
    placeProps(propsNow);
  };
  const keyNow = (name: string, seconds: number, held: Thing, offset: THREE.Vector3, sent: Array<[string, THREE.Vector3]> | number = []): Key => {
    const worst = [...reading.joints].sort((a, b) => b.stress - a.stress)[0];
    const short = typeof sent === 'number' ? [sent] : sent.map(([bone, to]) => rig.at(bone).distanceTo(to));
    const note = `${worst.name} ${(worst.stress * 100).toFixed(0)}%${held === 'log' ? `, carrying ${pose.load.toFixed(0)} of ${LOG.kg} kg` : ''}${reading.broken.length ? `, BROKEN ${reading.broken[0].text}` : ''}${short.length ? `, hands ${(Math.max(...short) * 100).toFixed(0)} cm short` : ''}${short.length && Math.max(...short) > 0.03 && stopped.length ? ` (stopped by ${[...new Set(stopped.map((b) => b.text))].slice(0, 3).join('; ')})` : ''}`;
    // A hand that is not aimed keeps, in the key, where its palm really is: between an aimed hand and one that is
    // not, a hand is blended as aimed (lerpPose), and toward a place left over from the last aim it goes through him.
    const kept = clonePose(pose);
    rig.solve(kept);
    for (const k of [0, 1]) {
      if (kept.aim[k]) continue;
      const palm = rig.palm(k);
      kept.palmAt[k].copy(palm.at);
      kept.palmF[k].copy(palm.fingers);
      kept.palmN[k].copy(palm.facing);
    }
    rig.solve(pose);
    return { name, seconds, pose: kept, held, offset: offset.clone(), note: fingersSaid ? `${note}; ${fingersSaid}` : note, props: building ? { ...propState } : undefined };
  };
  /** What the last closing of the hands said, for the next key's note. */
  let fingersSaid = '';
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const both = (l: THREE.Vector3, r: THREE.Vector3) => api.pullBoth(l.toArray() as [number, number, number], r.toArray() as [number, number, number]);
  /** Work out an action's key poses, from standing. */
  const build = (name: string): Key[] => {
    const none = V(0, 0, 0);
    Object.assign(faults, { onAir: 0, astray: 0, thumbOff: 0, inThingCm: 0, inOtherCm: 0 });
    api.seat(name === 'sit down' ? 0.28 : null);
    // Taking a log from the ground asks more of him than 70%: under that he reaches it and cannot bring his weight
    // back far enough to balance it (docs/pose-lab.md, eighth round).
    // Taking a log from the ground by its ends, wider than his shoulders, is held to the cap for lifting from the ground.
    if (name === 'pick up the log') api.cap(0.8);
    api.preset('stand');
    move((p) => (p.load = 0));
    if (MORE.includes(name)) return buildMore(name);
    const keys: Key[] = [keyNow('stands', 0, null, none)];
    if (name === 'pick up the log') {
      // A log lying across in front of him is taken by its two ends, a palm flat on each end face and the fingers
      // over its rim, and carried so (the owner's choice, 16 December 2026: a hand under a log lying on the ground
      // has to go through the ground). How the fingers lie on the face, up, ahead or down, is the arm's to choose.
      const AXIS = V(1, 0, 0);
      const offered = (at: THREE.Vector3, high: boolean) => (k: number): Grip[] => {
        const side = k ? -1 : 1;
        // (The palm stands 18 mm further off than on a round thing: the pad of the thumb and the fingertips are the first skin to meet a flat face, measured on the real skin in the game, scripts/runs/log-contact.js.)
        const end = at.clone().addScaledVector(AXIS, side * (LOG.length / 2 + PALM_OFF + 0.018));
        const tilts = high ? [-0.4, 0, 0.4, 0.8, 1.2, 1.57] : [-1.57, -1.2, -0.8, -0.4, 0, 0.4];
        // (The palm a little below the middle of the face low down, and a little above it at his chest.)
        const along = (tilt: number) => V(0, Math.sin(tilt), Math.cos(tilt));
        return tilts.flatMap((tilt) =>
          [0, high ? 0.03 : -0.03].map((dy) => ({ at: end.clone().add(V(0, dy, 0)), facing: AXIS.clone().multiplyScalar(-side), fingers: along(tilt) }))
        );
      };
      // On a flat end face a hand presses flat: the fingers straight and the thumb alongside them. (Closed by the
      // fingers' bones, as on a round side, the thumb came across the palm and its skin went 6 cm into the wood.)
      /** The thumb opened back from the palm, so that it lies along the face beside the fingers and not in front of the palm. */
      const THUMB_OPEN = [-0.3, 0, 0];
      const flatOnEnds = () => {
        move((p) => {
          for (const k of [0, 1]) {
            p.fingers[k] = p.fingers[k].map((_, i) => (i < 3 ? THUMB_OPEN[i] : 0.06));
            p.thumbRound[k] = -0.35;
          }
        });
        return 'both palms flat on the ends';
      };
      // The log is a thing no arm may go into (poseRig `things`), wherever it is at each step.
      const hold = (at: THREE.Vector3, high: boolean) => {
        rig.things = [{ name: 'log', away: cylinder(at, AXIS, LOG.across / 2, LOG.length) }];
        return takeHold([offered(at, high)(0), offered(at, high)(1)]);
      };
      rig.things = [{ name: 'log', away: cylinder(LOG.at, AXIS, LOG.across / 2, LOG.length) }];
      /** The log carried somewhere by way of places between, so that the way there is solved too and not only its end. */
      const carry = (name: string, seconds: number, to: THREE.Vector3, high: boolean, steps: number) => {
        const from = keys[keys.length - 1].offset.clone();
        for (let n = 1; n <= steps; n++) {
          const at = from.clone().lerp(to, n / steps);
          const short = palmShort(hold(at, high));
          fingersSaid = flatOnEnds();
          keys.push({ ...keyNow(n === steps ? name : `toward ${name}`, seconds / steps, 'log', at, short), through: true });
        }
      };
      keys[0].offset.copy(LOG.at);
      // The hands go to it by way of a place half way there.
      const first = [0, 1].map((k) => choose(k, offered(LOG.at, false)(k)));
      const half = first.map((g, k) => [{ ...g, at: rig.palm(k).at.lerp(g.at, 0.5) }]) as [Grip[], Grip[]];
      flatOnEnds();
      keys.push({ ...keyNow('toward hands on the log', 0.42, null, LOG.at, palmShort(takeHold(half))), through: true });
      keys.push(keyNow('hands on the log', 0.42, null, LOG.at, palmShort(hold(LOG.at, false))));
      // Its weight comes into the hands whether he is ready or not; the body then finds how to carry it (the hips go
      // back to bring the centre of mass over the feet again).
      // (Taken in two goes, the legs and hips settling under half of it first: all at once, his back read 85%.)
      const logShape = (at: THREE.Vector3) => cylinder(at, AXIS, LOG.across / 2, LOG.length);
      let short = 0;
      for (const [kg, keyName] of [[LOG.kg / 2, 'begins to take its weight'], [LOG.kg, 'takes its weight']] as const) {
        api.enforce(false);
        move((p) => (p.load = kg));
        api.enforce(true);
        short = palmShort(hold(LOG.at, false));
        fingersSaid = flatOnEnds();
        // (The first half of its weight is a moment on the way, not a stop: the legs go on taking it. At the full weight he
        // stops, settling under it: run straight on into the heave, the back and the right hip went to 82%, over the cap.
        // Shorter than it was (0.2 and 0.22 s): with the hands' own stop before it he crouched still for 0.7 s, then rose
        // 24 cm in a third of a second, and the owner saw him stop and snap to a new pose, 17 December 2026.)
        keys.push({ ...keyNow(keyName, kg < LOG.kg ? 0.14 : 0.16, 'log', LOG.at, short), through: kg < LOG.kg });
      }
      // Up close to the shins and knees, the arms long, before it goes to the chest.
      // (Timed 16 December 2026 at 2.4 s in all, from 3.3: the owner found the slower one robotic. Each stretch between
      // stops is one movement with one ease, poseAt's STRETCH_EASE.)
      // (One heave from the ground to the chest, 1.8 s where it was 1.1: the hips rose 24 cm in 0.3 s, and a 17 kg log does not leap.)
      carry('to the knees', 0.9, V(0, 0.5, 0.32), false, 1);
      carry('to the chest', 0.9, TWO_HAND_HOLD.carried.clone(), true, 3);
    } else if (name === 'pick a mushroom') {
      // One hand to a small thing on the ground: in the fingertips from above, or the palm laid on it. The log lies beside it.
      inTheWay = cylinder(LOG.at, V(1, 0, 0), LOG.across / 2, LOG.length);
      const offered = [0, 1.57, 3.14, -1.57].flatMap((turn) => [pinch(0, MUSHROOM, 0.04, V(0, 1, 0), turn), pinch(0, MUSHROOM, 0.04, V(0, 1, -0.6), turn), pinch(0, MUSHROOM, 0.04, V(0.4, 1, -0.4), turn), cup(MUSHROOM, 0.04, V(0, 1, 0), turn)]);
      reachTo(keys, 0, offered, 'reaches it', 1.0);
      fingersSaid = grasp(roundThing(MUSHROOM, 0.04));
      inHand.copy(inPalmFrame(0, MUSHROOM));
      keys.push(keyNow('takes it', 0.25, 'mushroom', none));
      fingersSaid = '';
      keys.push(keyNow('stands with it', 0.9, 'mushroom', none, palmShort(takeHold([holdAt(0, V(0.22, 0.95, 0.26)), null]))));
    } else if (name === 'take from the shelf') {
      // One hand to a small thing on a shelf: the palm on it from the front, from a little under or from its side, or in the fingertips.
      // The shelf it stands on is in the way of a hand from under it.
      inTheWay = boxThing(shelf.position, V(0.3, 0.015, 0.1));
      const from = [V(0, 0, -1), V(0, 0.6, -1), V(0, 1, -0.3), V(-1, 0.3, -0.5), V(-0.6, 0.8, -0.4)];
      const offered = [0, 1.57, 3.14, -1.57].flatMap((turn) => from.flatMap((f) => [cup(APPLE, 0.04, f, turn), pinch(1, APPLE, 0.04, f, turn)]));
      reachTo(keys, 1, offered, 'reaches it', 0.9);
      fingersSaid = grasp(roundThing(APPLE, 0.04));
      inHand.copy(inPalmFrame(1, APPLE));
      keys.push(keyNow('takes it', 0.25, 'apple', none));
      fingersSaid = '';
      keys.push(keyNow('brings it down', 0.8, 'apple', none, palmShort(takeHold([null, holdAt(1, V(-0.2, 1.0, 0.28))]))));
    } else if (name === 'sit down') {
      api.preset('sit');
      keys.push(keyNow('sits', 1.4, null, none));
    }
    fingersSaid = '';
    inTheWay = null;
    rig.things = [];
    gripFaults.set(name, { ...faults });
    acts.set(name, keys);
    return keys;
  };
  /**
   * The speed of a stretch of motion between two keys he stops at, as a share of the way for a share of its time:
   * CSS's cubic-bezier(0.32, 0, 0.16, 1). He gets going quickly and comes in slowly to where he stops, as a hand
   * comes onto a thing (and a log onto the ground): most of the slowing is in the last third.
   */
  const STRETCH_EASE: [number, number, number, number] = [0.32, 0, 0.16, 1];
  const cubicEase = ([x1, y1, x2, y2]: [number, number, number, number], x: number): number => {
    const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
    let [lo, hi] = [0, 1];
    for (let n = 0; n < 30; n++) {
      const mid = (lo + hi) / 2;
      if (at(x1, x2, mid) < x) lo = mid;
      else hi = mid;
    }
    return at(y1, y2, (lo + hi) / 2);
  };
  /**
   * A stretch's time bent to its pace: it gets going and comes to rest over at most EASE_SECONDS at each end, and goes at
   * one pace between, as a person moves (smoothstep speed at the ends; the share of the way, 0..1, for a share of time).
   */
  const EASE_SECONDS = 0.4;
  const paced = (x: number, seconds: number): number => {
    const r = Math.min(0.5, EASE_SECONDS / Math.max(seconds, 1e-3));
    const S = (u: number) => u * u * u - (u * u * u * u) / 2; // the way gone at smoothstep speed, after u of the ramp
    const whole = 1 - r;
    if (x <= r) return (r * S(x / r)) / whole;
    if (x >= 1 - r) return (whole - r * S((1 - x) / r)) / whole;
    return (r / 2 + (x - r)) / whole;
  };
  /**
   * Where the body is at a key, solved once: hands, fingertips, elbows, feet, knees, hips and head. A pose says some of it
   * only as wishes (an aimed hand, arms let hang), so how far the body goes between two keys is measured on it solved.
   */
  const PLACES = ['Hips', 'Head', 'LeftHand', 'RightHand', 'LeftHandIndex3', 'RightHandIndex3', 'LeftHandThumb3', 'RightHandThumb3', 'LeftForeArm', 'RightForeArm', 'LeftFoot', 'RightFoot', 'LeftLeg', 'RightLeg'];
  const placesOf = new WeakMap<Key, THREE.Vector3[]>();
  const keyPlaces = (k: Key): THREE.Vector3[] => {
    let got = placesOf.get(k);
    if (!got) {
      rig.solve(clonePose(k.pose));
      got = PLACES.map((n) => rig.at(n));
      placesOf.set(k, got);
    }
    return got;
  };
  /** How far the body goes from one key to the next, in metres summed over its places (the hips counted twice). */
  const keyApart = (a: Key, b: Key): number => keyPlaces(a).reduce((sum, p, n) => sum + p.distanceTo(keyPlaces(b)[n]) * (n === 0 ? 2 : 1), 0);
  /** Under this, a key is the pose before it held: a pause he means (holding the stretch), and stopped at. */
  const HELD = 0.01;
  /** The pose at a time through an action: between two keys, with the ease of a hand's own movement. */
  /**
   * Moves that still stop at every key: flowing made their faults worse (18 December 2026, broken frames keyed and
   * flowing): sitting 14 and 46, standing up 23 and 46, the rabbit 12 and 63, the low berry 9 and 39. Each rests a hand
   * on a thigh as he goes down, or rocks back onto the ground, where the rules already fail; fix those, then let them flow.
   */
  // (The log's lift was timed by hand, its way through marked key by key (`through`), on 17 December: flowing, the log
  // pressed 3.4 and 3.9 cm into a thigh where it had 2.8 and 2.3.)
  const STILL_KEYED = ['sit on the floor', 'stand up from the floor', 'feed the rabbit', 'eat a low berry', 'pick up the log', 'put the log down'];
  const keyedMoves = new WeakSet<Key[]>();
  const poseAt = (keys: Key[], t: number): { q: Pose; held: Thing; offset: THREE.Vector3; key: string } => {
    const FLOW = FLOWING && !keyedMoves.has(keys);
    // Moves flow (FLOW): he goes on through every key but those where something is taken or let go, and those marked
    // `stop`. With every key a stop, as before 18 December 2026 (`?keyed`), he went from pose to pose, easing in and out of
    // each: the owner saw him "just transitioning between the key positions".
    const touches = (j: number) => {
      const [k, next] = [keys[j], keys[j + 1]];
      if (!k || !next) return false;
      if (k.held !== next.held) return true;
      const held = (x?: Attach) => !!x && (x.to === 'palm' || x.to === 'bone' || x.to === 'gone');
      for (const name of new Set([...Object.keys(k.props ?? {}), ...Object.keys(next.props ?? {})])) if (held(k.props?.[name]) !== held(next.props?.[name])) return true;
      return false;
    };
    // `through`: a curve through the key (Catmull-Rom). Flowing (FLOW): the same straight way from pose to pose as keyed,
    // only not slowing to a stop at the key. (Curved through every key, the corners were cut where the arms keep clear of
    // the body and the rules were broken in 27 to 69 frames of a move: the poses on the straight way are the ones judged.)
    const curved = (j: number) => j > 0 && j < keys.length - 1 && keys[j]?.through === true;
    // (A key held, the same pose as the one before or after it, is a pause he means: stopped at, and held.)
    const holds = (j: number) => keyApart(keys[j - 1], keys[j]) < HELD || keyApart(keys[j], keys[j + 1]) < HELD;
    const flows = (j: number) => j > 0 && j < keys.length - 1 && FLOW && !keys[j].stop && !touches(j) && !holds(j);
    const goesOn = (j: number) => curved(j) || flows(j);
    const startOf = (j: number) => keys.slice(1, j + 1).reduce((sum, k) => sum + k.seconds, 0);
    const segmentAt = (time: number) => {
      let [i, from] = [1, 0];
      while (i < keys.length - 1 && time > from + keys[i].seconds) from += keys[i++].seconds;
      return { i, from };
    };
    let { i, from } = segmentAt(t);
    // A stretch of keys he goes on through, from one he stops at to the next, is timed as one movement with one ease
    // (STRETCH_EASE), not eased in and out at each of its keys: the time is bent first, then the pose found at it.
    if (goesOn(i - 1) || goesOn(i)) {
      let [s, e] = [i - 1, i];
      while (goesOn(s)) s--;
      while (goesOn(e)) e++;
      const [ts, te] = [startOf(s), startOf(e)];
      const x = Math.min(1, Math.max(0, (t - ts) / Math.max(te - ts, 1e-3)));
      if (FLOW && !keys.slice(s + 1, e).some((k) => k.through)) {
        // Gone at one pace along the way the keys make, whatever time each piece was given: each piece's share of the
        // stretch is its share of the way. (Timed by the keys, the pace jumped where a short piece went far beside a long
        // one that went little: the slime went from its fastest to nearly still in two frames.)
        const lengths = keys.slice(s + 1, e + 1).map((k, n) => Math.max(1e-4, keyApart(keys[s + n], k)));
        const whole = lengths.reduce((sum, l) => sum + l, 0);
        let along = paced(x, te - ts) * whole;
        let n = 0;
        while (n < lengths.length - 1 && along > lengths[n]) along -= lengths[n++];
        i = s + 1 + n;
        from = startOf(i - 1);
        t = from + Math.min(1, along / lengths[n]) * keys[i].seconds;
      } else {
        t = ts + (FLOW ? paced(x, te - ts) : cubicEase(STRETCH_EASE, x)) * (te - ts);
        ({ i, from } = segmentAt(t));
      }
    }
    const [a, b] = [keys[i - 1], keys[i]];
    const u = Math.min(1, Math.max(0, (t - from) / Math.max(b.seconds, 1e-3)));
    const ease = u * u * u * (10 - 15 * u + 6 * u * u);
    propsNow = ease > 0.5 ? b.props : a.props;
    // A thing taken up goes with the hand from the key where the hand closed on it, and one set down stays with it
    // to the key where it lets go: not swapped half way between (the slime was still on the ground, by the bake,
    // with his hands already 20 cm up, and the game judged them there).
    if (a.props || b.props) {
      const held = (x?: Attach) => !!x && (x.to === 'palm' || x.to === 'bone');
      const out: Record<string, Attach> = { ...(propsNow ?? {}) };
      for (const name of new Set([...Object.keys(a.props ?? {}), ...Object.keys(b.props ?? {})])) {
        const [was, will] = [a.props?.[name], b.props?.[name]];
        if (!held(was) && held(will)) out[name] = (u > 0 ? will : was)!;
        else if (held(was) && !held(will)) out[name] = (u < 1 ? was : will)!;
      }
      propsNow = out;
    }
    movingNow = b.moving === true;
    // Within a flowing stretch the time is already paced (above): the way between two keys is gone at that pace.
    const k = goesOn(i - 1) || goesOn(i) ? u : ease;
    if (!curved(i - 1) && !curved(i)) return { q: lerpPose(a.pose, b.pose, k), held: k > 0.5 ? b.held : a.held, offset: a.offset.clone().lerp(b.offset, k), key: b.name };
    // Through a key he goes on through: a curve that passes the key at the speed of the way from the key before it to
    // the one after (Catmull-Rom's). At the ends of the stretch it leaves and arrives at the speed of its first and last
    // piece, since the stretch's ease (above) does the starting and stopping. As a Bezier curve from `a` to `b`, its
    // inner points made of the keys round them with lerps alone, since a pose is added to only by lerping.
    const h = Math.max(b.seconds, 1e-3);
    // P + s(Q - O), with weights -s, 1, s on O, P, Q: lerp(lerp(P, Q, s / (1 + s)), O, -s).
    const lean = <T,>(lerpT: (x: T, y: T, k: number) => T, O: T, P: T, Q: T, sh: number) => lerpT(lerpT(P, Q, sh / (1 + sh)), O, -sh);
    const share = (j: number) => h / (3 * Math.max(startOf(j + 1) - startOf(j - 1), 1e-3));
    const curve = <T,>(lerpT: (x: T, y: T, k: number) => T, at: (k: Key) => T): T => {
      const c1 = curved(i - 1) ? lean(lerpT, at(keys[i - 2]), at(a), at(b), share(i - 1)) : lerpT(at(a), at(b), 1 / 3);
      const c2 = curved(i) ? lean(lerpT, at(keys[i + 1]), at(b), at(a), share(i)) : lerpT(at(b), at(a), 1 / 3);
      const [p, q, r] = [lerpT(at(a), c1, u), lerpT(c1, c2, u), lerpT(c2, at(b), u)];
      return lerpT(lerpT(p, q, u), lerpT(q, r, u), u);
    };
    const q = curve(lerpPose, (k) => k.pose);
    // What is not a quantity (which hands are aimed, pinned, hanging; what takes the load) is as between a and b.
    const plain = lerpPose(a.pose, b.pose, u);
    Object.assign(q, { pinned: plain.pinned, hang: plain.hang, aim: plain.aim, loadIn: plain.loadIn, rests: plain.rests });
    const offset = curve((x: THREE.Vector3, y: THREE.Vector3, k: number) => x.clone().lerp(y, k), (k) => k.offset);
    return { q, held: u > 0.5 ? b.held : a.held, offset, key: b.name };
  };
  const lengthOf = (keys: Key[]) => keys.reduce((sum, k) => sum + k.seconds, 0);
  /** An action's keys, built if they are not yet; putting the log down is picking it up gone through backwards. */
  const keysOf = (name: string): Key[] => {
    const keys = keysOfMove(name);
    if (STILL_KEYED.includes(name)) keyedMoves.add(keys);
    return keys;
  };
  const keysOfMove = (name: string): Key[] => {
    const backward = BACKWARD[name];
    if (backward) {
      const up = acts.get(backward) ?? build(backward);
      return up.map((k, i) => ({ ...up[up.length - 1 - i], seconds: i === 0 ? 0 : up[up.length - i].seconds }));
    }
    if (name === 'put the log down') {
      const up = acts.get('pick up the log') ?? build('pick up the log');
      api.cap(0.8);
      return up.map((k, i) => ({ ...up[up.length - 1 - i], seconds: i === 0 ? 0 : up[up.length - i].seconds }));
    }
    return build(name);
  };
  // ----- Moves that loop, and baking any move into a clip -----
  // A move is a pose for every moment: an action's keys gone through in time, or a stride or a rest written as a
  // function of time (moveBook.ts). Baking goes through it frame by frame, has the rules judge each frame, and keeps
  // every bone's turn, so that the game can play it without working anything out.
  interface Motion {
    duration: number;
    loop: boolean;
    at: (t: number) => { q: Pose; held: Thing; offset: THREE.Vector3; key: string };
    /** Rules that do not apply to it: a stride is never in balance standing still, and is not meant to be. */
    skip: string[];
    /** The cap on stress it is held to. */
    cap: number;
    /** Metres a second the ground goes by under him, for a stride. */
    speed?: number;
    /** A move given as the bones' turns (bakeFrom): it sets them for a time, and the rules judge the body as it is. */
    posed?: (t: number) => void;
  }
  /** Moves given as the bones' turns, by name (api.bakeFrom). */
  const posedMoves = new Map<string, () => Motion>();
  const loops: Record<string, () => Motion> = {
    // (Written for the old body's legs, and made for the rig's: moveBook.ts gaitForBody.)
    walk: () => {
      const g = gaitForBody(rig, WALK);
      return { duration: g.period, loop: true, at: (t) => ({ q: stride(rig, g, t), held: null, offset: new THREE.Vector3(), key: 'walk' }), skip: ['balance'], cap: 0.7, speed: g.speed };
    },
    run: () => {
      // (Not made for the body: on hero_base the run as written keeps every rule, 32% stress at most; scaled to its legs
      // it reached 113% and past a joint's range.)
      const g = RUN;
      return { duration: g.period, loop: true, at: (t) => ({ q: stride(rig, g, t), held: null, offset: new THREE.Vector3(), key: 'run' }), skip: ['balance'], cap: 0.8, speed: g.speed };
    },
    idle: () => ({ duration: 8, loop: true, at: (t) => ({ q: rest(rig, t), held: null, offset: new THREE.Vector3(), key: 'idle' }), skip: [], cap: 0.4 }),
  };
  const motionOf = (name: string): Motion => {
    if (posedMoves.has(name)) return posedMoves.get(name)!();
    if (loops[name]) return loops[name]();
    const keys = keysOf(name);
    return { duration: lengthOf(keys), loop: false, at: (t) => poseAt(keys, t), skip: [], cap: Math.max(rig.cap, 0.7) };
  };
  /** The props drawn in the lab, by name, for the bake to say where each is in every frame. */
  const propMeshes: Record<string, THREE.Object3D> = { log: logMesh, mushroom: mushroomMesh, apple: appleMesh };
  /**
   * How deep the real skin of his hands and arms is in the things he holds (poseRig `things`), in metres, and which
   * bone's skin it is: the rules ask it of points on the bones, and a thumb's skin went 6 cm into a log they passed.
   */
  let armOwner: string[] | null = null;
  const skinInThings = (): { depth: number; where: string } => {
    const mesh = rig.mesh;
    const pos = mesh.geometry.attributes.position;
    if (!armOwner) {
      const si = mesh.geometry.attributes.skinIndex;
      const sw = mesh.geometry.attributes.skinWeight;
      const names = mesh.skeleton.bones.map((b) => b.name.replace(/^mixamorig:?/, ''));
      armOwner = [];
      for (let i = 0; i < pos.count; i++) {
        let [best, most] = [0, -1];
        for (let c = 0; c < 4; c++) if (sw.getComponent(i, c) > most) [most, best] = [sw.getComponent(i, c), si.getComponent(i, c)];
        armOwner.push(names[best] ?? '');
      }
    }
    let found = { depth: 0, where: '' };
    if (!rig.things.length) return found;
    mesh.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      if (!/Hand|Arm/.test(armOwner[i])) continue;
      v.fromBufferAttribute(pos, i);
      mesh.applyBoneTransform(i, v);
      v.applyMatrix4(mesh.matrixWorld);
      for (const thing of rig.things) {
        const depth = -thing.away(v);
        if (depth > found.depth) found = { depth, where: `${armOwner[i]} in the ${thing.name}` };
      }
    }
    return found;
  };
  /** The log, where an action of the log has it at a moment, as a thing no arm may go into (poseRig `things`). */
  const thingsAt = (name: string, at: { offset: THREE.Vector3 }) =>
    (rig.things = /log/.test(name) ? [{ name: 'log', away: cylinder(at.offset, V(1, 0, 0), LOG.across / 2, LOG.length) }] : []);
  /** Points along the things that are out and rigid, each with a radius: what is held must not go through him either. */
  const thingPoints = (): Array<[string, Array<[THREE.Vector3, number]>]> => {
    const out: Array<[string, Array<[THREE.Vector3, number]>]> = [];
    const axe = extras.axe;
    if (axe.visible) {
      axe.updateMatrixWorld();
      const along = [0.05, 0.12, 0.2, 0.28].map((y): [THREE.Vector3, number] => [V(0, y, 0).applyMatrix4(axe.matrixWorld), 0.02]);
      out.push(['axe', [...along, [V(0.04, 0.335, 0).applyMatrix4(axe.matrixWorld), 0.035], [V(0.11, 0.335, 0).applyMatrix4(axe.matrixWorld), 0.03]]]);
    }
    if (logMesh.visible) {
      logMesh.updateMatrixWorld();
      out.push(['log', [-0.25, -0.1, 0, 0.1, 0.25].map((y): [THREE.Vector3, number] => [V(0, y, 0).applyMatrix4(logMesh.matrixWorld), 0.1])]);
    }
    return out;
  };
  const bake = (name: string, fps = 30) => {
    const m = motionOf(name);
    const was = rig.cap;
    rig.cap = m.cap;
    const bones = rig.mesh.skeleton.bones;
    const count = m.loop ? Math.round(m.duration * fps) : Math.round(m.duration * fps) + 1;
    const frames: number[][] = [];
    const props: Record<string, number[][]> = {};
    const check = { frames: count, brokeIn: 0, first: '', byRule: {} as Record<string, number>, mostStress: 0, mostAt: '', skinCm: 0, peaks: [] as string[], kinds: [] as string[], thingCm: 0, thingIn: '', skinInThingCm: 0, skinInThing: '' };
    const peaks = new Map<string, { stress: number; at: string }>();
    const rules = new Map<string, string>();
    for (let n = 0; n < count; n++) {
      const t = m.loop ? (n / count) * m.duration : Math.min(m.duration, n / fps);
      movingNow = false;
      // (A loop has no things of its own: the lab's log and shelf are put away for it.)
      if (m.loop) propsNow = {};
      const at = m.at(t);
      thingsAt(name, at);
      const r = m.posed ? (m.posed(t), rig.measure(at.q)) : rig.read(at.q);
      const broken = r.broken.filter((b) => !m.skip.includes(b.rule) && !(movingNow && b.rule === 'balance'));
      if (broken.length) {
        check.brokeIn++;
        if (!check.first) check.first = `${t.toFixed(2)} s (${at.key}): ${broken[0].text}`;
        for (const b of broken) check.byRule[b.rule] = (check.byRule[b.rule] ?? 0) + 1;
      }
      const worst = [...r.joints].sort((a, b) => b.stress - a.stress)[0];
      if (worst.stress > check.mostStress) [check.mostStress, check.mostAt] = [Number(worst.stress.toFixed(2)), `${worst.name} at ${t.toFixed(2)} s (${at.key})`];
      for (const j of r.joints) if (j.stress > (peaks.get(j.name)?.stress ?? 0)) peaks.set(j.name, { stress: j.stress, at: `${t.toFixed(2)} s: ${j.note}` });
      for (const b of broken) if (!rules.has(b.text.replace(/[\d.-]+/g, '#'))) rules.set(b.text.replace(/[\d.-]+/g, '#'), `${t.toFixed(2)} s: ${b.text}`);
      if (n % 3 === 0) for (const h of skin.measure()) check.skinCm = Math.max(check.skinCm, Number(h.cm.toFixed(1)));
      if (n % 3 === 0) {
        const got = skinInThings();
        if (got.depth * 100 > check.skinInThingCm) [check.skinInThingCm, check.skinInThing] = [Number((got.depth * 100).toFixed(1)), `${got.where} at ${t.toFixed(2)} s (${at.key})`];
      }
      // And what he holds: the axe along its handle and its head, the log along its length; how deep in his body.
      placeThings(at.held, at.offset);
      for (const [thing, points] of thingPoints()) {
        for (const [point, radius] of points) {
          const hit = rig.inBody(point, radius);
          if (hit.depth > check.thingCm / 100) {
            check.thingCm = Number((hit.depth * 100).toFixed(1));
            check.thingIn = `the ${thing} in the ${hit.into} at ${t.toFixed(2)} s (${at.key})`;
          }
        }
      }
      const hips = bones.find((b) => /Hips$/.test(b.name))!;
      frames.push([...hips.position.toArray().map((v) => Number(v.toFixed(5))), ...bones.flatMap((b) => b.quaternion.toArray().map((v) => Number(v.toFixed(5))))]);
      placeThings(at.held, at.offset);
      for (const [prop, mesh] of [...Object.entries(propMeshes), ...Object.entries(extras)]) {
        if (!mesh.visible) {
          if (props[prop]) props[prop].push([]);
          continue;
        }
        mesh.updateMatrixWorld();
        const q = mesh.getWorldQuaternion(new THREE.Quaternion());
        (props[prop] ??= Array.from({ length: n }, () => [] as number[])).push([...mesh.getWorldPosition(new THREE.Vector3()).toArray(), ...q.toArray()].map((v) => Number(v.toFixed(4))));
      }
    }
    rig.cap = was;
    rig.things = [];
    check.peaks = [...peaks.entries()].sort((a, b) => b[1].stress - a[1].stress).slice(0, 6).map(([j, v]) => `${j} ${Math.round(v.stress * 100)}% at ${v.at}`);
    check.kinds = [...rules.values()].slice(0, 12);
    return { name, fps, duration: m.duration, loop: m.loop, speed: m.speed ?? 0, cap: m.cap, skip: m.skip, bones: bones.map((b) => b.name), frames, props, check };
  };

  const doRow = row('do');
  for (const name of ['pick up the log', 'put the log down', 'pick a mushroom', 'take from the shelf', 'sit down']) button(doRow, name, () => api.play(name));
  const said = document.createElement('div');
  said.style.cssText = 'white-space:pre-wrap;max-width:320px';
  bar.appendChild(said);


  move(() => {});
  countSkin();
  /** What one frame does while a dot is held: the body goes on settling under it, until it has. */
  const settleFrame = (handle: Handle, at: THREE.Vector3) => {
    if (!follow || resting) return;
    if (settleRound(handle, at, 1)) {
      stopped = move((p) => handle.pull(p, at, rig));
      show();
    } else resting = true;
  };
  const handEye = new THREE.PerspectiveCamera(32, 1, 0.02, 20);
  /**
   * Draw him as he is shown, now. A frame does it; so does anything that sets a pose to be looked at (showAt, seek):
   * a picture taken straight after, with no frame between, showed the pose he was in before (a warped move's sheet
   * was six pictures of him standing: the run never gave a frame the time to come).
   */
  const draw = () => {
    rig.solve(shown);
    place();
    placeThings(holding, heldOffset);
    controls.update();
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, renderer.domElement.clientWidth, renderer.domElement.clientHeight);
    renderer.render(scene, camera);
    // The hand, close: from the side its palm faces, with no dots on it.
    const watched = handView === 'off' ? -1 : handView === 'left' ? 0 : handView === 'right' ? 1 : shown.aim[1] && !shown.aim[0] ? 1 : shown.aim[0] || shown.aim[1] ? 0 : -1;
    if (watched >= 0) {
      const palm = rig.palm(watched);
      const across = new THREE.Vector3().crossVectors(palm.fingers, palm.facing);
      // From behind the hand and to one side of it (from the palm's side the thing it holds is in the way): the
      // first of a few places from which nothing stands between the eye and the hand.
      const side = watched ? 0.26 : -0.26;
      const places = [
        palm.facing.clone().multiplyScalar(-0.2).addScaledVector(across, side).addScaledVector(palm.fingers, 0.1),
        palm.facing.clone().multiplyScalar(-0.2).addScaledVector(across, -side).addScaledVector(palm.fingers, 0.1),
        palm.facing.clone().multiplyScalar(-0.3).addScaledVector(palm.fingers, 0.14),
        palm.facing.clone().multiplyScalar(-0.12).addScaledVector(palm.fingers, -0.3).addScaledVector(across, side * 0.5),
        new THREE.Vector3(0, 0.34, 0).addScaledVector(across, side * 0.4),
      ];
      const clear = (from: THREE.Vector3) => seen === null || [0.3, 0.5, 0.7, 0.85].every((t) => seen!(palm.at.clone().add(from.clone().multiplyScalar(1 - t))) > 0.005);
      handEye.position.copy(palm.at).add(places.find(clear) ?? places[0]);
      handEye.lookAt(palm.at.clone().addScaledVector(palm.fingers, 0.03));
      const size = Math.round(Math.min(300, renderer.domElement.clientHeight * 0.42));
      const shownMarks = handles[0].dot.visible;
      api.marks(false);
      renderer.setScissorTest(true);
      const left = renderer.domElement.clientWidth - size - 8;
      renderer.setViewport(left, 8, size, size);
      renderer.setScissor(left, 8, size, size);
      renderer.render(scene, handEye);
      renderer.setScissorTest(false);
      api.marks(shownMarks);
    }
    // (Everything that measures or pulls reads the bones of the pose he is really in.)
    rig.solve(pose);
    place();
  };
  let before = performance.now();
  const frame = () => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - before) / 1000);
    before = now;
    if (playing) {
      playing.t += dt;
      const at = poseAt(playing.keys, playing.t);
      pose = at.q;
      reading = rig.adopt(pose);
      shown = clonePose(pose);
      holding = at.held;
      heldOffset.copy(at.offset);
      stopped = [];
      show();
      if (playing.t >= lengthOf(playing.keys)) playing = null;
    }
    if (held && wanted) {
      settleFrame(held, wanted);
      (held.dot.material as THREE.MeshBasicMaterial).color.set(0xffd040);
    }
    // What is drawn comes after the pose he is in, a part of the way each frame: a change of pose is seen as a move.
    const apart = shown.hips.distanceTo(pose.hips) + Math.abs(shown.lean - pose.lean) + shown.handWorld[0].distanceTo(pose.handWorld[0]) + shown.handWorld[1].distanceTo(pose.handWorld[1]) + shown.foot[0].distanceTo(pose.foot[0]) + shown.foot[1].distanceTo(pose.foot[1]);
    shown = apart > 0.6 || !smooth ? clonePose(pose) : lerpPose(shown, pose, 0.3);
    draw();
    requestAnimationFrame(frame);
  };
  frame();
}
