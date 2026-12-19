// npm run play -- "?lab" run=scripts/runs/hair.js size=600x600
// How the hair moves: the tips' offset (cm) and the turn of the locks, frame by frame, through a run, a stop,
// a quick turn and a bow; and pictures of the head from the side at the stop. See docs/hair.md.
for (let i = 0; i < 100 && !window.__HAIR__?.(); i++) go(0.1);
const hair = window.__HAIR__?.();
if (!hair) return 'no hair: public/assets/hero/hair/<body>.json is missing';
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const u = hair.u;
const peek = () => ({ cm: +(u.uHairSway.value.length() * 100).toFixed(2), twist: +u.uHairTwist.value.toFixed(3) });
const log = {};
const span = (name, seconds, each) => {
  let most = { cm: 0, twist: 0 };
  for (let f = 0; f < seconds * 60; f++) { go(1 / 60); each?.(f); const p = peek(); most = { cm: Math.max(most.cm, p.cm), twist: Math.max(most.twist, Math.abs(p.twist)) }; }
  log[name] = { most, end: peek() };
};
span('standing', 2);
key('KeyW', true); span('starting to run', 1.5); 
const head = g.heroModel.getObjectByName('mixamorigHead');
key('KeyW', false);
for (let f = 0; f < 24; f++) {
  go(1 / 60);
  if (f % 4 === 0) {
    head.updateWorldMatrix(true, false);
    const e = head.matrixWorld.elements;
    const side = [e[0], e[1], e[2]];
    window.view = [e[12] + side[0] * 0.8, e[13] + 0.05, e[14] + side[2] * 0.8, e[12], e[13] + 0.08, e[14]];
    await shot(`hair_stop_${String(f).padStart(2, '0')}`);
  }
}
window.view = null;
span('stopping', 1.6);
key('KeyD', true); span('turning', 0.5); key('KeyD', false); span('after the turn', 1.5);
log.locks = hair.locks;
await sheet('hair_stop_', 6, 1);
return log;
