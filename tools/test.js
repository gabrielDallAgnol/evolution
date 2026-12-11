/* node tools/test.js : the tests of tests.html, for machines that have Node. */
'use strict';
const path = require('path');
for (const f of ['data', 'sim', 'bots', 'tests']) require(path.join(__dirname, '..', 'src', f + '.js'));
const r = globalThis.EV.runTests((name, err, ms) => console.log((err ? 'FAIL ' : 'ok   ') + name + ' (' + ms + ' ms)' + (err ? '\n     ' + err.message : '')));
console.log(r.run + ' tests, ' + r.failed + ' failed');
process.exit(r.failed ? 1 : 0);
