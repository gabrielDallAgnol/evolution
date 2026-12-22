// Standing with the log in his arms, 12 seconds: how far each part of him moves and turns by itself, and the log
// (docs/hero-moves.md, "Breath and weight"):  npm run play -- "?trials&blind" run=scripts/runs/log-sway.js size=160x100
// The log should go with his chest (it hung still in the air while his hips slid 5 cm under it), his palms no further
// from its ends than as he takes it (`palms`, cm), and nothing of him be quite still.
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const NAMES = ['Hips', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftHand', 'RightHand', 'LeftFoot'];
const parts = NAMES.map(bone);
const V = parts[0].position.constructor;
for (const h of [g.boars, g.rabbits, g.slimes]) if (h) h.update = () => {};
const log = g.level.usables.find((u) => u.label === 'log');
g.teleport(log.x - 0.25, 0, log.z - 1.5); go(0.4);
key('KeyE', true); go(0.03); key('KeyE', false);
for (let i = 0; i < 540 && !(log.taken && !g.task); i++) go(1 / 60);
if (!log.taken) return 'the log was not taken';
go(1.5);
const rows = [];
for (let i = 0; i < 720; i++) {
  go(1 / 60);
  g.heroModel.updateMatrixWorld(true);
  rows.push({ at: parts.map((p) => p.getWorldPosition(new V())), turn: parts.map((p) => p.quaternion.clone().normalize()), log: log.object.getWorldPosition(new V()) });
}
const range = (points) => { const [lo, hi] = [new V(1e9, 1e9, 1e9), new V(-1e9, -1e9, -1e9)]; for (const p of points) { lo.min(p); hi.max(p); } return (hi.distanceTo(lo) * 100).toFixed(1); };
const out = Object.fromEntries(NAMES.map((n, k) => [n, `moves ${range(rows.map((r) => r.at[k]))} cm, turns ${Math.max(...rows.map((r) => r.turn[k].angleTo(rows[0].turn[k]) * 57.3)).toFixed(1)}°`]));
out.log = `moves ${range(rows.map((r) => r.log))} cm`;
out.palms = +(window.__PALMS_OFF__(log.object) * 100).toFixed(1);
return out;
