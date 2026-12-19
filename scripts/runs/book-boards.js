// npm run play -- "?book" run=scripts/runs/book-boards.js size=1280x800
// The hard covers (bookBoards.ts): the book shut from low down and close on its spine, the cover opened by its corner
// (every six frames), and the book open at the stool from low down. scratch/shots/book_boards_*.jpg and book_cover_sheet.jpg.
const THREE = await import('/node_modules/.vite/deps/three.js');
go(3);
g.goTo(0);
go(1.5);
for (const view of ['reading', 'low', 'corner']) {
  g.view(view);
  await shot(`book_boards_shut_${view}`);
}
// Close on the spine: from the side, low.
window.view = null;
g.camera.position.set(-1.1, 0.35, 0.45);
g.camera.lookAt(0, 0.02, 0);
g.camera.updateMatrixWorld();
await shot('book_boards_spine');
g.view('low');
const onScreen = (x, y) => {
  const p = new THREE.Vector3(x, y, 0);
  g.book.localToWorld(p);
  p.project(g.camera);
  return [(p.x + 1) / 2, (1 - p.y) / 2];
};
const r = g.book.bounds.pages;
const el = g.renderer.domElement.getBoundingClientRect();
const ev = (type, [x, y]) => g.renderer.domElement.dispatchEvent(new PointerEvent(type, { clientX: el.left + x * el.width, clientY: el.top + y * el.height, pointerId: 5, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true }));
const a = onScreen(r.x + r.width - 0.04, r.y + 0.05), b = onScreen(r.x + 0.1, r.y + 0.3);
let k = 0;
ev('pointerdown', a);
for (let i = 1; i <= 60; i++) {
  ev('pointermove', [a[0] + (b[0] - a[0]) * i / 60, a[1] + (b[1] - a[1]) * i / 60]);
  go(1 / 60);
  if (i % 6 === 0) await shot(`book_cover_${String(k++).padStart(2, '0')}`);
}
ev('pointerup', b);
for (let i = 0; i < 6; i++) { go(0.15); await shot(`book_cover_${String(k++).padStart(2, '0')}`); }
await sheet('book_cover_', 6, 0.9);
g.goTo(3);
go(1.5);
g.view('low');
await shot('book_boards_open_low');
g.view('corner');
await shot('book_boards_open_corner');
return { page: g.book.page };
