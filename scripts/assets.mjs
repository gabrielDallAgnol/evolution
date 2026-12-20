#!/usr/bin/env node
/**
 * Make the copies of models and textures that the game loads first (`npm run assets`): the same pictures as KTX2,
 * which stay compressed in the graphics chip's memory (a quarter to an eighth of a PNG or JPEG decoded there), and
 * are smaller to download. The sources stay as they are, for Blender and the checks; the copies go to
 * public/assets/_packed/, with index.json saying what each was made from. The game looks there first
 * (src/game/assets.ts); `?packed=0` loads the sources, to compare.
 *
 *   npm run assets            make what is missing or out of date
 *   npm run assets -- all     make everything again
 *   npm run assets -- check   say what is missing or out of date, and fail if anything is (npm run check:assets)
 *
 * What is made how is in RULES below. See docs/tooling-and-look-plan.md, prompt 5.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ASSETS = path.resolve('public/assets');
const OUT = path.join(ASSETS, '_packed');
const INDEX = path.join(OUT, 'index.json');
/** Raise it when the way the copies are made changes, so that all are made again. */
const RECIPE = 2;

/**
 * The first rule that matches a file says how its pictures are kept.
 *   uastc: nearly as drawn, 8 bits a pixel: what is looked at closely, and anything that is numbers and not colour.
 *   etc1s: smaller still to download, softer: bark, leaves, stone.
 *   linear: not colour (a mask); flip: loaded the page's way up (THREE.TextureLoader), not glTF's.
 * A model is left out when the game reads its pictures' pixels (hair: heroHairMesh.ts measures its brightness).
 */
const RULES = [
  { match: /^(reference|_packed|fonts|books|story)\//, skip: true },
  { match: /^hero\/hair\//, skip: true },
  // Their own pictures are never drawn: the body wears an outfit's atlas, and hero_master gives only bones, sockets and
  // clips. Packed, each was a megabyte or two more to download for nothing on the chip (20 December 2026).
  { match: /^(hero\/hero_master\.glb|armour\/)/, skip: true },
  { match: /^outfits\/[^/]+\/mask_2k\.png$/, mode: 'uastc', linear: true },
  { match: /^outfits\/[^/]+\/atlas_2k\.jpg$/, mode: 'uastc' },
  { match: /^land\/textures\/.+\.png$/, mode: 'etc1s', flip: true },
  { match: /^(hero|creatures|parts)\/.+\.glb$/, mode: 'uastc' },
  { match: /\.glb$/, mode: 'etc1s' },
];
const ruleFor = (rel) => RULES.find((r) => r.match.test(rel));

const sha = (buf) => crypto.createHash('sha1').update(buf).digest('hex');
function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else yield p;
  }
}

const mode = process.argv[2] ?? '';
const index = fs.existsSync(INDEX) ? JSON.parse(fs.readFileSync(INDEX, 'utf8')) : { recipe: RECIPE, files: {} };
if (index.recipe !== RECIPE) index.files = {};
index.recipe = RECIPE;

const todo = [];
const kept = {};
for (const file of walk(ASSETS)) {
  const rel = path.relative(ASSETS, file).split(path.sep).join('/');
  const rule = ruleFor(rel);
  if (!rule || rule.skip) continue;
  const bytes = fs.readFileSync(file);
  const from = sha(bytes);
  const had = index.files[rel];
  if (mode !== 'all' && had && had.from === from && (!had.to || fs.existsSync(path.join(OUT, had.to)))) kept[rel] = had;
  else todo.push({ rel, rule, bytes, from });
}
const gone = Object.keys(index.files).filter((rel) => !kept[rel] && !todo.some((t) => t.rel === rel));

if (mode === 'check') {
  for (const t of todo) console.log(`out of date: ${t.rel}`);
  for (const rel of gone) console.log(`its source is gone: ${rel}`);
  if (todo.length || gone.length) {
    console.log(`\n${todo.length + gone.length} packed files do not match their sources. Run: npm run assets`);
    process.exit(1);
  }
  console.log(`packed copies: ${Object.values(kept).filter((f) => f.to).length}, all made from the sources as they are`);
  process.exit(0);
}

const sharp = (await import('sharp')).default;
const { encodeToKTX2 } = await import('ktx2-encoder');
const { NodeIO, VertexLayout } = await import('@gltf-transform/core');
const { ALL_EXTENSIONS, KHRTextureBasisu } = await import('@gltf-transform/extensions');
const { listTextureSlots } = await import('@gltf-transform/functions');

const imageDecoder = async (buf) => {
  let img = sharp(buf);
  const meta = await img.metadata();
  // Blocks are four pixels a side: a picture that is not a multiple of four is made one, by the least.
  const w = Math.max(4, Math.round(meta.width / 4) * 4);
  const h = Math.max(4, Math.round(meta.height / 4) * 4);
  if (w !== meta.width || h !== meta.height) img = img.resize(w, h, { fit: 'fill' });
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
};
const encoded = new Map();
async function toKtx2(bytes, { mode, linear = false, flip = false }) {
  const key = `${sha(bytes)}:${mode}:${linear}:${flip}`;
  if (!encoded.has(key)) {
    const quiet = console.log;
    console.log = () => undefined; // the encoder says a page for every picture
    try {
      encoded.set(
        key,
        await encodeToKTX2(new Uint8Array(bytes), {
          imageDecoder,
          isUASTC: mode === 'uastc',
          needSupercompression: true,
          qualityLevel: 255,
          compressionLevel: 3,
          generateMipmap: true,
          isYFlip: flip,
          isPerceptual: !linear,
          isSetKTX2SRGBTransferFunc: !linear,
        }),
      );
    } finally {
      console.log = quiet;
    }
  }
  return encoded.get(key);
}

// Each attribute in a block of its own, as Blender wrote them: the library's own way (all of a vertex together) reaches
// three as another kind of attribute, which the far versions of trees (farModel.ts) would not simplify. With it the
// woods drew 317 thousand triangles more at home, and `npm run check:frame` said so (20 December 2026).
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).setVertexLayout(VertexLayout.SEPARATE);
const COLOUR = new Set(['baseColorTexture', 'emissiveTexture', 'sheenColorTexture', 'specularColorTexture']);
async function packGlb(bytes, rule) {
  const doc = await io.readBinary(new Uint8Array(bytes));
  const textures = doc.getRoot().listTextures();
  if (!textures.length) return null; // nothing to gain: the game loads the source
  for (const tex of textures) {
    const image = tex.getImage();
    if (!image || tex.getMimeType() === 'image/ktx2') continue;
    const slots = listTextureSlots(tex);
    const linear = slots.length > 0 && !slots.some((s) => COLOUR.has(s));
    tex.setImage(await toKtx2(Buffer.from(image), { mode: rule.mode, linear })).setMimeType('image/ktx2');
  }
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  return Buffer.from(await io.writeBinary(doc));
}

fs.mkdirSync(OUT, { recursive: true });
let before = 0;
let after = 0;
for (const t of todo) {
  const started = Date.now();
  const isGlb = t.rel.endsWith('.glb');
  const out = isGlb ? await packGlb(t.bytes, t.rule) : Buffer.from(await toKtx2(t.bytes, t.rule));
  if (!out) {
    kept[t.rel] = { to: null, from: t.from }; // a model with no pictures: looked at, nothing to make
    continue;
  }
  const to = isGlb ? t.rel : t.rel.replace(/\.(png|jpe?g)$/i, '.ktx2');
  fs.mkdirSync(path.dirname(path.join(OUT, to)), { recursive: true });
  fs.writeFileSync(path.join(OUT, to), out);
  kept[t.rel] = { to, from: t.from, mode: t.rule.mode, bytes: [t.bytes.length, out.length] };
  before += t.bytes.length;
  after += out.length;
  console.log(`${t.rule.mode.padEnd(5)} ${(t.bytes.length / 1024).toFixed(0).padStart(6)} -> ${(out.length / 1024).toFixed(0).padStart(6)} KB  ${((Date.now() - started) / 1000).toFixed(1).padStart(5)} s  ${t.rel}`);
}
for (const rel of gone) if (index.files[rel].to) fs.rmSync(path.join(OUT, index.files[rel].to), { force: true });
const prune = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) prune(path.join(dir, e.name));
  if (dir !== OUT && !fs.readdirSync(dir).length) fs.rmdirSync(dir);
};
prune(OUT);

// The transcoder the page needs to read KTX2 (three's own), beside the copies.
const basis = path.resolve('node_modules/three/examples/jsm/libs/basis');
fs.mkdirSync(path.join(OUT, 'basis'), { recursive: true });
for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm']) fs.copyFileSync(path.join(basis, f), path.join(OUT, 'basis', f));

index.files = Object.fromEntries(Object.entries(kept).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(INDEX, `${JSON.stringify(index, null, 1)}\n`);
const all = Object.values(index.files).filter((f) => f.to).reduce((s, f) => [s[0] + f.bytes[0], s[1] + f.bytes[1]], [0, 0]);
console.log(`\nmade ${todo.length}${todo.length ? ` (${(before / 1048576).toFixed(1)} -> ${(after / 1048576).toFixed(1)} MB)` : ''}; packed in all: ${Object.values(index.files).filter((f) => f.to).length} files, ${(all[0] / 1048576).toFixed(1)} -> ${(all[1] / 1048576).toFixed(1)} MB`);
