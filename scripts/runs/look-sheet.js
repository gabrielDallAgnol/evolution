// A contact sheet of one move that is not in the moves' index (a test move): `n` moments from his side and from three
// quarters in front, as scratch/shots/look_<move>_side__sheet.jpg and _front__sheet.jpg.
//   npm run play -- "?stage&move=genshin walk&dur=1.1" run=scripts/runs/look-sheet.js size=360x480
for (let i = 0; i < 300 && !window.__STAGE__; i++) await new Promise((r) => setTimeout(r, 100));
const S = window.__STAGE__;
const q = new URLSearchParams(location.search);
const n = +(q.get('n') ?? 8), name = q.get('move'), dur = +q.get('dur');
const tag = name.replace(/[^a-z0-9]+/gi, '_');
const made = [];
for (const [view, around] of [['side', Math.PI / 2], ['front', Math.PI / 5]]) {
  for (let i = 0; i < n; i++) {
    await S.look(name, (i / n) * dur, around);
    await shot(`look_${tag}_${view}_${i}`);
  }
  await sheet(`look_${tag}_${view}_`, n);
  made.push(`scratch/shots/look_${tag}_${view}__sheet.jpg`);
}
return made;
