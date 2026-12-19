// A contact sheet of baked moves on his real body (the move stage): `n` moments of each, from his side and from three
// quarters in front, as scratch/shots/sheet_<move>_side.jpg and _front.jpg.
//   npm run play -- "?stage&moves=sit on his heels,stand up from his heels" run=scripts/runs/move-sheet.js size=360x480
for (let i = 0; i < 300 && !window.__STAGE__; i++) await new Promise((r) => setTimeout(r, 100));
const S = window.__STAGE__;
const q = new URLSearchParams(location.search);
const n = +(q.get('n') ?? 8);
const index = await (await fetch('/assets/hero/moves/hero_base/index.json', { cache: 'no-store' })).json();
const made = [];
for (const name of q.get('moves').split(',')) {
  const dur = index[name].duration;
  const tag = name.replace(/[^a-z0-9]+/gi, '_');
  for (const [view, around] of [['side', Math.PI / 2], ['front', Math.PI / 5]]) {
    for (let i = 0; i < n; i++) {
      await S.look(name, (i / (n - 1)) * dur, around);
      await shot(`sheet_${tag}_${view}_${i}`);
    }
    await sheet(`sheet_${tag}_${view}_`, n);
    made.push(`scratch/shots/sheet_${tag}_${view}__sheet.jpg`);
  }
}
return made;
