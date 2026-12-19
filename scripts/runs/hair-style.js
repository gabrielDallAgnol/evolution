// The modelled hair from four sides in the game's light, held still: for setting styles side by side.
// npm run play -- "?body=hero_base&hair=<style>" run=scripts/runs/hair-style.js size=500x500
let hm = null;
for (let i = 0; i < 150 && !(hm = window.__HAIRMESH__?.()); i++) go(0.1);
if (!hm) return 'no hair mesh';
hm.freedom = 0;
go(1);
const headAt = () => {
  const head = g.heroModel.getObjectByName('mixamorigHead'); head.updateWorldMatrix(true, false);
  const e = head.matrixWorld.elements; return { p: [e[12], e[13] + 0.04, e[14]], f: [e[8], e[9], e[10]], s: [e[0], e[1], e[2]] };
};
const at = (dx, dz, k, up = 0.04) => { const { p, f, s } = headAt(); return [p[0] + (f[0] * dz + s[0] * dx) * k, p[1] + up, p[2] + (f[2] * dz + s[2] * dx) * k, ...p]; };
window.view = at(0, 1, 1.0); await shot(`hairstyle_${hm.style}_1front`);
window.view = at(0.7, 0.7, 1.0); await shot(`hairstyle_${hm.style}_2three`);
window.view = at(1, 0, 1.0); await shot(`hairstyle_${hm.style}_3side`);
window.view = at(-0.6, -0.8, 1.0, 0.1); await shot(`hairstyle_${hm.style}_4back`);
window.view = null;
return hm.style;
