// npm run play -- "?rock" run=scripts/runs/rocks.js   The rock lab from a command: all kinds, each close, the boulder in wire, and with a test skin. Pictures in scratch/shots/rock_*.jpg
const R = window.__ROCK__;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
R.turn(0.6); go(0.5); await shot('rock_all');
for (const k of R.kinds) { R.close(k); R.turn(0.9); go(0.3); await shot('rock_' + k); }
R.close('boulder'); R.wire(true); go(0.2); await shot('rock_boulder_wire'); R.wire(false);
await R.skin('test', 2.5); R.close(null); go(0.3); await shot('rock_all_skin');
return R.stats();
