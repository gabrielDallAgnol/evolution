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
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { addDaylight, setPicture, SUN_OFFSET } from './daylight';
import { loadBodyGlb } from './assets';
import { tidySkinWeights } from './skinWeights';
import { SkinStrain } from './skinStrain';
import { BODY_LIMITS } from './bodyModel';
import { PoseRig, clonePose, type Broken, type Pose, type Reading } from './poseRig';
import { SkinInside } from './poseSkin';

const DEG = THREE.MathUtils.RAD2DEG;
const PRESETS = ['stand', 'squat', 'bend', 'reach up', 'reach forward', 'one leg'];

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

  const body = await loadBodyGlb('armour/set_hero_clean.glb');
  if (!body) {
    bar.textContent = 'The hero body (public/assets/armour/set_hero_clean.glb) could not be loaded.';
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

  // ----- The view -----
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.8, 0);
  const lookFrom = (x: number, y: number, z: number) => {
    camera.position.set(x, y, z);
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
      pull: (p, at) => {
        const u = at.clone().sub(p.hips);
        p.lean = Math.atan2(u.z, u.y);
        p.side = Math.atan2(u.x, Math.hypot(u.y, u.z));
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
  scene.add(ring, drop, comDot, underDot);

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
  const rules = row('rules');
  const rulesButton = button(rules, 'stop me', () => api.enforce(!enforce));
  const pinButton = button(rules, 'hands go with the body', () => move((p) => (p.pinned = !p.pinned)));
  const sliders = [
    slider('carried', 0, 60, 1, (p) => p.load, (p, v) => (p.load = v), ' kg'),
    slider('turn chest', -70, 70, 1, (p) => p.twist * DEG, (p, v) => (p.twist = v / DEG), '°'),
    slider('turn head', -90, 90, 1, (p) => p.turn * DEG, (p, v) => (p.turn = v / DEG), '°'),
  ];
  const hands = row('carried in');
  const handButtons = (['both', 'left', 'right'] as const).map((which) => button(hands, which, () => move((p) => (p.loadIn = which))));

  // ----- Moving -----
  let reading: Reading;
  let stopped: Broken[] = [];
  let crushed = 0;
  const show = () => {
    for (const j of reading.joints) {
      const spot = spotFor(j.name);
      spot.position.copy(j.at);
      spot.scale.setScalar(0.03 + 0.035 * Math.min(1.2, j.stress));
      (spot.material as THREE.MeshBasicMaterial).color.copy(stressColor(j.stress));
    }
    for (const h of handles) h.dot.position.copy(rig.at(h.bone));
    const fine = reading.margin >= 0;
    (ring.material as THREE.LineBasicMaterial).color.set(fine ? 0x40e060 : 0xff3030);
    ring.geometry.setFromPoints(reading.support.map((q) => new THREE.Vector3(q.x, 0.004, q.y)));
    comDot.position.copy(reading.com);
    underDot.position.set(reading.com.x, 0.005, reading.com.z);
    (underDot.material as THREE.MeshBasicMaterial).color.set(fine ? 0x40a0ff : 0xff3030);
    drop.geometry.setFromPoints([reading.com, new THREE.Vector3(reading.com.x, 0.004, reading.com.z)]);

    rulesButton.textContent = enforce ? 'rules: stop me' : 'rules: only show';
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
  const countSkin = () => {
    crushed = strain.sample().crushed;
    show();
  };

  // ----- Dragging -----
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane();
  const pointer = new THREE.Vector2();
  let held: Handle | null = null;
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
    for (const each of handles) (each.dot.material as THREE.MeshBasicMaterial).color.set(each === h ? 0xffd040 : 0xffffff);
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
    const handle = held;
    if (!at) return;
    const first = move((p) => handle.pull(p, at, rig));
    if (first.length === 0) return;
    // Stopped on the way: go on along each direction by itself, so that the dot slides along what stopped it.
    for (const axis of ['x', 'y', 'z'] as const) {
      const along = handle.dot.position.clone();
      along[axis] = at[axis];
      move((p) => handle.pull(p, along, rig));
    }
    stopped = first;
    show();
  });
  const release = () => {
    if (!held) return;
    held = null;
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
      return api.move((p) => handle.pull(p, new THREE.Vector3(x, y, z), rig));
    },
    preset: (name: string) => {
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
    /** How deep each forearm, hand, shin and foot is inside the rest of the body's real skin, now. */
    skin: () => skin.measure().map((h) => ({ ...h, cm: Number(h.cm.toFixed(1)) })),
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

  move(() => {});
  countSkin();
  const frame = () => {
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  };
  frame();
}
