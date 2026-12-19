// npm run play -- "?lab=face" run=scripts/runs/face.js size=700x700
// Every drawn face on the hero, close up in the game's light: from the front, and from a three-quarter view.
// Two sheets, scratch/shots/face_front_sheet.jpg and face_side_sheet.jpg; the body's own painted face is first. See docs/face.md.
for (let i = 0; i < 100 && !window.__FACE__?.(); i++) go(0.1);
const face = window.__FACE__?.();
if (!face) return 'no face: public/assets/hero/face/<body>.json is missing, or the body is not the one it was made for';
face.blinking = false;
const head = g.heroModel.getObjectByName('mixamorigHead');
const names = ['painted', ...face.faces.filter((n) => n !== 'glance_slight')];
const still = { dt: 1, speed: 0, effort: 0, hurt: false, breath: 0, chewing: false, drinking: false, combat: false, lookSide: 0, idle: false };
const THREE = await import('/node_modules/.vite/deps/three.js').catch(() => null);
for (const [label, turn] of [['front', 0], ['side', 0.7]]) {
  for (const name of names) {
    face.enabled = name !== 'painted';
    face.pinned = { eyes: name === 'painted' ? null : name, mouth: name === 'painted' ? null : name };
    face.update(still);
    go(1 / 60);
    head.updateWorldMatrix(true, false);
    const e = head.matrixWorld.elements;
    // The head's forward (+Z) and up (+Y) in the world.
    const f = [e[8], e[9], e[10]], up = [e[4], e[5], e[6]];
    const nf = Math.hypot(f[0], f[2]); const fx = f[0] / nf, fz = f[2] / nf;
    const c = Math.cos(turn), s = Math.sin(turn);
    const dx = fx * c - fz * s, dz = fx * s + fz * c;
    const at = [e[12] + up[0] * 0.1, e[13] + up[1] * 0.1, e[14] + up[2] * 0.1];
    window.view = [at[0] + dx * 0.7, at[1] + 0.03, at[2] + dz * 0.7, at[0], at[1], at[2]];
    await shot(`face_${label}_${String(names.indexOf(name)).padStart(2, '0')}_${name}`);
  }
  await sheet(`face_${label}_`, 5, 1);
}
window.view = null;
face.enabled = true;
face.pinned = { eyes: null, mouth: null };
return { faces: names };
