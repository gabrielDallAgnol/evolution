// npm run play -- "?fair" run=scripts/runs/reader.js screen=reader_store run=scripts/runs/reader-buy.js screen=reader_read
// The reader (docs/reader.md): its numbers from the start, a level gained, a book bought and read, a search.
// This first part opens it on the Store, with nothing gained yet, then gains a level.
const r = g.features.reader;
const key = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code })); go(1 / 60); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code })); go(1 / 60); };
const rows = [];
const say = (what) => rows.push(`${what}: level ${r.state.level}, ${r.into.have}/${r.into.want}, ${r.state.points} points, owns ${r.state.owned.join(' ')}${r.isOpen ? `, open on ${r.tab}` : ''}`);
go(1);
say('start');
rows.push(`buy before a level: ${r.buy('simple_furniture')}`);
r.gain(40, 'Made a stool', 'build:stool');
r.gain(40, 'Made a stool', 'build:stool');
r.gain(20, 'Ate red berries', 'ate:red berries');
r.gain(20, 'Ate red berries', 'ate:red berries');
r.gain(20, 'Ate blue berries', 'ate:blue berries');
say('after a stool twice and berries');
key('KeyR');
say('R pressed');
key('Digit2');
say('2 pressed');
rows.push(`search "I want to build a table": ${JSON.stringify(r.search('I want to build a table'))}`);
rows.push(`search "something to sit on": ${JSON.stringify(r.search('something to sit on'))}`);
rows.push(`search "a raft to cross the river": ${JSON.stringify(r.search('a raft to cross the river'))}`);
rows.push(`hero moves while open? ${(() => { const x = g.body.x; hold('KeyW', 0.5); return Math.abs(g.body.x - x) > 0.01 || Math.abs(g.body.vz) > 0.01; })()}`);
return rows;
