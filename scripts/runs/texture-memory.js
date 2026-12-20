// npm run play -- "?fair" run=scripts/runs/texture-memory.js     (also "?fair&quality=low")
// What the game holds in the graphics chip's memory as textures, and what it downloaded to start: every texture a
// material in the scene uses, its size in pixels and in bytes on the chip (four bytes a pixel and a third more for
// the smaller copies, unless it is compressed), largest first; then the files fetched, largest first.
// Run it before and after anything meant to make textures or the download lighter (docs/tooling-and-look-plan.md).
go(2);
const seen = new Map();
const note = (t, where) => {
  if (!t || !t.isTexture) return;
  // What the chip holds once: the same picture set up the same way (as three decides it, WebGLTextures).
  const id = [t.source?.uuid, t.wrapS, t.wrapT, t.wrapR, t.magFilter, t.minFilter, t.anisotropy, t.internalFormat, t.format, t.type, t.generateMipmaps, t.premultiplyAlpha, t.flipY, t.unpackAlignment, t.colorSpace].join();
  if (seen.has(id)) return void seen.get(id).uses++;
  const im = t.image ?? {};
  const w = im.width ?? im.videoWidth ?? 0;
  const h = im.height ?? im.videoHeight ?? 0;
  const layers = t.isCubeTexture ? 6 : (im.depth ?? 1);
  const compressed = !!t.isCompressedTexture;
  let bytes;
  if (compressed) bytes = (t.mipmaps ?? []).reduce((s, m) => s + (m.data?.byteLength ?? 0), 0);
  else {
    const per = t.type === 1016 || t.type === 1015 ? (t.type === 1016 ? 8 : 16) : t.format === 1028 || t.format === 1031 ? 1 : 4; // half float, float, red
    bytes = w * h * layers * per * (t.generateMipmaps !== false && t.minFilter !== 1006 && t.minFilter !== 1003 ? 4 / 3 : 1);
  }
  seen.set(id, { uses: 1, name: t.name || im.src?.split('/').pop()?.slice(0, 40) || im.constructor?.name || '?', where, w, h, bytes, compressed, kind: im.constructor?.name ?? '?' });
};
g.scene.traverse((o) => {
  const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
  for (const m of mats) {
    for (const k in m) note(m[k], `${o.name || o.type}.${k}`);
    for (const k in m.uniforms ?? {}) note(m.uniforms[k]?.value, `${o.name || o.type}.u.${k}`);
    for (const k in m.userData ?? {}) note(m.userData[k], `${o.name || o.type}.ud.${k}`);
  }
});
note(g.scene.background, 'scene.background');
note(g.scene.environment, 'scene.environment');
const list = [...seen.values()].sort((a, b) => b.bytes - a.bytes);
const mb = (b) => (b / 1048576).toFixed(1).padStart(6);
const total = list.reduce((s, t) => s + t.bytes, 0);
const lines = [
  `textures in the scene's materials: ${list.length}, ${mb(total)} MB on the chip (${list.filter((t) => t.compressed).length} compressed); the renderer holds ${g.renderer.info.memory.textures} textures in all (with shadow maps and render targets)`,
  ...list.slice(0, 40).map((t) => `  ${mb(t.bytes)} MB  ${String(t.w).padStart(4)}x${String(t.h).padEnd(4)} ${t.compressed ? 'ktx2 ' : t.kind.replace('HTML', '').replace('Element', '').padEnd(5).slice(0, 5)} ${t.name}  (${t.where}${t.uses > 1 ? `, and ${t.uses - 1} more` : ''})`),
];
const byKind = {};
for (const t of list) byKind[t.kind] = (byKind[t.kind] ?? 0) + t.bytes;
lines.push('by source: ' + Object.entries(byKind).sort((a, b) => b[1] - a[1]).map(([k, b]) => `${k} ${mb(b).trim()} MB`).join(', '));
const load = window.__LOAD__;
if (load) {
  const files = [...(load.fileList ?? load.slowest ?? [])];
  lines.push(`fetched to start: ${load.files} files, ${load.megabytes} MB`);
}
const perf = performance.getEntriesByType('resource').filter((r) => /\/assets\//.test(r.name));
const size = (r) => r.encodedBodySize || r.decodedBodySize || 0;
const sum = perf.reduce((s, r) => s + size(r), 0);
const ext = {};
for (const r of perf) { const e = r.name.split('?')[0].split('.').pop(); ext[e] = (ext[e] ?? 0) + size(r); }
lines.push(`asset files fetched: ${perf.length}, ${mb(sum).trim()} MB; ` + Object.entries(ext).sort((a, b) => b[1] - a[1]).map(([e, b]) => `${e} ${mb(b).trim()}`).join(', '));
lines.push(...perf.sort((a, b) => size(b) - size(a)).slice(0, 25).map((r) => `  ${mb(size(r))} MB  ${r.name.split('/assets/')[1]}`));
return lines.join('\n');
