/* frame-by-frame strips of every movement, cropped on the hero. node strips.js [px] */
const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 900 } }); const errs = [];
p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
await p.goto('http://localhost:8766/spire/index.html'); await p.waitForFunction('window.done===true');
const px = process.argv[2] === 'px';
await p.evaluate(`SPIRE.dbg.manual=true;SPIRE.H.px=${px}`); await p.waitForTimeout(100);
const E = s => p.evaluate(s);
const step = async (n, f) => E(`(()=>{SPIRE.dbg.force=${JSON.stringify(f)};for(let i=0;i<${n};i++)SPIRE.step(1/120);})()`);
const meta = {};
const shot = async (name, i) => { const d = await E('({x:SPIRE.dbg.sx,y:SPIRE.dbg.sy,p:SPIRE.dbg.pose,w:SPIRE.H.walk,vx:SPIRE.H.vx,vy:SPIRE.H.vy,flip:SPIRE.H.flip,back:SPIRE.H.back})'); (meta[name] = meta[name] || []).push(d);
  await p.screenshot({ path: `fr/${name}_${String(i).padStart(2, '0')}.png`, clip: { x: Math.max(0, Math.round(d.x - 165)), y: Math.max(0, Math.round(d.y - 455)), width: 330, height: 495 } }); };
const reset = async () => { await E("Object.assign(SPIRE.H,{x:0,y:60,vx:0,vy:0,walk:0,dash:0,dashCd:0,dx:1,dy:0,flip:false,back:false})"); await step(240, { x: 0, y: 0 }); };
const Z = { x: 0, y: 0 };
/* idle: 2.4 s, a frame every 0.2 s */
await reset(); for (let i = 0; i < 12; i++) { await step(24, Z); await shot('idle', i); }
/* steady runs: settle 1 s, then 12 frames 1/30 s apart (about one full stride) */
const dirs = { right: { x: 1, y: 0 }, left: { x: -1, y: 0 }, down: { x: 0, y: 1 }, up: { x: 0, y: -1 }, downright: { x: 0.707, y: 0.707 }, upright: { x: 0.707, y: -0.707 } };
for (const k in dirs) { await reset(); await step(120, dirs[k]); for (let i = 0; i < 12; i++) { await step(4, dirs[k]); await shot('run_' + k, i); } }
/* start from rest, and stop from a run: frames 1/30 s apart */
await reset(); for (let i = 0; i < 12; i++) { await step(4, dirs.right); await shot('start', i); }
await reset(); await step(120, dirs.right); for (let i = 0; i < 12; i++) { await step(4, Z); await shot('stop', i); }
/* turn round while running */
await reset(); await step(120, dirs.right); for (let i = 0; i < 12; i++) { await step(4, dirs.left); await shot('turn', i); }
/* front to back */
await reset(); await step(120, dirs.down); for (let i = 0; i < 12; i++) { await step(4, dirs.up); await shot('turn_updown', i); }
/* dash from a run */
await reset(); await step(120, dirs.right); await E('SPIRE.dash()'); for (let i = 0; i < 12; i++) { await step(3, dirs.right); await shot('dash', i); }
fs.writeFileSync('fr/meta.json', JSON.stringify(meta));
console.log(Object.keys(meta).join(' '), JSON.stringify(errs)); await b.close(); })();
