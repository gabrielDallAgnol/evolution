// Sitting where there is a seat (src/game/hero/sitting.ts), checked without the game's walking: for seats of every
// height made, turned any way, and the hero coming from round them, (1) which seat is chosen and where on it, (2) a sit
// for its height blended from those baked, and (3) with his feet where `standSpot` puts them and the blended sit played
// to its end, how far his hips end from where they should be over the seat. Also the stand-up's start.
//   npm run play -- "?pose&body=hero_base" run=scripts/runs/seat-check.js
for (let i = 0; i < 100 && !window.__POSE__; i++) await new Promise((r) => setTimeout(r, 100));
const P = window.__POSE__;
const rig = P.rig;
const THREE = await import('/node_modules/.vite/deps/three.js');
const S = await import('/src/game/hero/sitting.ts');
const load = async (name) => (await fetch(`/assets/hero/moves/hero_base/${name.replace(/ /g, '_')}.json`)).json();
const sits = await Promise.all(S.SEAT_HEIGHTS.map(async (h) => ({ height: h, move: await load(S.sitMoveName(h)) })));
const stands = await Promise.all(S.SEAT_HEIGHTS.map(async (h) => ({ height: h, move: await load(S.standMoveName(h)) })));
// Where the hips are at the end of a move whose origin is at (x, z) turned by yaw, as the game would place him.
const hipsAt = (move, frame, spot) => {
  rig.putFrame(move.bones, frame);
  const local = rig.at('Hips');
  const [c, s] = [Math.cos(spot.yaw), Math.sin(spot.yaw)];
  return new THREE.Vector3(spot.x + local.x * c + local.z * s, local.y, spot.z - local.x * s + local.z * c);
};
const rows = [];
let worst = 0;
let luck = 7;
const chance = () => ((luck = (Math.imul(luck, 1664525) + 1013904223) >>> 0) / 4294967296);
for (const [plan, height, half] of [['stool', 0.433, { x: 0.34, z: 0.15 }], ['bench', 0.47, { x: 0.7, z: 0.15 }], ['cross_stool', 0.536, { x: 0.33, z: 0.2 }], ['stump', 0.34, { x: 0.2, z: 0.2 }]]) {
  for (let n = 0; n < 6; n++) {
    const seat = { plan, x: 3 * chance() - 1.5, z: 3 * chance() - 1.5, yaw: chance() * Math.PI * 2, height, half };
    const ang = chance() * Math.PI * 2;
    const far = 0.3 + chance() * 1.0;
    const hero = { x: seat.x + Math.sin(ang) * (far + 0.2), z: seat.z + Math.cos(ang) * (far + 0.2) };
    const choice = S.chooseSeat([seat], hero.x, hero.z);
    if (!choice) { rows.push(`${plan} ${Math.round(height * 100)} cm: not chosen from ${(Math.hypot(hero.x - seat.x, hero.z - seat.z) * 100).toFixed(0)} cm`); continue; }
    const sit = S.blendForHeight(sits, height, 'sit');
    const stand = S.blendForHeight(stands, height, 'stand');
    const spot = S.standSpot(choice, sit);
    const want = choice.hips.clone().setY(height + 0.095);
    const end = hipsAt(sit, sit.frames[sit.frames.length - 1], spot);
    const start = hipsAt(stand, stand.frames[0], spot);
    const off = end.distanceTo(want) * 100;
    const join = end.distanceTo(start) * 100;
    worst = Math.max(worst, off, join);
    rows.push(`${plan} ${Math.round(height * 100)} cm, from ${(choice.distance * 100).toFixed(0)} cm away: hips end ${off.toFixed(1)} cm from the seat's middle (${((end.y - want.y) * 100).toFixed(1)} up), stand-up starts ${join.toFixed(1)} cm from there`);
  }
}
return { worst: `${worst.toFixed(1)} cm`, rows };
