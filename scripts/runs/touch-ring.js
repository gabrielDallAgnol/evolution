// npm run play -- "?touch" run=scripts/runs/touch-ring.js size=390x844
// The touch ring: press Do, drag to Kneel, let go; a picture with the ring open, and whether he kneels.
document.getElementById('game-hud').style.display = ''; g.setScreen('playing'); await new Promise((r) => requestAnimationFrame(r));
const doBtn = document.querySelector('#touch-do');
const b = doBtn.getBoundingClientRect();
const x = b.left + b.width / 2, y = b.top + b.height / 2;
const ev = (type, cx, cy) => doBtn.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: cx, clientY: cy, bubbles: true }));
for (let i = 0; i < 20; i++) g.step(1 / 30);
ev('pointerdown', x, y);
const ring = document.querySelector('#touch-ring').getBoundingClientRect();
const none = (ev('pointermove', x + 5, y - 5), document.querySelector('.touch-ring-item.chosen')?.textContent ?? 'none');
ev('pointermove', x, y - 70); // up: Kneel
const dbg = { x, y, ring: [ring.left, ring.top], items: [...document.querySelectorAll('.touch-ring-item')].map((e) => { const r = e.getBoundingClientRect(); return `${e.textContent} ${Math.round(r.left + r.width / 2)},${Math.round(r.top + r.height / 2)}`; }) };
const chosen = document.querySelector('.touch-ring-item.chosen')?.textContent;
await new Promise((r) => requestAnimationFrame(r));
ev('pointerup', x, y - 70);
await new Promise((r) => requestAnimationFrame(r));
const states = []; const kneel = () => g.heroModel ? (() => { let h; g.heroModel.traverse((o) => { if (!h && o.isBone && /Hips$/.test(o.name)) h = o; }); return h.getWorldPosition(g.camera.position.clone()).y.toFixed(2); })() : '?';
for (let i = 0; i < 90; i++) { g.step(1 / 30); if (i % 30 === 29) states.push('hips ' + kneel()); }

return { none, chosen, hidden: document.querySelector('#touch-ring').classList.contains('hidden'), states };
