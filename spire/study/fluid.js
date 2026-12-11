/* numbers for fluidity: planted-foot slide, leg over-reach, biggest per-frame jump in each joint, on-screen position steps */
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:8766/spire/index.html'); await p.waitForFunction('window.done===true');
await p.evaluate("SPIRE.dbg.manual=true;SPIRE.H.px=true");
for (const [label, f] of [['run right', { x: 1, y: 0 }], ['run down', { x: 0, y: 1 }], ['run down-right', { x: 0.707, y: 0.707 }]]) {
  const r = await p.evaluate(`(()=>{const H=SPIRE.H,D=SPIRE.dbg,L=SPIRE.legs||{};Object.assign(H,{x:0,y:60,vx:0,vy:0,walk:0,flip:false,back:false});D.force=${JSON.stringify(f)};for(let i=0;i<180;i++)SPIRE.step(1/60);L.over=0;const o=[];for(let i=0;i<120;i++){SPIRE.step(1/60);const c=H.walk/6.2832,pn=c-Math.floor(c);o.push({pn,x:H.x,y:H.y,sx:D.sx,sy:D.sy,f:D.feet.map(q=>[H.x+(H.flip?-1:1)*q[0]*0.2,-q[1]*0.2]),j:['thigh_n','shin_n','foot_n','uarm_n','farm_n','torso','head','rootY'].map(k=>D.pose[k])});}return {o,over:L.over}})()`);
  const o = r.o; let slide = 0, n = 0, maxH = 0; const jump = new Array(8).fill(0); let stepMax = 0, stepMin = 99;
  for (let i = 1; i < o.length; i++) { const a = o[i - 1], c = o[i];
    if (c.pn < 0.27 && a.pn < 0.27 && c.pn > a.pn) { slide += Math.abs(c.f[0][0] - a.f[0][0]); n++; maxH = Math.max(maxH, c.f[0][1]); }
    for (let k = 0; k < 8; k++) jump[k] = Math.max(jump[k], Math.abs(c.j[k] - a.j[k]));
    const d = Math.hypot(c.sx - a.sx, c.sy - a.sy); stepMax = Math.max(stepMax, d); stepMin = Math.min(stepMin, d); }
  console.log(`${label}: planted foot slides ${(slide / n * 60).toFixed(1)} world px/s (body moves 118), rises to ${maxH.toFixed(1)} px while planted; leg over-reach ${r.over ? ((r.over - 1) * 100).toFixed(0) + '%' : 'none'}`);
  console.log(`   biggest change in one 1/60 s frame (deg): thigh ${jump[0].toFixed(0)}, shin ${jump[1].toFixed(0)}, foot ${jump[2].toFixed(0)}, upper arm ${jump[3].toFixed(0)}, forearm ${jump[4].toFixed(0)}, torso ${jump[5].toFixed(1)}, head ${jump[6].toFixed(1)}; hero's on-screen step per frame ${stepMin.toFixed(2)}..${stepMax.toFixed(2)} device px`); }
await b.close(); })();
