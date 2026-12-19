// npm run play -- "?book&paper=0.5" run=scripts/runs/book-thick.js size=1280x800
// How thick the block of leaves looks at a thickness of paper: from low down and close on the corner, at rest, and with a
// page held half way over (to see that the leaves do not stand apart at the spine). scratch/shots/book_thick_<mm>_*.jpg.
const THREE = await import('/node_modules/.vite/deps/three.js');
const mm = new URLSearchParams(location.search).get('paper') ?? '0.5';
go(2);
g.goTo(3);
go(1);
for (const view of ['low', 'corner']) {
  g.view(view);
  await shot(`book_thick_${mm}_${view}`);
}
g.view('low');
const onScreen = (x, y) => {
  const p = new THREE.Vector3(x, y, 0);
  g.book.localToWorld(p);
  p.project(g.camera);
  return [(p.x + 1) / 2, (1 - p.y) / 2];
};
const r = g.book.bounds.pages;
const el = g.renderer.domElement.getBoundingClientRect();
const ev = (type, [x, y]) => g.renderer.domElement.dispatchEvent(new PointerEvent(type, { clientX: el.left + x * el.width, clientY: el.top + y * el.height, pointerId: 4, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true }));
const a = onScreen(r.x + r.width - 0.04, r.y + 0.05), b = onScreen(r.x + r.width * 0.5, r.y + 0.3);
ev('pointerdown', a);
for (let i = 1; i <= 30; i++) { ev('pointermove', [a[0] + (b[0] - a[0]) * i / 30, a[1] + (b[1] - a[1]) * i / 30]); go(1 / 60); }
go(1);
await shot(`book_thick_${mm}_held`);
ev('pointerup', b);
return { mm };
