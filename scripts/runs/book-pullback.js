// npm run play -- "?book" run=scripts/runs/book-pullback.js size=1280x800      (and "?book&flex=0" to compare without)
// A page taken by its foot corner, dragged two thirds over, then pulled back to where it started, filmed every four frames
// from the low view. With bookFlex.ts the curl should come round to lead toward the hand on the way back, as it does when
// a page in the air is sent back with ←, instead of the turn running backwards. scratch/shots/book_back__sheet.jpg (book_back_noflex__sheet.jpg).
const THREE = await import('/node_modules/.vite/deps/three.js');
const off = new URLSearchParams(location.search).get('flex') === '0';
const name = off ? 'book_back_noflex_' : 'book_back_';
go(2);
g.goTo(3);
go(1);
g.view('low');
const onScreen = (x, y) => {
  const p = new THREE.Vector3(x, y, 0);
  g.book.localToWorld(p);
  p.project(g.camera);
  return [(p.x + 1) / 2, (1 - p.y) / 2];
};
const r = g.book.bounds.pages;
const corner = onScreen(r.x + r.width - 0.04, r.y + 0.05);
const far = onScreen(r.x + r.width * 0.25, r.y + 0.25);
const el = g.renderer.domElement.getBoundingClientRect();
const ev = (type, [x, y]) => g.renderer.domElement.dispatchEvent(new PointerEvent(type, { clientX: el.left + x * el.width, clientY: el.top + y * el.height, pointerId: 3, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true }));
const along = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
let n = 0;
ev('pointerdown', corner);
// Over, steadily, in 0.7 s; a breath; back, quickly, in 0.35 s; held there; let go.
for (let i = 1; i <= 42; i++) { ev('pointermove', along(corner, far, i / 42)); go(1 / 60); }
go(0.15);
for (let i = 1; i <= 21; i++) {
  ev('pointermove', along(far, corner, i / 21));
  go(1 / 60);
  if (i % 3 === 0) await shot(`${name}${String(n++).padStart(2, '0')}`);
}
for (let i = 0; i < 4; i++) { go(0.05); await shot(`${name}${String(n++).padStart(2, '0')}`); }
ev('pointerup', corner);
await sheet(name, 6, 0.9);
return { page: g.book.page };
