// Strikes set side by side on the stage, on his real skin: how much each crushes or stretches his skin (triangles, and
// by which bones, over what his standing has), and how fast it moves (the right hand's top speed, the most any joint
// turns in a sixtieth of a second, the chest's whole turn, the time from the start to the blow's fastest moment).
// For another character's strikes beside his own: why they look deformed or fast on him.
//   npm run play -- "?stage&moves=genshin strike 1,genshin strike 2,genshin strike 3,combat strike 1,combat strike 2,combat strike 3" run=scripts/runs/strike-compare.js
for (let i = 0; i < 300 && !window.__STAGE__; i++) await new Promise((r) => setTimeout(r, 100));
const S = window.__STAGE__;
const { SkinStrain } = await import('/src/game/labs/skinStrain.ts');
const names = new URLSearchParams(location.search).get('moves').split(',');
const meter = new SkinStrain(S.skin());
await S.poseMove('idle upright', 0);
const stand = meter.sample();
const out = { standing: `${stand.crushed} crushed, ${stand.stretched} stretched, of ${meter.triangles}` };
const parts = ['Hips', 'Spine', 'Spine2', 'Head', 'LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg'].map((n) => S.bone(n));
for (const name of names) {
  const move = await (await fetch(`/assets/hero/moves/hero_base/${name.replace(/ /g, '_')}.json`, { cache: 'no-store' })).json();
  let most = { crushed: 0, stretched: 0, t: 0 }, peak = {}, last = null, lastQ = null, hand = { v: 0, t: 0 }, turn = { deg: 0, t: 0, bone: '' }, chest = 0, over550 = 0;
  const n = Math.round(move.duration * 60);
  for (let f = 0; f <= n; f++) {
    const t = f / 60;
    await S.poseMove(name, t);
    const s = meter.sample();
    if (s.crushed > 550) over550++;
    if (s.crushed + s.stretched > most.crushed + most.stretched) most = { crushed: s.crushed, stretched: s.stretched, t: +t.toFixed(2) };
    for (const [b, v] of Object.entries(s.byBone)) peak[b] = Math.max(peak[b] ?? 0, v - (stand.byBone[b] ?? 0));
    const p = parts[8].getWorldPosition(new (parts[8].position.constructor)());
    const q = parts.map((b) => b.getWorldQuaternion(new (b.quaternion.constructor)()));
    if (last) {
      const v = p.distanceTo(last) * 60;
      if (v > hand.v) hand = { v: +v.toFixed(1), t: +t.toFixed(2) };
      q.forEach((x, i) => { const d = (x.angleTo(lastQ[i]) * 180) / Math.PI; if (f > 2 && d > turn.deg) turn = { deg: +d.toFixed(0), t: +t.toFixed(2), bone: parts[i].name.replace('mixamorig', '') }; });
      chest += (q[2].angleTo(lastQ[2]) * 180) / Math.PI;
    }
    last = p; lastQ = q;
  }
  out[name] = {
    seconds: +move.duration.toFixed(2),
    'skin at its worst': `${most.crushed} crushed, ${most.stretched} stretched at ${most.t} s`,
    'frames over 550 crushed (the clay look)': `${over550} of ${n + 1}`,
    'by bone, over standing': Object.entries(peak).filter(([, v]) => v > 20).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([b, v]) => `${b.replace('mixamorig', '')} +${v}`).join(', '),
    'right hand, top speed (m/s)': `${hand.v} at ${hand.t} s`,
    'most a joint turns in 1/60 s (after the first two frames)': `${turn.deg}° ${turn.bone} at ${turn.t} s`,
    "chest's whole turn (deg)": Math.round(chest),
  };
}
return out;
