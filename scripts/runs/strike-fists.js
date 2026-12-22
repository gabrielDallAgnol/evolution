// His bare fists at an animal, three blows: at each blow how far the striking hand is from the point on it (cm), how
// far down he is (his head's height beside standing, cm) and the hand's top speed on its way (cm a frame), and with
// &pics each blow from the side as a contact sheet, to look for a back bent double.
//   npm run play -- "?fair&blind" run=scripts/runs/strike-fists.js size=160x100          (&at=rabbit for the rabbit, &path the hand's speed frame by frame)
//   npm run play -- "?fair&blind&pics" run=scripts/runs/strike-fists.js size=480x360
const q = new URLSearchParams(location.search);
const V = g.camera.position.constructor;
const key = (code, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code, key: code }));
const fr = () => go(1 / 60);
const wait = (s) => { for (let i = 0; i < s * 60; i++) fr(); };
const bone = (n) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === n) f = o; }); return f; };
const [head, left, right] = ['Head', 'LeftHand', 'RightHand'].map(bone);
wait(1);
const one = (q.get('at') === 'rabbit' ? g.rabbits : g.slimes).list[0];
const up = q.get('at') === 'rabbit' ? 0.9 : 1.3;
const keep = { x: one.body.x, z: one.body.z };
const standing = head.getWorldPosition(new V()).y - g.controller.pos.y;
g.teleport(keep.x, g.body.y, keep.z - one.body.radius - 0.7);
g.setCamera(Math.PI, 0.2, 4);
key('KeyW', true); wait(0.05); key('KeyW', false); wait(0.4);
const out = [];
const was = new V(), now = new V();
for (let n = 0; n < 3; n++) {
  // The animal is put back where it stood, so each blow is asked the same thing.
  Object.assign(one.body, { x: keep.x, z: keep.z, vx: 0, vz: 0 });
  key('KeyJ', true); fr(); key('KeyJ', false);
  const c = g.controller;
  const path = [];
  let top = 0, from = 0, told = false;
  for (let i = 0; i < 90; i++) {
    const hand = c.comboStep === 1 ? left : right;
    g.heroModel.updateMatrixWorld(true);
    hand.getWorldPosition(now);
    if (i) path.push(`${c.time.toFixed(2)}:${(now.distanceTo(was) * 100).toFixed(0)}`);
    if (i) top = Math.max(top, now.distanceTo(was) * 100);
    was.copy(now);
    if (c.state === 'attack' && !told && c.time >= 0.42) {
      told = true;
      const point = new V(one.body.x, one.object.position.y + one.body.radius * up, one.body.z);
      out.push(`strike ${c.comboStep + 1}: hand ${(now.distanceTo(point) * 100).toFixed(0)} cm from the middle of its top (${((now.y - point.y) * 100).toFixed(0)} up), head ${((standing - (head.getWorldPosition(new V()).y - g.controller.pos.y)) * 100).toFixed(0)} cm down, hand's top speed ${top.toFixed(0)} cm a frame, ${one.act ?? ''}`);
      if (q.has('pics')) { const y = c.yaw; window.view = [g.body.x - Math.cos(y) * 2.4 + Math.sin(y) * 0.4, 1.1, g.body.z + Math.sin(y) * 2.4 + Math.cos(y) * 0.4, g.body.x + Math.sin(y) * 0.4, 0.7, g.body.z + Math.cos(y) * 0.4]; await shot(`fists_${n + 1}`); }
    }
    if (told && c.time > 0.95) break;
    fr();
  }
  if (q.has('path')) out.push(path.join(' '));
}
if (q.has('pics')) await sheet('fists_', 3, 1);
return out;
