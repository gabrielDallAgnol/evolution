// The log raised or lowered (as on a bump or in a hollow), walked up to and E pressed: taken or not, and the palms'
// miss. `&dy=0.08` in metres; `&tries=6`.
//   npm run play -- "?trials&dy=0.08" run=scripts/runs/log-height.js
const q = new URLSearchParams(location.search);
const dys = (q.get('dy') ?? '-0.06,0,0.04,0.08,0.12').split(',').map(Number);
const tries = Number(q.get('tries') ?? 4);
let seed = 3;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: { KeyE: 'e', KeyW: 'w' }[code] }));
const warns = [];
const warn = console.warn;
console.warn = (...a) => { warns.push(a.join(' ')); };
const log = g.useThings('log')[0];
const home = { x: log.x, z: log.z };
const out = {};
for (const dy of dys) {
  let taken = 0;
  const why = [];
  for (let n = 0; n < tries; n++) {
    log.place(home.x, home.z, rand() * Math.PI * 2, dy);
    const angle = rand() * Math.PI * 2;
    g.teleport(home.x + Math.sin(angle) * 1.8, 0, home.z + Math.cos(angle) * 1.8);
    for (let i = 0; i < 5; i++) g.step(1 / 30);
    const w0 = warns.length;
    key('KeyE', true); g.step(1 / 30); key('KeyE', false);
    const what = g.task ? `${g.task.usable.label}/${g.task.action}` : 'E started nothing';
    let last = '';
    for (let i = 0; i < 600; i++) { g.step(1 / 30); if (g.task) last = `${g.task.phase} ${g.task.time.toFixed(2)}`; if (!g.task && i > 3) break; }
    if (log.taken) taken++;
    else why.push(`${what}, last ${last}: ` + (warns.slice(w0).join(' | ').slice(0, 160) || 'nothing said'));
    if (g.carried || log.taken) { key('KeyE', true); g.step(1 / 30); key('KeyE', false); for (let i = 0; i < 400 && (g.task || g.carried); i++) g.step(1 / 30); }
  }
  out[`${(dy * 100).toFixed(0)} cm`] = `${taken}/${tries}${why.length ? ' — ' + why.join(' ;; ') : ''}`;
}
console.warn = warn;
return out;
