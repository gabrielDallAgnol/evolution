// Every hair colour in HAIR_COLOURS (src/game/hero/heroHairMesh.ts), front and three-quarter, in the game's light; hair held still.
let hm = null;
for (let i = 0; i < 150 && !(hm = window.__HAIRMESH__?.()); i++) go(0.1);
if (!hm) return 'no hair mesh';
hm.freedom = 0;
go(1);
const headAt = () => {
  const head = g.heroModel.getObjectByName('mixamorigHead'); head.updateWorldMatrix(true, false);
  const e = head.matrixWorld.elements; return { p: [e[12], e[13] + 0.07, e[14]], f: [e[8], e[9], e[10]], s: [e[0], e[1], e[2]] };
};
const at = (dx, dz, k, up = 0.04) => { const { p, f, s } = headAt(); return [p[0] + (f[0] * dz + s[0] * dx) * k, p[1] + up, p[2] + (f[2] * dz + s[2] * dx) * k, ...p]; };
for (const c of hm.colours) {
  hm.colour(c); go(1 / 60);
  window.view = at(0, 1, 0.75); await shot(`haircol_${hm.style}_${c}_front`);
  window.view = at(0.7, 0.7, 0.75); await shot(`haircol_${hm.style}_${c}_three`);
}
window.view = null;
return hm.colours;
