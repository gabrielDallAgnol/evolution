const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:8766/spire/index.html'); await p.waitForFunction('window.done===true');
await p.evaluate("SPIRE.dbg.manual=true;SPIRE.H.px=false");
const run = async (f, label) => { const r = await p.evaluate(`(()=>{const H=SPIRE.H,D=SPIRE.dbg;Object.assign(H,{x:0,y:60,vx:0,vy:0,walk:0});D.force=${JSON.stringify(f)};for(let i=0;i<240;i++)SPIRE.step(1/120);const o=[];for(let i=0;i<72;i++){SPIRE.step(1/120);o.push({t:i/120,x:H.x,y:H.y,w:H.walk,f:D.feet.map(q=>[H.x+(H.flip?-1:1)*q[0]*0.2,-q[1]*0.2]),p:{ty:D.pose.torso,ry:D.pose.rootY,un:D.pose.uarm_n,uf:D.pose.uarm_f,fn:D.pose.farm_n,ff:D.pose.farm_f,tn:D.pose.thigh_n,tf:D.pose.thigh_f,sn:D.pose.shin_n,sf:D.pose.shin_f,kn:D.pose.tn,kf:D.pose.tf}});}return o})()`);
  const sp = Math.hypot(r[71].x - r[0].x, r[71].y - r[0].y) / (71 / 120); let cyc = (r[71].w - r[0].w) / (71 / 120);
  console.log(`\n${label}: speed ${sp.toFixed(0)} world px/s, stride cycle ${(2 * Math.PI / cyc).toFixed(2)} s, body travels ${(sp * 2 * Math.PI / cyc).toFixed(0)} px per cycle`);
  /* slide: while a foot is the lower one, how far does it move over the ground? */
  let slide = [0, 0], air = [0, 0], minH = [9, 9], maxH = [0, 0], spread = 0;
  for (let i = 1; i < r.length; i++) { const a = r[i - 1], c = r[i]; const low = c.f[0][1] <= c.f[1][1] ? 0 : 1; slide[low] += Math.abs(c.f[low][0] - a.f[low][0]); for (const k of [0, 1]) { maxH[k] = Math.max(maxH[k], c.f[k][1]); minH[k] = Math.min(minH[k], c.f[k][1]); } spread = Math.max(spread, Math.abs(c.f[0][0] - c.f[1][0])); }
  console.log(` planted-foot slide over 0.6 s: ${(slide[0] + slide[1]).toFixed(0)} px (0 would be a locked foot); feet height range near ${minH[0].toFixed(1)}..${maxH[0].toFixed(1)}, far ${minH[1].toFixed(1)}..${maxH[1].toFixed(1)}; widest foot spread ${spread.toFixed(0)} px`);
  const rng = k => { const v = r.map(q => q.p[k]); return `${k} ${Math.min(...v).toFixed(0)}..${Math.max(...v).toFixed(0)}`; };
  console.log(' ranges: ' + ['ty', 'ry', 'un', 'uf', 'fn', 'ff', 'tn', 'tf', 'sn', 'sf', 'kn', 'kf'].map(rng).join(', '));
  /* do the two upper arms open and close together? correlation of their screen directions */
  let c = 0; for (const q of r) c += Math.sign(q.p.un - 10) * Math.sign(q.p.uf - 6); console.log(` arm phase product (72 = both rotate the same way on screen, -72 = opposite): ${c}`); };
await run({ x: 1, y: 0 }, 'run right'); await run({ x: 0, y: 1 }, 'run down'); await run({ x: 0.707, y: 0.707 }, 'run down-right');
const idle = await p.evaluate(`(()=>{const D=SPIRE.dbg;D.force={x:0,y:0};for(let i=0;i<360;i++)SPIRE.step(1/120);const o=[];for(let i=0;i<480;i++){SPIRE.step(1/120);o.push([D.pose.rootY,D.pose.torso,D.pose.head,D.pose.uarm_n])}return o})()`);
const r2 = i => { const v = idle.map(q => q[i]); return (Math.max(...v) - Math.min(...v)); };
console.log(`\nidle over 4 s: body rises ${(r2(0) * 0.2).toFixed(2)} world px, torso sways ${r2(1).toFixed(1)} deg, head ${r2(2).toFixed(1)} deg, arm ${r2(3).toFixed(1)} deg`);
await b.close(); })();
