// npm run fit:lift   (npm run play -- "?trials&clips" run=scripts/fit/lift.js)
// Fits the recorded lift to the hero's own body (src/game/hero/clipFit.ts, docs/clip-workshop.md) and keeps the result in
// public/assets/hero/clips/lift.json, which the game plays in place of the recording under ?clips. Prints the fit
// and its report: the worst of each measure over the fitted clip, beside the recording as it was.
const { LiftFitter, fittedFile } = await import('/src/game/hero/clipFit.ts');
const { useClipInfo } = await import('/src/game/hero/clipLibrary.ts');
await g.clipsReady;
// (On open, level ground, standing still.)
g.teleport(g.level.spawn.x + 28, 0, -1.5); go(0.5);
// Which recording to fit: the squat, unless told otherwise (window.fitBase = 'lift_kneel' is the lift from one knee).
const from = window.fitBase ?? 'lift';
const info = useClipInfo.get(from);
const base = g.animator.clipNamed(from);
const GROUND = 0.11; // the middle of a log lying on the ground
const fitter = new LiftFitter(g.heroModel, base, { groundHeight: GROUND, contact: info.contact * info.seconds });
const said = [];
const t0 = performance.now();
// Two postures to start from, both standing right at the thing, knees over it and arms down outside them, as a child
// takes something up: flat on the feet, and a little on the balls of them.
const starts = window.fitStart ? [window.fitStart] : [
  { squat: 1, lean: 0, ahead: 0.26, bow: 0.05, swivel: 0.3, drop: 0.1, back: 0.08, pitch: 0, collar: 0.1, knees: 0.2, heels: 0 },
  { squat: 0.8, lean: 0, ahead: 0.28, bow: 0.05, swivel: 0.3, drop: 0.2, back: 0.05, pitch: 0, collar: 0.1, knees: 0.2, heels: 0.35 },
];
const { fit, cost } = window.fitOnly ? { fit: starts[0], cost: fitter.cost(starts[0]) } : fitter.search(starts, (text) => said.push(text));
const fitted = fitter.bake(fit, cost, 'lift');
// A film of the fitted clip from the side, the trial log moved as the clip has it (scratch/shots/fit_lift__sheet.jpg).
{
  const V = g.camera.position.constructor;
  const log = g.level.usables.find((u) => u.kind === 'carry' && u.label === 'log' && !u.taken)?.object;
  const root = g.heroModel;
  root.updateMatrixWorld(true);
  const origin = root.getWorldPosition(new V());
  const turn = root.getWorldQuaternion(new g.camera.quaternion.constructor());
  const world = (v) => v.clone().applyQuaternion(turn).add(origin);
  const frames = 18;
  for (let k = 0; k < frames; k++) {
    const t = (k / (frames - 1)) * fitted.clip.duration;
    fitter.pose(t, fit);
    if (log) {
      log.position.copy(log.parent.worldToLocal(world(fitter.thingAt(t, fit).at)));
      log.quaternion.copy(turn);
      log.updateMatrixWorld(true);
    }
    const eye = world(new V(window.fitFront ? 1.2 : -2.6, 0.9, window.fitFront ? 2.4 : 0.9));
    const look = world(new V(0, 0.55, 0.25));
    g.camera.position.copy(eye);
    g.camera.lookAt(look);
    g.camera.updateMatrixWorld();
    g.renderer.render(g.scene, g.camera);
    window.shots[`fit_lift_${String(k).padStart(2, '0')}`] = window.taken[`fit_lift_${String(k).padStart(2, '0')}`] = g.renderer.domElement.toDataURL('image/jpeg', 0.9);
  }
  await sheet('fit_lift_', 6, 0.7);
}
fitter.dispose();
saves['public/assets/hero/clips/lift.json'] = JSON.stringify(fittedFile(fitted, GROUND, new Date().toISOString().slice(0, 10)));
const r = fitted.report;
return [
  ...said,
  `recording: ${from}`,
  `searched ${r.tried} fits in ${((performance.now() - t0) / 1000).toFixed(0)} s`,
  `fit: squat ${fit.squat.toFixed(2)} of the recording's, back ${(fit.lean * 57.3).toFixed(0)}° more, thing ${fit.ahead.toFixed(2)} m ahead, hands bow ${(fit.bow * 100).toFixed(0)} cm out, elbows ${(fit.swivel * 57.3).toFixed(0)}° out; hips ${(fit.drop * 100).toFixed(0)} cm lower and ${(fit.back * 100).toFixed(0)} cm back, trunk tipped ${(fit.pitch * 57.3).toFixed(0)}°, collar ${(fit.collar * 57.3).toFixed(0)}°, knees ${(fit.knees * 57.3).toFixed(0)}° out, heels ${fit.heels.toFixed(2)} up`,
  `fitted:    inside ${r.insideCm.toFixed(1)} cm (${r.insideWhat || 'nothing'}, at ${r.insideAt.toFixed(2)} s); skin ${r.crushed} crushed at ${r.crushedAt.toFixed(2)} s; joints ${r.pastDeg.toFixed(0)}° past; wrists ${r.shortCm.toFixed(1)} cm short; trunk ${r.trunkDeg.toFixed(0)}° at its flattest`,
  `  crushed skin: ${r.crushedWhere}`,
  `recording: inside ${r.before.insideCm.toFixed(1)} cm (${r.before.insideWhat || 'nothing'}); skin ${r.before.crushed} crushed; joints ${r.before.pastDeg.toFixed(0)}° past`,
  `hand: ${r.handStepCm.toFixed(1)} cm a frame at most, its greatest change ${r.handJoltCm.toFixed(1)} cm`,
];
