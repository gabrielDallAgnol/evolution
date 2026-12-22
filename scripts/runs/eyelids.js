// npm run play -- "?fair&blind" run=scripts/runs/eyelids.js size=960x720        (pictures: about 6 s each with no graphics chip)
// npm run play -- "?fair&blind&shots=0" run=scripts/runs/eyelids.js size=160x100   (the numbers only, 15 s)
// The hero's eyelids (src/game/hero/eyelids.ts, docs/face.md). In numbers: how often he blinks standing and how long a
// blink is, at 60 and at 30 frames a second; whether he blinks when his look jumps; how long his eyes are shut from a
// blow and from a knock-down. In pictures, close up (0.42 m) from the front, three-quarters (s) and at play's distance
// (far): open, half and shut, on one sheet, scratch/shots/lids__sheet.jpg. `&skins=warm,deep`, `&fit=<outfit>`,
// `&lids=0,0.5,1`, `&views=f,s,o,far`; `&single` keeps each picture apart, whole.
// (Animals are about: in the long wait one may strike him, and his eyes are then shut longer, for the blow or the faint.)
const q = new URLSearchParams(location.search);
const list = (name, usual) => (q.get(name) ?? usual).split(',');
const bone = (name) => { let f = null; g.heroModel.traverse((o) => { if (!f && o.isBone && o.name.replace(/^mixamorig:?/, '') === name) f = o; }); return f; };
let mesh = null;
g.heroModel.traverse((o) => { if (!mesh && o.isSkinnedMesh && o.visible && o.geometry.attributes.uv) mesh = o; });
const shut = () => __APPEARANCE__.eyelids.shut;

// ----- Pictures -----
if (q.get('shots') !== '0') {
  g.animator.turnHead = () => {}; // (his head held still, for pictures alike)
  go(2);
  const base = await __APPEARANCE__.current();
  const h = bone('Head').getWorldPosition(g.heroModel.position.clone());
  const yaw = g.animator.lastYaw;
  const lids = list('lids', '0,0.5,1').map(Number);
  for (const skin of list('skins', 'warm,deep')) {
    await __APPEARANCE__.show({ ...base, skin, outfit: q.get('fit') ?? base.outfit });
    for (const v of list('views', 'f,s,far')) {
      const a = yaw + ({ s: 0.65, o: -0.65 }[v] ?? 0);
      const [far, up] = v === 'far' ? [3.2, 0.5] : [0.42, 0.08];
      window.view = [h.x + Math.sin(a) * far, h.y + up, h.z + Math.cos(a) * far, h.x, h.y + 0.07, h.z];
      for (const l of lids) {
        __APPEARANCE__.eyelids.pin(l);
        await shot(`lids_${skin}_${v}_${l}`);
      }
    }
  }
  if (!q.has('single')) await sheet('lids_', lids.length, 0.8);
  __APPEARANCE__.eyelids.pin(null);
  window.view = null;
  delete g.animator.turnHead;
  await __APPEARANCE__.show(base);
}

// ----- Numbers -----
const watch = (seconds, dt, each) => {
  const shuts = [];
  for (let i = 0; i < 600 && shut() > 0; i++) g.step(dt, false); // (not from the middle of a blink)
  let on = false, most = 0;
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    each?.(i * dt);
    g.step(dt, false);
    const v = shut();
    if (v > 0.02 && !on) { on = true; most = 0; shuts.push({ at: +(i * dt).toFixed(2) }); }
    most = Math.max(most, v);
    if (on && v <= 0.02) { on = false; const s = shuts.at(-1); s.for = +(i * dt - s.at).toFixed(2); s.most = +most.toFixed(2); }
  }
  return shuts;
};
const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code }));
const out = {};
go(1);
for (const fps of [60, 30]) {
  const b = watch(60, 1 / fps);
  out[`standing 60 s at ${fps}`] = { blinks: b.length, seconds: [Math.min(...b.map((s) => s.for ?? 9)), Math.max(...b.map((s) => s.for ?? 0))], least: Math.min(...b.map((s) => s.most ?? 1)) };
}
// The look jumping: how many of his looks to another side (over 0.35 rad in a frame) have a blink within a tenth of a second.
{
  const eyes = __APPEARANCE__.eyelids;
  const update = eyes.update;
  let last = null, looks = 0, met = 0, wait = 0;
  eyes.update = function (dt, lookYaw, hitTime, down) {
    update.call(this, dt, lookYaw, hitTime, down);
    const off = last === null ? 0 : Math.abs(Math.atan2(Math.sin(lookYaw - last), Math.cos(lookYaw - last)));
    if (off > 0.35) { looks++; wait = 7; }
    if (wait > 0 && --wait >= 0 && eyes.shut > 0) { met++; wait = 0; }
    last = lookYaw;
  };
  go(60);
  delete eyes.update;
  out['looks elsewhere in 60 s'] = { looks, withABlink: met };
}
// The view turned steadily for 30 s: his blinks must not beat time (the gaps between them, seconds).
{
  const b = watch(30, 1 / 60, (t) => { const v = g.view?.(); if (v) v.yaw += 1.2 / 60; else g.setCamera?.(t * 1.2, 0.3); });
  out['view turning, gaps'] = b.slice(1).map((s, i) => +(s.at - b[i].at).toFixed(2));
}
// A second blow while his eyes are shut from the first: they must not open between.
{
  const seen = [];
  g.combat.hurt(1);
  for (let i = 0; i < 40; i++) { if (i === 8) g.combat.hurt(1); g.step(1 / 60, false); seen.push(+shut().toFixed(2)); }
  out['two blows, eyes shut frame by frame'] = seen.join(' ');
  go(2);
}
// A blow and a knock-down, as the test keys give them.
for (const [name, code] of [['a blow', 'KeyH'], ['knocked down', 'KeyN']]) { out[name] = watch(3.5, 1 / 60, (t) => { if (t === 0) key('keydown', code); else key('keyup', code); }); go(2); }

return out;
