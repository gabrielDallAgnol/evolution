import * as THREE from 'three';
import type { VerifyTarget } from '../labs/verify';

/**
 * How the hero moves over the ground: `?moves`. The same questions the movement check asks of the
 * creatures (creatureCheck.ts), asked of the hero in the game itself.
 *
 * Feet are measured on the skin of the soles, posed as it is drawn: points under each heel and each
 * ball, whatever the bones or the code say. A point holds the ground while it is down on it.
 */

export interface MoveRow {
  scenario: string;
  /** Furthest any point of a sole slid while it held the ground, in centimetres, and the seconds it did so between. */
  slide: number;
  when: string;
  /** The same for the middle one of all the times a foot was down: how good the ordinary step is. */
  usual: number;
  /** Deepest a sole went under the ground, in centimetres. */
  under: number;
  /** Hardest start, stop or turn, in m/s². */
  start: number;
  /** Top speed, m/s, and distance gone, m. */
  top: number;
  gone: number;
  /** Difference in distance gone at 30, 60 and 144 frames a second, in per cent. */
  rate: number | null;
}

/** A boot is long and rolls from heel to toe, so it may slide a little more than a rabbit's paw. */
export const MOVE_LIMITS = { slide: 8, usual: 4, under: 2.5, start: 45, rate: 8 };

interface Sole { mesh: THREE.SkinnedMesh; index: number; foot: 'left' | 'right'; part: 'heel' | 'ball' }

/** A few points under the heel and the ball of each foot: the lowest skin, in the pose the body is bound in. */
function soles(model: THREE.Object3D): Sole[] {
  const out: Sole[] = [];
  const at = new THREE.Vector3();
  let body: THREE.SkinnedMesh | null = null;
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || !m.visible || (m.material as THREE.Material).side === THREE.BackSide) return;
    if (!body || m.geometry.attributes.position.count > body.geometry.attributes.position.count) body = m;
  });
  if (!body) return out;
  const mesh = body as THREE.SkinnedMesh;
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  for (const foot of ['left', 'right'] as const) {
    const mine = new Set(mesh.skeleton.bones.flatMap((b, i) => (new RegExp(`${foot}(Foot|Toe)`, 'i').test(b.name) ? [i] : [])));
    const points: Array<{ i: number; y: number; z: number }> = [];
    for (let i = 0; i < position.count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (mine.has(skinIndex.getComponent(i, k))) w += skinWeight.getComponent(i, k);
      if (w < 0.9) continue;
      at.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix);
      points.push({ i, y: at.y, z: at.z });
    }
    if (!points.length) continue;
    const low = Math.min(...points.map((p) => p.y));
    const sole = points.filter((p) => p.y < low + 0.012);
    const [back, front] = [Math.min(...sole.map((p) => p.z)), Math.max(...sole.map((p) => p.z))];
    const pick = (part: 'heel' | 'ball', from: number, to: number) => {
      const some = sole.filter((p) => p.z >= back + (front - back) * from && p.z <= back + (front - back) * to).sort((p, q) => p.y - q.y).slice(0, 4);
      for (const p of some) out.push({ mesh, index: p.i, foot, part });
    };
    pick('heel', 0.05, 0.3);
    pick('ball', 0.62, 0.85);
  }
  return out;
}

const DOWN = 0.012;

export interface Frame { t: number; x: number; z: number; speed: number; feet: Record<string, { x: number; y: number; z: number }> }

/** Drive the game by its keys for a while and note where everything was. */
function record(game: VerifyTarget, points: Sole[], seconds: number, fps: number, lead: (frame: number, key: (code: string, down: boolean) => void) => void): Frame[] {
  const held = new Set<string>();
  const key = (code: string, down: boolean) => {
    if (down === held.has(code)) return;
    if (down) held.add(code);
    else held.delete(code);
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
  };
  const at = new THREE.Vector3();
  const out: Frame[] = [];
  let [x, z] = [game.body.x, game.body.z];
  for (let f = 0; f < seconds * fps; f++) {
    lead(f / fps, key);
    game.step(1 / fps, false);
    game.heroModel!.updateMatrixWorld(true);
    const feet: Frame['feet'] = {};
    const sums: Record<string, number> = {};
    for (const p of points) {
      p.mesh.skeleton.update();
      p.mesh.getVertexPosition(p.index, at).applyMatrix4(p.mesh.matrixWorld);
      const name = `${p.foot} ${p.part}`;
      const sum = (feet[name] ??= { x: 0, y: 0, z: 0 });
      sum.x += at.x;
      sum.y += at.y;
      sum.z += at.z;
      sums[name] = (sums[name] ?? 0) + 1;
    }
    for (const [name, n] of Object.entries(sums)) {
      feet[name].x /= n;
      feet[name].y = feet[name].y / n - game.body.y;
      feet[name].z /= n;
    }
    out.push({ t: f / fps, x: game.body.x, z: game.body.z, speed: Math.hypot(game.body.x - x, game.body.z - z) * fps, feet });
    [x, z] = [game.body.x, game.body.z];
  }
  for (const code of [...held]) key(code, false);
  return out;
}

const MOVES: Array<{ name: string; seconds: number; offFeet?: boolean; lead: (t: number, key: (code: string, down: boolean) => void, game: VerifyTarget) => void }> = [
  { name: 'standing', seconds: 3, lead: () => {} },
  { name: 'walking', seconds: 4, lead: (t, key) => key('KeyW', t < 3) },
  { name: 'running', seconds: 4, lead: (t, key) => (key('ShiftLeft', t < 2.6), key('KeyW', t < 2.6)) },
  { name: 'walk, run, walk', seconds: 4.5, lead: (t, key) => (key('KeyW', t < 4), key('ShiftLeft', t > 1.2 && t < 2.6)) },
  { name: 'running, about turn', seconds: 4, lead: (t, key) => (key('ShiftLeft', t < 3.2), key('KeyW', t < 1.4), key('KeyS', t >= 1.4 && t < 3.2)) },
  { name: 'walking in a circle', seconds: 4, lead: (t, key, game) => (game.setCamera(-Math.PI / 2 + t * 1.2, 0.2), key('KeyW', t < 3.6)) },
  { name: 'running in a circle', seconds: 4, lead: (t, key, game) => (game.setCamera(-Math.PI / 2 + t * 1.8, 0.2), key('ShiftLeft', t < 3.6), key('KeyW', t < 3.6)) },
  { name: 'turning on the spot', seconds: 2.5, lead: (t, key) => key('KeyS', t > 0.3 && t < 0.4) },
  { name: 'punching', seconds: 2.5, lead: (t, key) => key('KeyJ', t > 0.2 && t < 0.3) },
  { name: 'rolling', seconds: 2, offFeet: true, lead: (t, key) => key('Space', t > 0.2 && t < 0.3) },
];

export function measureMoves(game: VerifyTarget): { rows: MoveRow[]; frames: Record<string, Frame[]> } {
  const points = soles(game.heroModel!);
  if (points.length < 8) throw new Error('the soles could not be found');
  const frames: Record<string, Frame[]> = {};
  const play = (move: (typeof MOVES)[number], fps: number) => {
    game.teleport(game.level.spawn.x + 6, 0, -1.5);
    game.setCamera(-Math.PI / 2, 0.2);
    // Facing the way he will go, and settled.
    record(game, points, 0.3, 60, (t, key) => key('KeyW', t < 0.12));
    record(game, points, 1.5, 60, () => {});
    return record(game, points, move.seconds, fps, (t, key) => move.lead(t, key, game));
  };
  const rows = MOVES.map((move): MoveRow => {
    const runs = [30, 60, 144].map((fps) => play(move, fps));
    const log = (frames[move.name] = runs[1]);
    const gone = runs.map((run) => run.reduce((sum, f) => sum + f.speed * (run[1].t - run[0].t), 0));
    const slides: Array<{ far: number; from: number; to: number }> = [];
    let [under, start] = [0, 0];
    for (const name of Object.keys(log[0].feet)) {
      let from: { x: number; z: number; t: number } | null = null;
      let far = 0;
      for (const f of log) {
        const p = f.feet[name];
        under = Math.max(under, -p.y * 100);
        if (p.y < DOWN) {
          from ??= { x: p.x, z: p.z, t: f.t };
          far = Math.max(far, Math.hypot(p.x - from.x, p.z - from.z) * 100);
        } else if (from) {
          slides.push({ far, from: from.t, to: f.t });
          from = null;
          far = 0;
        }
      }
      if (from) slides.push({ far, from: from.t, to: log[log.length - 1].t });
    }
    log.forEach((f, i) => {
      if (i) start = Math.max(start, Math.abs(f.speed - log[i - 1].speed) * 60);
    });
    slides.sort((a, b) => a.far - b.far);
    const worst = move.offFeet ? undefined : slides[slides.length - 1];
    return {
      scenario: move.name,
      slide: worst?.far ?? 0,
      when: worst ? `${worst.from.toFixed(1)}-${worst.to.toFixed(1)}` : '',
      usual: move.offFeet ? 0 : (slides[slides.length >> 1]?.far ?? 0),
      under: move.offFeet ? 0 : under,
      start,
      top: Math.max(...log.map((f) => f.speed)),
      gone: gone[1],
      rate: gone[1] > 0.5 ? ((Math.max(...gone) - Math.min(...gone)) / gone[1]) * 100 : null,
    };
  });
  return { rows, frames };
}

export function showMoves(rows: MoveRow[], host: HTMLElement): void {
  const columns = [
    ['slide', 'Worst slide (cm)', 1],
    ['usual', 'Usual slide (cm)', 1],
    ['under', 'Into the ground (cm)', 1],
    ['start', 'Hardest start or stop (m/s²)', 0],
    ['rate', 'Frame rate changes distance (%)', 1],
  ] as const;
  const wrong = (r: MoveRow) => columns.some(([c]) => (r[c] ?? 0) > MOVE_LIMITS[c]);
  const panel = document.createElement('div');
  panel.id = 'verify-report';
  panel.innerHTML = `<h2>How the hero moves: ${rows.filter(wrong).length} of ${rows.length} have something wrong</h2>
    <p>Measured on the skin of his soles. A foot that is down should stay where it is.</p>
    <table><thead><tr><th>Move</th>${columns.map(([c, title]) => `<th>${title}, at most ${MOVE_LIMITS[c]}</th>`).join('')}<th>Worst slide at (s)</th><th>Top speed (m/s)</th></tr></thead>
    <tbody>${rows.map((r) => `<tr class="${wrong(r) ? 'bad' : 'ok'}"><td>${r.scenario}</td>${columns.map(([c, , n]) => `<td>${r[c] === null ? '' : r[c]!.toFixed(n) + (r[c]! > MOVE_LIMITS[c] ? ' !' : '')}</td>`).join('')}<td>${r.when}</td><td>${r.top.toFixed(1)}</td></tr>`).join('')}</tbody></table>`;
  host.appendChild(panel);
}
