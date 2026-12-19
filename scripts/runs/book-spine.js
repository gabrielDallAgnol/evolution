// npm run play -- "?book" run=scripts/runs/book-spine.js size=1280x800
// The spine and boards close up, from the foot of the book: shut, opening, and lying open at the stool, where the spine
// should lie between the boards under the gutter, with the thickness of leather. scratch/shots/book_spine_*.jpg.
go(3);
const foot = (name) => {
  window.view = null;
  g.camera.position.set(0.05, 0.22, 1.25);
  g.camera.lookAt(0, 0.0, 0.62);
  g.camera.updateMatrixWorld();
  return shot(`book_spine_${name}`);
};
g.goTo(0);
go(1.5);
await foot('shut');
g.goTo(1, true);
go(0.45);
await foot('opening');
g.goTo(3);
go(1.5);
await foot('open');
g.view('low');
await shot('book_spine_open_low');
g.view('corner');
await shot('book_spine_open_corner');
// The inside of the front board, from above, with the book open at its first page.
g.goTo(1);
go(1.5);
g.view('top');
await shot('book_spine_inside');
return { page: g.book.page };
