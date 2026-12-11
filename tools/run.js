/* Runs years without a browser and prints what the valley did. Optional: the same checks run in tests.html.
     node tools/run.js <bot> [seeds=3] [firstSeed=1] [maxT]
     node tools/run.js all 5 */
'use strict';
const path = require('path');
for (const f of ['data', 'sim', 'bots']) require(path.join(__dirname, '..', 'src', f + '.js'));
const EV = globalThis.EV;
const f2 = v => (v || 0).toFixed(2), pad = (s, n) => String(s).padStart(n);
const [bot = 'taker', nSeeds = '3', first = '1', maxT] = process.argv.slice(2);
const bots = bot === 'all' ? Object.keys(EV.bots) : [bot];
for (const b of bots) {
  for (let s = +first; s < +first + +nSeeds; s++) {
    const t0 = Date.now(), r = EV.runYear(s, b, { maxT: maxT ? +maxT : undefined, skill: process.env.SKILL ? +process.env.SKILL : undefined });
    console.log(`\n== ${b} seed ${s}: ${r.why} at ${Math.round(r.t)}s, hp ${r.hp}, ${Date.now() - t0} ms`);
    console.log('    t  wild    F    S    V    L  pack   pF pups rush hung  rab deer meat  hp pouch');
    for (const q of r.rows) console.log(pad(q.t, 5), pad(q.wild, 5), f2(q.F), f2(q.S), f2(q.V), f2(q.L), pad(q.pack, 5), f2(q.pF), pad(q.pups, 4), pad(q.rush, 4), pad(q.hungry, 4), pad(q.rabbits, 4), pad(q.deer, 4), pad(q.meat, 4), pad(q.hp, 3), pad(q.pouch, 5));
    console.log('  tally', JSON.stringify(r.tally), 'knacks', r.knacks.join(','));
    if (process.env.NEWS) console.log(r.news.join('\n'));
  }
}
