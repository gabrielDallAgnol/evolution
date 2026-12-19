// The third part of reader.js: Esc closes it, and the game is not paused by that.
const r = g.features.reader;
window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
go(1 / 30);
window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape' }));
go(0.3);
return `after Esc: open ${r.isOpen}, screen ${g.screen ?? '?'}, pause screen shown ${!document.querySelector('#pause-screen').classList.contains('hidden')}`;
