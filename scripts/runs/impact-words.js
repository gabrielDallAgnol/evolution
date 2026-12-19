// npm run play -- "?fair" run=scripts/runs/impact-words.js size=1280x720
// The impact words (docs/impact-words.md): every kind once over the nearest tree, from the test key, and the pop and
// fall of THUD and of a crit, frame by frame. `?katakana` first: the same in katakana.
// Shots in scratch/shots/: words_key (from the test key), words_kinds__sheet.jpg, words_thud__sheet.jpg, words_crit__sheet.jpg.
// play's own shot() takes the 3D canvas only, so here each picture is the 3D with the words' canvas laid over it.
const words = g.features.impactWords;
const over = document.querySelector('canvas.impact-words');
const grab = (name) => {
  g.step(1 / 60);
  const gl = g.renderer.domElement;
  const c = document.createElement('canvas');
  c.width = gl.width;
  c.height = gl.height;
  const x = c.getContext('2d');
  x.drawImage(gl, 0, 0);
  x.drawImage(over, 0, 0, c.width, c.height);
  shots[name] = taken[name] = c.toDataURL('image/jpeg', 0.9);
};
go(2);
// The test key: a word over the nearest tree or creature, as the player would see it.
hold('KeyI', 1 / 60);
go(0.25);
grab('words_key');
const byKey = words.count;
words.clear();
go(0.5);
// Put the word in front of the camera, 5 m ahead and a little down, so the films do not depend on the woods.
const THREE = await import('/node_modules/.vite/deps/three.js');
const ahead = () => {
  const d = new THREE.Vector3();
  g.camera.getWorldDirection(d);
  return g.camera.position.clone().addScaledVector(d, 5).add(new THREE.Vector3(0, -0.3, 0));
};
// Every kind once, settled (0.25 s after the hit), at the same place before the camera.
const kinds = ['strike', 'heavy', 'block', 'crit', 'break', 'growl'];
kinds.forEach((kind, i) => {
  words.clear();
  words.show(null, ahead(), kind);
  go(0.25);
  grab(`words_kinds_${i}_${kind}`);
});
await sheet('words_kinds_', 3, 0.7);
const times = [0.017, 0.033, 0.05, 0.083, 0.117, 0.15, 0.25, 0.5, 0.75, 0.85, 0.95];
for (const [kind, word, prefix] of [['heavy', 'THUD', 'words_thud_'], ['crit', null, 'words_crit_']]) {
  words.clear();
  words.show(word, ahead(), kind);
  // The word is shown, then each grab steps one frame: so a picture is `frames` sixtieths of a second after the hit.
  let frames = 0;
  for (const want of times) {
    const f = Math.max(1, Math.round(want * 60));
    while (frames + 1 < f) { g.step(1 / 60); frames++; }
    grab(`${prefix}${String(Math.round((f / 60) * 1000)).padStart(4, '0')}ms`);
    frames++;
  }
  await sheet(prefix, 4, 0.7);
}
return { byKey, katakana: words.katakana, next: kinds.map((k) => words.wordFor(k)) };
