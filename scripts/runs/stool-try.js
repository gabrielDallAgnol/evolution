// Sitting on the stool and standing up in the game, by its try key (G): filmed from his side, and the largest jump of
// a joint from one frame to the next (hips, head, hands, feet), where a join between the two moves would show.
//   npm run play -- "?fair" run=scripts/runs/stool-try.js size=640x640
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const parts = ['Hips', 'Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'].map((n) => [n, bone(n)]);
const V = (o) => o.getWorldPosition(new (o.position.constructor)());
const press = () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG', key: 'g' })); };
go(1);
const side = () => g.setCamera(g.heroYaw + Math.PI / 2, 0.05, 3.4, 0.7);
let last = parts.map(([, b]) => V(b));
let worst = { cm: 0, part: '', t: 0 };
let t = 0;
const step = (seconds, shots, tag) => {
  const frames = Math.round(seconds * 60);
  const every = shots ? Math.floor(frames / shots) : Infinity;
  const pics = [];
  for (let i = 0; i < frames; i++) {
    go(1 / 60);
    t += 1 / 60;
    const now = parts.map(([, b]) => V(b));
    now.forEach((p, k) => { const cm = p.distanceTo(last[k]) * 100; if (cm > worst.cm) worst = { cm: +cm.toFixed(1), part: parts[k][0], t: +t.toFixed(2) }; });
    last = now;
    if (i % every === every - 1) pics.push(i);
  }
  return pics;
};
side();
await shot('stooltry_0');
press();
for (let i = 1; i <= 6; i++) { step(0.45, 0, ''); side(); await shot(`stooltry_${i}`); }
const sitWorst = { ...worst };
step(1, 0, '');
press();
for (let i = 7; i <= 14; i++) { step(0.6, 0, ''); side(); await shot(`stooltry_${String(i).padStart(2, '0')}`); }
await sheet('stooltry_', 8);
return { whileSitting: sitWorst, overall: worst, note: 'cm a joint moved in one frame at 60 a second; walking moves the hips about 2' };
