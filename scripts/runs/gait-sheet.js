// His walk and run beneath the drawings of them (docs/gait-reference.md, "beside the drawings"):
// npm run play -- "?stage" run=scripts/runs/gait-sheet.js      -> scratch/gait/sheet_walk.png, sheet_run.png
// "&start=0.25" moves his first moment on by a quarter of the stride, to line his steps up with the drawing's.
for (let i = 0; i < 200 && !window.__STAGE__; i++) await new Promise((r) => setTimeout(r, 100));
const q = new URLSearchParams(location.search);
const out = [];
for (const name of (q.get('moves') ?? 'walk,run').split(',')) {
  saves[`scratch/gait/sheet_${name}.png`] = await window.__STAGE__.sheet(name, Number(q.get('start') ?? 0));
  out.push(`scratch/gait/sheet_${name}.png`);
}
return out;
