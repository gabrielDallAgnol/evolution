// npm run stress -- lift            (or: pick)   One interaction from many places, on a bare stage: a table of where
// npm run stress -- lift film=h11_from0          it holds and where it breaks, a picture of every case at the moment
// npm run stress -- lift only=h11                he takes hold (scratch/shots/stress_<use>_take_sheet.jpg), and the
// rows in scratch/stress/<use>.json. `film=` also films one case all through; `only=` keeps the cases whose names
// begin so. Add clips to try the recorded uses. See src/game/labs/stress.ts and docs/interaction-stress.md.
const { StressStage, casesFor, stressTable } = await import('/src/game/labs/stress.ts');
await g.clipsReady;
const q = new URLSearchParams(location.search);
const use = q.get('stress') || 'lift';
const only = q.get('only');
const stage = new StressStage(g, use);
const cases = casesFor(use).filter((c) => !only || c.name.startsWith(only));
const said = [];
const rows = await stage.run(cases, {
  film: q.get('film') ?? undefined,
  say: (text) => said.push(text),
  shot: async (name, eye, at) => {
    g.camera.position.copy(eye);
    g.camera.lookAt(at);
    g.camera.updateMatrixWorld();
    g.renderer.render(g.scene, g.camera);
    window.taken[`stress_${name}`] = g.renderer.domElement.toDataURL('image/jpeg', 0.9);
  },
});
await sheet(`stress_${use}_take_`, 6, 0.82);
if (use === 'lift') await sheet(`stress_${use}_down_`, 6, 0.82);
if (q.get('film')) { await sheet('stress_film_take_', 6, 0.82); await sheet('stress_film_down_', 6, 0.82); }
saves[`scratch/stress/${use}${q.has('clips') ? '_clips' : ''}.json`] = JSON.stringify(rows, null, 1);
return stressTable(rows);
