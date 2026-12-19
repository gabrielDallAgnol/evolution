// npm run play -- "?create" run=scripts/runs/create-sheet.js size=600x600
// Every choice on the creation screen, on his real body in the game's light (docs/character-creation.md), as one
// contact sheet: scratch/shots/create_sheet.jpg. Rows, each labelled:
//   clothes     each outfit, whole, in the morning he wakes in and in the evening
//   hair        each colour, his head from three-quarters
//   eyes        each colour, his face from the front and from three-quarters
//   skin        each tone, his face from the front and three-quarters, and the whole of him in the evening
for (let i = 0; i < 600 && !window.__CREATE__?.ready; i++) await new Promise((r) => setTimeout(r, 100));
const c = window.__CREATE__;
if (!c) throw new Error('the creation screen did not come');
c.manual = true;
c.plain();
const p = c.palette;
const cells = [];
const take = async (row, label, setup) => {
  await setup();
  // (An outfit's textures come over the network: a few frames and a moment for them to be drawn with.)
  await new Promise((r) => setTimeout(r, 60));
  for (let i = 0; i < 4; i++) c.step(1 / 30);
  const img = new Image();
  img.src = document.querySelector('#create canvas').toDataURL('image/jpeg', 0.9);
  await img.decode();
  cells.push({ row, label, img });
};
const reset = { outfit: 'hero_start', hair: p.hair[0].name, eyes: p.eyes.colours[0].name, skin: p.skin.colours[0].name };
const whole = (turn) => { c.near(0); c.turn(turn); };
const face = (turn, near = 1) => { c.near(near); c.turn(turn); };

for (const outfit of ['hero_start', 'villager_a', 'villager_b'])
  for (const hour of ['morning', 'evening'])
    await take('clothes', `${outfit} ${hour}`, async () => { c.light(hour); await c.choose({ ...reset, outfit }); whole(0.45); });
c.light('morning');
for (const h of p.hair) await take('hair', h.name, async () => { await c.choose({ ...reset, hair: h.name }); face(0.75, 0.8); });
for (const e of p.eyes.colours) {
  await take('eyes', `${e.name} front`, async () => { await c.choose({ ...reset, eyes: e.name }); face(0); });
  await take('eyes', `${e.name} 3/4`, async () => face(0.6));
}
for (const s of p.skin.colours) {
  await take('skin', `${s.name} front`, async () => { c.light('morning'); await c.choose({ ...reset, skin: s.name }); face(0, 0.85); });
  await take('skin', `${s.name} 3/4`, async () => face(0.6, 0.85));
  await take('skin', `${s.name} evening`, async () => { c.light('evening'); whole(0.45); });
}
c.light('morning');
await c.choose(reset);

// One picture: a row of cells for each kind of choice, each cell named.
const W = 230;
const H = 230;
const COLS = 9;
const rows = [...new Set(cells.map((k) => k.row))];
const lines = rows.map((r) => Math.ceil(cells.filter((k) => k.row === r).length / COLS));
const sheet = document.createElement('canvas');
sheet.width = W * COLS + 90;
sheet.height = H * lines.reduce((a, b) => a + b, 0);
const g = sheet.getContext('2d');
g.fillStyle = '#f4efe6';
g.fillRect(0, 0, sheet.width, sheet.height);
let y = 0;
rows.forEach((r, i) => {
  g.fillStyle = '#3a2f27';
  g.font = '600 16px Georgia, serif';
  g.fillText(r, 10, y + 24);
  cells.filter((k) => k.row === r).forEach((k, j) => {
    const [x, yy] = [90 + (j % COLS) * W, y + Math.floor(j / COLS) * H];
    const s = Math.min(k.img.width, k.img.height);
    g.drawImage(k.img, (k.img.width - s) / 2, (k.img.height - s) / 2, s, s, x, yy, W, H);
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(x, yy + H - 20, W, 20);
    g.fillStyle = '#fff';
    g.font = '13px sans-serif';
    g.fillText(k.label, x + 6, yy + H - 6);
    g.strokeStyle = '#3a2f27';
    g.strokeRect(x, yy, W, H);
  });
  y += lines[i] * H;
});
window.shots.create_sheet = sheet.toDataURL('image/jpeg', 0.9);
return { cells: cells.length, look: c.look };
