/* One line per year, many years: the table that goes in docs/RUNS.md.
     node tools/table.js [bots=walker,keeper] [seeds=5] [firstSeed=1]
     IMMORTAL=1 keeps the hand alive, to see what a habit does to the wolves over a whole year. SKILL=0.7 is how often it reads a lunge.
   Columns: how the year ended and when; wild wolves alive at the end of spring, summer, autumn and at the end;
   their mean Fear at 180 s, and Fear, Speed and Size at first snow; the pack at first snow and its peak; pups born, turned back, dogs lost;
   bites taken, lunges dodged, kills by spear and by dogs; meat burnt; and how the wild wolves born this year were raised
   (their parents' meals: own prey, the man's leavings, their own dead, bites on the man). */
'use strict';
const path = require('path');
for (const f of ['data', 'sim', 'bots']) require(path.join(__dirname, '..', 'src', f + '.js'));
const EV = globalThis.EV;
const f2 = v => (v || 0).toFixed(2), pad = (s, n) => String(s).padStart(n);
const [botArg = 'walker,keeper', nSeeds = '5', first = '1'] = process.argv.slice(2);
const at = (rows, t) => { let best = rows[0]; for (const r of rows) if (r.t <= t) best = r; return best; };
const opts = () => ({ skill: process.env.SKILL ? +process.env.SKILL : undefined, immortal: !!process.env.IMMORTAL });
console.log('bot      seed end    at  hp | wild 150 360 510 end | F180 F510 V510 S510 | pack510 peak born back lost | bit dodg kill dogk prey | burnt | raised: own left kin bite');
for (const b of botArg.split(',')) {
  const acc = { n: 0, lived: 0, w510: 0, F180: 0, F: 0, V: 0, p510: 0, bit: 0, kills: 0, t: 0 };
  for (let s = +first; s < +first + +nSeeds; s++) {
    const r = EV.runYear(s, b, opts()), T = r.tally, R = T.raised;
    const a = at(r.rows, 150), c = at(r.rows, 360), d = at(r.rows, 510), e = r.rows[r.rows.length - 1], g = at(r.rows, 180);
    console.log(b.padEnd(8), pad(s, 4), r.why.padEnd(5), pad(Math.round(r.t), 4), pad(r.hp, 3), '|    ', pad(a.wild, 4), pad(c.wild, 3), pad(d.wild, 3), pad(e.wild, 3), '|', f2(g.F), f2(d.F), f2(d.V), f2(d.S), '|', pad(d.pack, 7), pad(T.peakPack, 4), pad(T.born, 4), pad(T.throwbacks, 4), pad(T.lostDogs, 4),
      '|', pad(T.bitten, 3), pad(T.dodged, 4), pad(T.kills, 4), pad(T.dogKills, 4), pad(T.preyKills, 4), '|', pad(T.burnt, 5), '|        ', pad(Math.round(R.own), 3), pad(Math.round(R.left), 4), pad(Math.round(R.kin), 3), pad(Math.round(R.bite), 4));
    acc.n++; if (r.why === 'thaw') acc.lived++; acc.w510 += d.wild; acc.F180 += g.F; acc.F += d.F; acc.V += d.V; acc.p510 += d.pack; acc.bit += T.bitten; acc.kills += T.kills + T.dogKills; acc.t += r.t;
  }
  console.log(`  ${b}: lived ${acc.lived}/${acc.n}, mean wild at first snow ${Math.round(acc.w510 / acc.n)}, Fear at 180 s ${f2(acc.F180 / acc.n)}, at first snow ${f2(acc.F / acc.n)}, Speed ${f2(acc.V / acc.n)}, pack ${Math.round(acc.p510 / acc.n)}, bites ${Math.round(acc.bit / acc.n)}, wolf kills a minute ${(acc.kills / (acc.t / 60)).toFixed(1)}`);
}
