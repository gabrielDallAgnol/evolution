// npm run play -- "?trials&clips" run=scripts/motion/tryout.js   (and without &clips, to compare)
// Eating from a bush, lifting the log and putting it down, and drinking at the pool, each walked up to and done
// with E as a player would: filmed from the side of the working hand (scratch/shots/<tag>_<use>_sheet.jpg), and
// measured (src/game/labs/motionMeasure.ts), with how far the hand was from the thing when it took it.
const { MotionMeasure } = await import('/src/game/labs/motionMeasure.ts');
const q = new URLSearchParams(location.search);
const tag = q.has('clips') ? 'new' : 'old';
await g.clipsReady;
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { key(code, true); go(1 / 60); key(code, false); };
const V = g.camera.position.constructor;
const out = {};
const film = async (use, frames = 1200) => {
  let m = null, t = 0, n = 0, took = null;
  const seen = g.takes.length;
  for (let f = 0; f < frames && (f < 5 || g.task); f++) {
    go(1 / 60);
    if (g.task?.phase !== 'act') continue;
    m ??= new MotionMeasure(g.heroModel, g.task.hand);
    m.add(t);
    if (!took && g.task.contactDone) {
      const h = g.animator.handBone(g.task.hand).getWorldPosition(new V());
      // How far the hand is from where the recording alone has it: what was added to the recording to meet the thing.
      const rec = g.animator.torsoToWorld(g.animator.clipHand(g.task.hand, new V()), new V());
      took = `${(h.distanceTo(g.task.point) * 100).toFixed(0)} cm from the wrist to the point, drawn ${(h.distanceTo(rec) * 100).toFixed(0)} cm from the recording`;
    }
    if (Math.round(t * 60) % 12 === 0) {
      const b = g.body, w = g.task.toward, s = g.task.hand === 'left' ? 1 : -1;
      window.view = [b.x + s * 2.4 * w.y + 0.8 * w.x, 1.2, b.z - s * 2.4 * w.x + 0.8 * w.y, b.x + 0.2 * w.x, 0.7, b.z + 0.2 * w.y];
      await shot(`${tag}_${use}_${String(n++).padStart(2, '0')}`);
      window.view = null;
    }
    t += 1 / 60;
  }
  await sheet(`${tag}_${use}_`, 6, 0.8);
  const r = m?.report();
  out[use] = r ? `${r.seconds} s; hand ${r.pathCm} cm in ${r.pushes} pushes; joints ${r.turnedTotalDeg}°; starts apart ${Math.max(...r.spreadS)} s; ${took ?? 'never took'}; ${g.takes.slice(seen).map((x) => `${x.what} ${x.cm.toFixed(0)} cm ${x.ok ? 'ok' : 'MISSED'}`).join(', ')}` : 'did not begin';
};
// Eat: the bush nearest home.
const home = g.level.spawn;
const bush = [...g.forest.fruitBushes].sort((a, b) => Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z))[0];
g.teleport(bush.x, 0, bush.z - 1.3); g.setCamera(Math.PI, 0.2); go(0.33); key('KeyW', true); go(0.25); key('KeyW', false); go(0.42);
tap('KeyE'); await film('eat');
// Lift the log, then put it down.
const log = g.level.usables.find((u) => u.kind === 'carry' && u.label === 'log' && !u.taken);
if (log) {
  g.teleport(log.x - 0.1, 0, log.z + 1.2); g.setCamera(0, 0.2); go(0.5);
  tap('KeyE'); await film('lift');
  go(0.8); tap('KeyE'); await film('down');
} else out.lift = 'no log';
// Drink at the pool.
g.teleport(-160.6, 0, 2.2); g.setCamera(Math.PI / 2, 0.2); go(0.33); key('KeyW', true); go(0.5); key('KeyW', false); go(0.33);
tap('KeyE'); await film('drink');
const { useClipInfo } = await import('/src/game/hero/clipLibrary.ts');
out.clips = [...useClipInfo].map(([n, i]) => `${n}: takes at ${i.contact.toFixed(2)}, hand ${i.reach.toFixed(2)} m out, ${i.height.toFixed(2)} m up`);
return out;
