// npm run play -- run=scripts/runs/skin-strain.js           How much the hero's skin is crushed or stretched while eating and drinking.
// (To compare with the weights as Blender made them: node scripts/skin/fit.mjs off, then "?fair&rawweights"; write to put the fitted back.)
// Every sixth frame the body is skinned on the CPU as it is drawn and each triangle compared with the bind pose
// (src/game/labs/skinStrain.ts). Counts are per bone, over what standing still already has. See docs/character-checks.md.
const { SkinStrain } = await import('/src/game/labs/skinStrain.ts');
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { key(code, true); go(1 / 60); key(code, false); };
const meter = new SkinStrain(SkinStrain.bodyOf(g.heroModel));
const report = { mesh: `${meter.mesh.name}, ${meter.triangles} triangles, ${meter.mesh.geometry.userData.weightsFitted ? 'fitted' : meter.mesh.geometry.userData.weightsTidied ? 'tidied' : 'raw'} weights` };
const base = {};
function run(name, frames, every = 6) {
  const peak = {};
  let most = { crushed: 0, stretched: 0, at: '' };
  for (let f = 0; f < frames && (f < 5 || g.task || name === 'standing'); f++) {
    go(1 / 60);
    if (f % every) continue;
    const s = meter.sample();
    if (s.crushed + s.stretched > most.crushed + most.stretched) most = { crushed: s.crushed, stretched: s.stretched, at: g.task ? `${g.task.action} ${g.task.phase} ${g.task.time.toFixed(2)}` : '' };
    for (const [b, v] of Object.entries(s.byBone)) {
      if (name === 'standing') base[b] = Math.max(base[b] ?? 0, v);
      peak[b] = Math.max(peak[b] ?? 0, v - (base[b] ?? 0));
    }
  }
  report[name] = { ...most, overStanding: Object.entries(peak).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([b, v]) => `${b} +${v}`).join(', ') };
}
g.teleport(-150, 0, 6); go(0.5); run('standing', 120);
const bush = [...g.forest.fruitBushes].sort((a, b) => Math.hypot(a.x + 150, a.z + 4) - Math.hypot(b.x + 150, b.z + 4))[0];
g.teleport(bush.x, 0, bush.z - 1.3); g.setCamera(Math.PI, 0.2, 4); go(0.3); key('KeyW', true); go(0.25); key('KeyW', false); go(0.4); tap('KeyE'); run('eating', 360);
g.teleport(-160.6, 0, 2.2); g.setCamera(Math.PI / 2, 0.2); key('KeyW', true); go(0.5); key('KeyW', false); go(0.33); tap('KeyE'); run('drinking', 330);
return report;
