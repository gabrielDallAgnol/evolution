/* One line per year, many years: the table that goes in docs/RUNS.md.
     node tools/table.js [bots=walker,keeper] [seeds=5] [firstSeed=1]
   Columns: how the year ended and when; wild wolves alive at the end of spring, summer, autumn and at the end;
   their mean Fear and Speed at first snow; the pack at first snow and its peak; bites taken; kills by spear and by dogs;
   where the wild wolves' meals came from (own kills, the man's leavings, their own dead, bites on the man). */
'use strict';
const path = require('path');
for (const f of ['data', 'sim', 'bots']) require(path.join(__dirname, '..', 'src', f + '.js'));
const EV = globalThis.EV;
const f2 = v => (v || 0).toFixed(2), pad = (s, n) => String(s).padStart(n);
const [botArg = 'walker,keeper', nSeeds = '5', first = '1'] = process.argv.slice(2);
const at = (rows, t) => { let best = rows[0]; for (const r of rows) if (r.t <= t) best = r; return best; };
console.log('bot      seed end    at  hp | wild 150 360 510 end |  F510 V510 S510 | pack510 peak born back lost | bit dodg kill dogk | own left kin bite fire');
for (const b of botArg.split(',')) {
  const acc = { n: 0, lived: 0, w510: 0, F: 0, V: 0, p510: 0, bit: 0 };
  for (let s = +first; s < +first + +nSeeds; s++) {
    const r = EV.runYear(s, b, { skill: process.env.SKILL ? +process.env.SKILL : undefined }), T = r.tally, M = T.meals;
    const a = at(r.rows, 150), c = at(r.rows, 360), d = at(r.rows, 510), e = r.rows[r.rows.length - 1];
    console.log(b.padEnd(8), pad(s, 4), r.why.padEnd(5), pad(Math.round(r.t), 4), pad(r.hp, 3), '|    ', pad(a.wild, 4), pad(c.wild, 3), pad(d.wild, 3), pad(e.wild, 3), '| ', f2(d.F), f2(d.V), f2(d.S), '|', pad(d.pack, 7), pad(T.peakPack, 4), pad(T.born, 4), pad(T.throwbacks, 4), pad(T.lostDogs, 4),
      '|', pad(T.bitten, 3), pad(T.dodged, 4), pad(T.kills, 4), pad(T.dogKills, 4), '|', pad(M.own, 3), pad(M.left, 4), pad(M.kin, 3), pad(M.bite, 4), pad(M.fire, 4));
    acc.n++; if (r.why !== 'died') acc.lived++; acc.w510 += d.wild; acc.F += d.F; acc.V += d.V; acc.p510 += d.pack; acc.bit += T.bitten;
  }
  console.log(`  ${b}: lived ${acc.lived}/${acc.n}, mean wild at first snow ${Math.round(acc.w510 / acc.n)}, mean Fear ${f2(acc.F / acc.n)}, Speed ${f2(acc.V / acc.n)}, pack ${Math.round(acc.p510 / acc.n)}, bites ${Math.round(acc.bit / acc.n)}`);
}
