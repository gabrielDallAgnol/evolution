/**
 * The stress stage: one interaction, tried from many places (docs/interaction-stress.md).
 *
 * The hero and one thing, alone on a bare floor. The thing is put at a height, turned some way; the hero is put
 * down somewhere round it; he is told to use it, as a player would with E, and the game's own code does the rest.
 * Every case is measured on his real skin while he acts, with the animation check's probes, and a picture is taken
 * from his working side at the moment he takes hold. Then the next case.
 *
 * One interaction looked at in one place says little: the lift was "fixed" several times on a log lying at the
 * hero's feet, square in front of him. This asks the same question of every place a player can stand, and of every
 * height a thing can be at, and gives a table: where it holds, where it breaks, and by how much.
 *
 * Run from a command: `npm run stress -- lift` (scripts/stress/run.js). The limits are the body's own
 * (bodyModel.ts); `LOOKS` below are not limits of the body but of what reads as a person, and are reported apart.
 */
import * as THREE from 'three';
import { BODY_LIMITS } from '../hero/bodyModel';
import { SkinStrain } from './skinStrain';
import { BodyProbe, JointProbe, LIMB_NAMES } from './verify';

/** What reads as a person, as far as it has been given a number. Past these a case is marked, not failed. */
export const LOOKS = {
  /** The trunk tipped further than this from upright, hips to neck, in degrees: he is folded over the thing. */
  trunkDeg: 60,
  /** The head lower than the hips by more than this, in metres. */
  headUnderHips: 0.02,
  /** A wrist's movement changing by more than this from one frame to the next, in centimetres: a jolt. */
  handJoltCm: 6,
  /** The hand drawn further than this from where a recorded movement alone has it, to meet the thing, in centimetres. */
  drawnCm: 12,
} as const;

export interface StressCase {
  name: string;
  /** How high the thing's middle is above the ground the hero stands on, in metres. */
  height: number;
  /** Where the hero starts, round the thing: 0° is in front of it (+z), 90° to its +x side; and how far off. */
  from: number;
  far: number;
  /** The thing turned this far about the upright, in degrees. */
  turn: number;
}

export interface StressRow {
  case: string;
  /** Which part of the use: taking it, or putting it down again. */
  part: string;
  /** It ended as it should: the thing in his arms or hand, or back on the ground. */
  done: boolean;
  seconds: number;
  insideCm: number;
  insideWhat: string;
  /** When it was deepest, and when he took hold, in seconds from when he began to act. */
  insideAt: number;
  takeAt: number;
  crushed: number;
  pastDeg: number;
  trunkDeg: number;
  headUnderHips: number;
  handJoltCm: number;
  drawnCm: number;
  missed: string[];
  /** What is wrong, in words: limits of the body broken, then what does not read as a person. */
  broken: string[];
  odd: string[];
}

/** What the stage needs of the game (the handle `window.__GAME__`). */
export interface StressGame {
  heroModel: THREE.Object3D | null;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  body: { x: number; y: number; z: number };
  level: { group: THREE.Group; usables: Array<{ kind: string; label: string; x: number; z: number; height: number; radius: number; object?: THREE.Object3D; taken?: boolean }> };
  task: { phase: string; action: string; hand: 'left' | 'right'; toward: THREE.Vector2; contactDone: boolean; time: number; clip: string | null } | null;
  carried: unknown;
  takes: Array<{ what: string; cm: number; ok: boolean }>;
  animator: { handBone(hand: 'left' | 'right'): THREE.Object3D | null; clipHand(hand: 'left' | 'right', out: THREE.Vector3): THREE.Vector3; torsoToWorld(v: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 } | null;
  teleport(x: number, y: number, z?: number): void;
  step(dt: number, draw?: boolean): void;
}

const LAYER = 7; // (the lab's: look.ts HERO_ONLY)

/** The hero as posed now, measured. */
class Judge {
  private body: BodyProbe;
  private skin: SkinStrain | null;
  private joints: JointProbe;
  private bones = new Map<string, THREE.Object3D>();
  private v = new THREE.Vector3();
  private w = new THREE.Vector3();

  constructor(private root: THREE.Object3D) {
    this.body = new BodyProbe(root);
    const mesh = SkinStrain.bodyOf(root);
    this.skin = mesh ? new SkinStrain(mesh) : null;
    this.joints = new JointProbe(root);
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.bones.set(o.name.replace(/^mixamorig:?/, ''), o);
    });
  }

  at(bone: string, out: THREE.Vector3): THREE.Vector3 {
    return this.bones.get(bone)!.getWorldPosition(out);
  }

  /** The cheap ones, every frame. */
  shape(row: StressRow): void {
    const hips = this.at('Hips', this.v);
    const neck = this.at('Neck', this.w).sub(hips);
    row.trunkDeg = Math.max(row.trunkDeg, THREE.MathUtils.radToDeg(Math.atan2(Math.hypot(neck.x, neck.z), neck.y)));
    row.headUnderHips = Math.max(row.headUnderHips, hips.y - this.at('Head', this.w).y);
  }

  /** The dear ones (the skin), every few frames. */
  skinAndLimbs(row: StressRow, seconds: number): void {
    this.root.updateMatrixWorld(true);
    this.body.update();
    for (let limb = 1; limb <= 4; limb++) {
      for (const i of this.body.limbSamples[limb]) {
        const cm = this.body.depth(this.body.vertex(i, this.v), limb) * 100;
        if (cm > row.insideCm) [row.insideCm, row.insideWhat, row.insideAt] = [cm, `${LIMB_NAMES[limb]} in ${this.body.lastBone}`, seconds];
      }
    }
    row.crushed = Math.max(row.crushed, this.skin?.sample().crushed ?? 0);
    this.joints.each((_, deg) => (row.pastDeg = Math.max(row.pastDeg, deg)));
  }
}

export interface StressHooks {
  /** Keep a picture of the stage as it is, from `eye` looking at `at`. */
  shot(name: string, eye: THREE.Vector3, at: THREE.Vector3): Promise<void>;
  /** Told as each case is done. */
  say?(text: string): void;
  /** A case to film all through, a picture every 0.15 s, and not just at the taking. */
  film?: string;
}

export class StressStage {
  private judge: Judge;
  private props: THREE.Object3D[] = [];
  private centre = new THREE.Vector3();
  private thing: StressGame['level']['usables'][number];

  constructor(
    private game: StressGame,
    private use: 'lift' | 'pick',
  ) {
    const thing = game.level.usables.find((u) => (use === 'lift' ? u.kind === 'carry' && u.label === 'log' : u.kind === 'item' && u.label === 'mushroom'));
    if (!thing?.object || !game.heroModel) throw new Error(`the stress stage wants the trial things (?trials) and the hero: no ${use === 'lift' ? 'log' : 'mushroom'}`);
    this.thing = thing;
    // Where the trial log lies is open, level ground.
    const log = game.level.usables.find((u) => u.label === 'log')!;
    this.centre.set(log.x, 0, log.z);
    this.judge = new Judge(game.heroModel);
    this.bare();
  }

  /** Nothing drawn but the hero, the thing, what it stands on and a floor: as the lab does it. */
  private bare(): void {
    const { scene, camera, heroModel, level } = this.game;
    scene.background = new THREE.Color(0x8f96a3);
    scene.fog = null;
    scene.traverse((o) => {
      if ((o as THREE.Light).isLight) o.layers.enable(LAYER);
    });
    heroModel!.traverse((o) => o.layers.enable(LAYER));
    // (The other trial things are neither drawn nor there to be used: from one side the hero went to read the notice.)
    for (const u of level.usables) {
      if (u === this.thing) continue;
      u.object?.traverse((o) => o.layers.disable(LAYER));
      u.taken = true;
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ color: 0x7d8593, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.copy(this.centre).setY(0.002);
    floor.receiveShadow = true;
    const grid = new THREE.GridHelper(14, 28, 0x596070, 0x6b7382);
    grid.position.copy(this.centre).setY(0.004);
    for (const o of [floor, grid]) {
      o.traverse((x) => x.layers.set(LAYER));
      scene.add(o);
    }
    camera.layers.set(LAYER);
  }

  /** Put the thing where the case has it, on a post if it is off the ground, and the hero where he starts. */
  private set(c: StressCase): void {
    const { level } = this.game;
    for (const p of this.props) p.removeFromParent();
    this.props = [];
    const object = this.thing.object!;
    const rest = this.use === 'lift' ? 0.11 : 0.09; // (how far its middle is over what it lies on)
    level.group.attach(object);
    object.position.set(this.centre.x, c.height, this.centre.z);
    object.rotation.set(0, THREE.MathUtils.degToRad(c.turn), 0);
    object.visible = true;
    object.traverse((o) => o.layers.enable(LAYER));
    Object.assign(this.thing, { x: this.centre.x, z: this.centre.z, height: c.height, taken: false });
    const top = c.height - rest;
    if (top > 0.02) {
      const wide = this.use === 'lift' ? 0.2 : 0.14;
      const post = new THREE.Mesh(new THREE.BoxGeometry(wide, top, wide), new THREE.MeshStandardMaterial({ color: 0x6b5a4a, roughness: 0.9 }));
      post.position.set(this.centre.x, top / 2, this.centre.z);
      post.castShadow = true;
      post.traverse((o) => o.layers.set(LAYER));
      level.group.add(post);
      this.props.push(post);
    }
    const a = THREE.MathUtils.degToRad(c.from);
    this.game.teleport(this.centre.x + Math.sin(a) * c.far, 0, this.centre.z + Math.cos(a) * c.far);
    for (let i = 0; i < 20; i++) this.game.step(1 / 60, false);
  }

  private tap(code: string): void {
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code }));
    this.game.step(1 / 60, false);
    window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code }));
  }

  /** Play one part of the use (E, and until it is over), measuring while he acts. */
  private async part(c: StressCase, part: string, hooks: StressHooks): Promise<StressRow> {
    const g = this.game;
    const row: StressRow = { case: c.name, part, done: false, seconds: 0, insideCm: 0, insideWhat: '', insideAt: 0, takeAt: 0, crushed: 0, pastDeg: 0, trunkDeg: 0, headUnderHips: 0, handJoltCm: 0, drawnCm: 0, missed: [], broken: [], odd: [] };
    const seen = g.takes.length;
    const wrists = { left: new THREE.Vector3(), right: new THREE.Vector3() };
    const steps = { left: -1, right: -1 };
    const now = new THREE.Vector3();
    const eye = new THREE.Vector3();
    const at = new THREE.Vector3();
    const view = () => {
      const w = g.task?.toward ?? new THREE.Vector2(0, 1);
      const s = g.task?.hand === 'left' ? 1 : -1;
      eye.set(g.body.x + s * 2.5 * w.y + 0.7 * w.x, g.body.y + 1.0, g.body.z - s * 2.5 * w.x + 0.7 * w.y);
      at.set(g.body.x + 0.25 * w.x, g.body.y + 0.6, g.body.z + 0.25 * w.y);
    };
    this.tap('KeyE');
    let acted = 0;
    let shown = false;
    const filming = hooks.film === c.name;
    for (let f = 0; f < 900 && (f < 5 || g.task); f++) {
      g.step(1 / 60, false);
      if (g.task?.phase !== 'act') continue;
      // The wrists' steps, and how much each step differs from the last: every frame.
      for (const hand of ['left', 'right'] as const) {
        g.animator!.handBone(hand)!.getWorldPosition(now);
        const step = acted ? now.distanceTo(wrists[hand]) * 100 : -1;
        if (steps[hand] >= 0 && step >= 0) row.handJoltCm = Math.max(row.handJoltCm, Math.abs(step - steps[hand]));
        steps[hand] = step;
        wrists[hand].copy(now);
      }
      this.judge.shape(row);
      if (acted % 3 === 0) this.judge.skinAndLimbs(row, acted / 60);
      if (g.task.contactDone && !shown) {
        shown = true;
        row.takeAt = acted / 60;
        const hand = g.animator!.handBone(g.task.hand)!.getWorldPosition(now);
        // (Only of a recorded movement: a computed reach is all drawing, by its nature.)
        if (g.task.clip) row.drawnCm = hand.distanceTo(g.animator!.torsoToWorld(g.animator!.clipHand(g.task.hand, at), at)) * 100;
        view();
        await hooks.shot(`${this.use}_${part}_${c.name}`, eye, at);
      }
      if (filming && acted % 9 === 0) {
        view();
        await hooks.shot(`film_${part}_${String(acted).padStart(3, '0')}`, eye, at);
      }
      acted++;
    }
    row.seconds = acted / 60;
    row.missed = g.takes.slice(seen).filter((t) => !t.ok).map((t) => `${t.what} (${t.cm.toFixed(0)} cm off)`);
    const held = this.use === 'lift' ? !!g.carried : !!this.thing.taken;
    row.done = acted > 0 && (part === 'down' ? !held : held);
    if (!row.done) row.broken.push(acted ? 'did not end as it should' : 'never began');
    if (row.insideCm > BODY_LIMITS.insideCm) row.broken.push(`${row.insideWhat} ${row.insideCm.toFixed(1)} cm at ${row.insideAt.toFixed(2)} s (takes at ${row.takeAt.toFixed(2)})`);
    if (row.crushed > BODY_LIMITS.skinCrushed) row.broken.push(`skin ${row.crushed}`);
    if (row.pastDeg > BODY_LIMITS.jointPastDeg) row.broken.push(`joint ${row.pastDeg.toFixed(0)}° past`);
    for (const m of row.missed) row.broken.push(`missed ${m}`);
    if (row.trunkDeg > LOOKS.trunkDeg) row.odd.push(`trunk ${row.trunkDeg.toFixed(0)}°`);
    if (row.headUnderHips > LOOKS.headUnderHips) row.odd.push(`head ${(row.headUnderHips * 100).toFixed(0)} cm under the hips`);
    if (row.handJoltCm > LOOKS.handJoltCm) row.odd.push(`hand jolts ${row.handJoltCm.toFixed(1)} cm`);
    if (row.drawnCm > LOOKS.drawnCm) row.odd.push(`hand drawn ${row.drawnCm.toFixed(0)} cm`);
    return row;
  }

  /** Every case in turn. A lift is followed by putting it down again, where he stands. */
  async run(cases: StressCase[], hooks: StressHooks): Promise<StressRow[]> {
    const rows: StressRow[] = [];
    for (const c of cases) {
      this.set(c);
      const take = await this.part(c, 'take', hooks);
      rows.push(take);
      if (this.use === 'lift' && this.game.carried) {
        for (let i = 0; i < 40; i++) this.game.step(1 / 60, false);
        rows.push(await this.part(c, 'down', hooks));
        for (let i = 0; i < 30; i++) this.game.step(1 / 60, false);
      }
      hooks.say?.(`${c.name}: ${rows.slice(take === rows[rows.length - 1] ? -1 : -2).map((r) => `${r.part} ${r.broken.length ? 'BROKEN' : r.odd.length ? 'odd' : 'ok'}`).join(', ')}`);
    }
    return rows;
  }
}

/** The cases a use is tried on unless told otherwise. */
export function casesFor(use: 'lift' | 'pick'): StressCase[] {
  const cases: StressCase[] = [];
  const heights = use === 'lift' ? [0.11, 0.3, 0.5, 0.75] : [0.09, 0.3, 0.5, 0.75, 1.0, 1.25, 1.5];
  const round = use === 'lift' ? [0, 90, 180, 270] : [0, 90];
  for (const height of heights) for (const from of round) cases.push({ name: `h${Math.round(height * 100)}_from${from}`, height, from, far: 1.2, turn: 0 });
  // The thing lying askew, and the hero already right at it.
  const low = heights[0];
  cases.push({ name: `h${Math.round(low * 100)}_askew`, height: low, from: 0, far: 1.2, turn: 40 });
  cases.push({ name: `h${Math.round(low * 100)}_close`, height: low, from: 20, far: 0.45, turn: 0 });
  return cases;
}

/** The rows as a table of words. */
export function stressTable(rows: StressRow[]): string[] {
  const pad = (s: string, n: number) => s.padEnd(n);
  const out = [`${pad('case', 16)}${pad('part', 6)}${pad('', 8)}${pad('inside', 8)}${pad('skin', 6)}${pad('trunk', 7)}${pad('jolt', 6)}${pad('drawn', 7)}what`];
  for (const r of rows) {
    const mark = r.broken.length ? 'BROKEN' : r.odd.length ? 'odd' : 'ok';
    out.push(`${pad(r.case, 16)}${pad(r.part, 6)}${pad(mark, 8)}${pad(r.insideCm.toFixed(1), 8)}${pad(String(r.crushed), 6)}${pad(`${r.trunkDeg.toFixed(0)}°`, 7)}${pad(r.handJoltCm.toFixed(1), 6)}${pad(r.drawnCm.toFixed(0), 7)}${[...r.broken, ...r.odd].join('; ')}`);
  }
  const bad = rows.filter((r) => r.broken.length).length;
  const odd = rows.filter((r) => !r.broken.length && r.odd.length).length;
  out.push(`${rows.length} parts: ${rows.length - bad - odd} ok, ${odd} odd, ${bad} broken.`);
  return out;
}
