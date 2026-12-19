// The modelled hair grown to several lengths (HeroHairMesh.length, src/game/hero/heroHairMesh.ts), held still, four sides each:
// npm run play -- "?body=hero_base" run=scripts/runs/hair-length.js size=500x500 sheet=hairlen
let hm = null;
for (let i = 0; i < 150 && !(hm = window.__HAIRMESH__?.()); i++) go(0.1);
if (!hm) return 'no hair mesh';
hm.freedom = 0;
go(1);
const headAt = () => {
  const head = g.heroModel.getObjectByName('mixamorigHead'); head.updateWorldMatrix(true, false);
  const e = head.matrixWorld.elements; return { p: [e[12], e[13] - 0.02, e[14]], f: [e[8], e[9], e[10]], s: [e[0], e[1], e[2]] };
};
const at = (dx, dz, k, up = 0.04) => { const { p, f, s } = headAt(); return [p[0] + (f[0] * dz + s[0] * dx) * k, p[1] + up, p[2] + (f[2] * dz + s[2] * dx) * k, ...p]; };
const lengths = [0.75, 1, 1.5, 2, 2.5, 3];
for (const k of lengths) {
  hm.length = k; go(1 / 60);
  const tag = String(k).replace('.', '_');
  window.view = at(0, 1, 1.1); await shot(`hairlen_${tag}_1front`);
  window.view = at(0.7, 0.7, 1.1); await shot(`hairlen_${tag}_2three`);
  window.view = at(1, 0, 1.1); await shot(`hairlen_${tag}_3side`);
  window.view = at(-0.6, -0.8, 1.1, 0.06); await shot(`hairlen_${tag}_4back`);
}
window.view = null;
hm.length = 1;
return lengths;
