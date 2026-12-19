// The second part of reader.js: buys Simple Furniture and opens it on its second page; then Esc closes it.
const r = g.features.reader;
const rows = [];
document.querySelector('#reader [data-buy="simple_furniture"]')?.click();
rows.push(`after clicking Buy: ${r.state.points} points, owns ${r.state.owned.join(' ')}`);
document.querySelector('#reader [data-tab="library"]').click();
document.querySelector('#reader [data-read="simple_furniture"]').click();
window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight' }));
go(1 / 30);
window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight', key: 'ArrowRight' }));
go(0.2);
rows.push(`open on ${r.tab}; saved: ${localStorage.getItem('spire.reader.v1')?.slice(0, 160)}`);
return rows;
