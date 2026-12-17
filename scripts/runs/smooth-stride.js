// A baked stride smoothed round its loop, and leaned forward, then baked again through the pose lab's rules:
// npm run play -- "?pose&move=run&lean=12&head=12&armOut=12&armScale=1.2&armBack=10&from=/assets/hero/moves/sources/run_generated.json" run=scripts/runs/smooth-stride.js
// (the run before the drawing's fit, from the generated one kept in public/assets/hero/moves/sources/: docs/gait-reference.md)
// The run is not yet made from real people (its reference is thin); this takes the jumps out of the one he has (the
// knee turned 37° in a frame) and gives it a runner's lean, split over the three bones of his back.
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const { smoothLoop } = await import('/src/game/gaitReference.ts');
const q = new URLSearchParams(location.search);
const name = q.get('move') ?? 'run';
const lean = (Number(q.get('lean') ?? 0) * Math.PI) / 180;
// (From `&from=`, a file served by the page, else the move as it is: run it from the same start each time, or what it
// does is done twice.)
const move = await (await fetch(q.get('from') ?? `/assets/hero/moves/${name}.json?${Date.now()}`)).json();
const frames = move.frames.map((f) => f.slice());
smoothLoop(frames, Number(q.get('sigma') ?? 1));
if (lean) {
  const V = (x, y, z) => ({ x, y, z });
  for (const bone of ['mixamorigSpine', 'mixamorigSpine1', 'mixamorigSpine2']) {
    const k = move.bones.indexOf(bone);
    const [s, c] = [Math.sin(lean / 6), Math.cos(lean / 6)];
    for (const f of frames) {
      // A turn about the bone's own x (forward is positive x for his back), after its own: q * (s, 0, 0, c).
      const [x, y, z, w] = f.slice(3 + k * 4, 7 + k * 4);
      f.splice(3 + k * 4, 4, w * s + x * c, y * c + z * s, z * c - y * s, w * c - x * s);
    }
  }
}
// Toward a drawing of it (scratch/gait/sheet_<name>.png): "&head=" degrees the neck turned back to keep his eyes ahead,
// "&armScale=" the arms' swing made so many times as large, "&armBack=" degrees it is put further back (poseRig restyle).
const style = { head: Number(q.get('head') ?? 0), armScale: Number(q.get('armScale') ?? 1), armBack: Number(q.get('armBack') ?? 0), armOut: Number(q.get('armOut') ?? 0) };
const b = P.bakeFrom(name, { bones: move.bones, frames, duration: move.duration, speed: move.speed, cap: move.cap ?? 0.8, skip: move.skip ?? ['balance'], style });
saves[`public/assets/hero/moves/${name}.json`] = JSON.stringify(b);
const c = b.check;
return `${name}: most ${Math.round(c.mostStress * 100)}% (${c.mostAt}), broken ${c.brokeIn}/${c.frames} ${JSON.stringify(c.byRule)} ${c.first}`;
