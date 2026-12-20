// The contact sheets the owner chooses a grade from (docs/tooling-and-look-plan.md, prompt 8): six fixed views, each
// as it was (off) and with the three grades, at morning, noon and evening. One sheet for each hour:
// scratch/shots/grade_morning__sheet.jpg, grade_noon__sheet.jpg, grade_evening__sheet.jpg.
//   npm run play -- "?fair&quality=high&grade=plain" size=960x540 run=scripts/runs/grade-sheet.js
const P = g.features.picture;
const places = [
  ['cave', -175, -50, 0, 0.25, 5],
  ['falls', -173.5, -18, 0, 0.1, 6],
  ['pool', -170, -22, 1.35, 0.3, 5],
  ['home', -145, 0, 0, 0.3, 5],
  ['woods', -160, 34, 2.4, 0.3, 5],
  ['far', -150, 6, 0, 0.3, 5, [-128, 11, 26, -165, 2, -24]],
];
const looks = [['as it was', { grade: 'none', shade: false, bloom: false }], ['plain', { grade: 'plain', shade: true, bloom: true }], ['warm', { grade: 'warm', shade: true, bloom: true }], ['storybook', { grade: 'storybook', shade: true, bloom: true }]];
for (const [when, hour] of [['morning', 7], ['noon', 12], ['evening', 17.3]]) {
  g.daytime.running = false;
  g.daytime.hour = hour;
  let row = 0;
  for (const [name, x, z, yaw, up, far, eye] of places) {
    g.teleport(x, 0, z);
    g.setCamera(yaw, up, far);
    go(1.2);
    window.view = eye ?? null;
    let col = 0;
    for (const [label, set] of looks) {
      P.set(set);
      g.step(0, true);
      g.step(0, true);
      await shot(`grade_${when}_${row}${col} ${name}, ${label}`);
      col++;
    }
    row++;
  }
  window.view = null;
  await sheet(`grade_${when}_`, 4, 1);
}
return 'scratch/shots/grade_morning__sheet.jpg, grade_noon__sheet.jpg, grade_evening__sheet.jpg';
