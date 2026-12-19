// npm run play -- "?book" run=scripts/runs/book-turn.js size=1280x800
// The book lab (?book): the open book from each fixed view, and a page taken by its bottom outer corner and dragged over,
// filmed every few frames into one sheet. Shots in scratch/shots/: book_reading, book_low, book_corner, book_top,
// and book_turn_sheet.jpg. See docs/house-building.md, "The book in 3D".
const THREE = await import('/node_modules/.vite/deps/three.js');
// Let every page load and settle.
go(2);
g.goTo(3);
go(1.5);
for (const name of ['reading', 'low', 'corner', 'top']) {
  g.view(name);
  await shot(`book_${name}`);
}
g.view('reading');
// Where on screen a point of the book is: x across from the spine (a page is 1 wide), y up the page from its middle.
const onScreen = (x, y) => {
  const p = new THREE.Vector3(x, y, 0);
  g.book.localToWorld(p);
  p.project(g.camera);
  return [(p.x + 1) / 2, (1 - p.y) / 2];
};
// (The pages' rectangle in the book's own units: x from its left edge, y from its foot, y up.)
const rect = g.book.bounds.pages;
const corner = onScreen(rect.x + rect.width - 0.04, rect.y + 0.05);
const over = onScreen(rect.x + 0.1, rect.y + rect.height * 0.25);
let k = 0;
await g.drag(corner, over, 1.2, async (i) => {
  if (i % 6 === 0) await shot(`book_turn_${String(k++).padStart(2, '0')}`);
});
for (let i = 0; i < 6; i++) {
  go(0.12);
  await shot(`book_turn_${String(k++).padStart(2, '0')}`);
}
await sheet('book_turn_', 6, 0.9);
return { page: g.book.page, pageCount: g.book.pageCount, corner, over, bounds: g.book.bounds };
