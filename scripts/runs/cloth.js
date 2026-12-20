// npm run play -- "?cloth=flag&res=32" run=scripts/runs/cloth.js   The cloth lab (three-drape, docs/cloth.md) let run in real
// time: its numbers after a few seconds and a picture, scratch/shots/cloth_<case>_<res>.jpg. Set &res= and the case in the address.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 100 && !window.__CLOTH__; i++) await wait(100);
const q = new URLSearchParams(location.search);
await wait(Number(q.get('secs') || 6) * 1000);
const s = window.__CLOTH__.stats();
await shot(`cloth_${s.case}_${s.res}`);
return s;
