#!/usr/bin/env node
/**
 * Automated asset contract checker (`npm run check:assets`).
 * Runs without Blender: parses GLB JSON/BIN chunks directly to verify triangle budgets,
 * scale/grounding, Mixamo bones, finger bones, sockets, clips, layered hero meshes,
 * and embedded PNG texture dimensions against docs/demo-plan.md and docs/hero-spec.md.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ASSETS_DIR = path.join(ROOT, 'public', 'assets');

const PIPELINE_CLIPS = ['idle', 'walk', 'run', 'attack1', 'attack2', 'attack3', 'block', 'roll', 'jump', 'hit'];
const EVERYDAY_CLIPS = [
  'idle_calm', 'walk_calm', 'run_calm',
  'chop', 'hammer', 'mine', 'gather', 'reach',
  'carry_idle', 'carry_walk', 'lift', 'put_down',
  'knockdown', 'down_idle', 'get_up',
  'hold_axe', 'hold_pick', 'hold_hammer',
];
const REQUIRED_SOCKETS = ['socket_right_hand', 'socket_left_forearm', 'socket_back_cape', 'socket_head'];
const LAYERED_HERO_MESHES = [
  'body_head', 'body_hair', 'body_torso', 'body_arms', 'body_hands', 'body_legs', 'body_feet',
  'wear_tunic', 'wear_trousers', 'wear_boots', 'wear_belt',
];

function parseGlb(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 20 || buf.toString('utf8', 0, 4) !== 'glTF') {
    throw new Error('Not a valid binary glTF (.glb) file');
  }
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.toString('utf8', 16, 20);
  if (jsonType !== 'JSON') throw new Error(`Unexpected first chunk type: ${jsonType}`);
  const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const binStart = 20 + jsonLen;
  let bin = Buffer.alloc(0);
  if (binStart + 8 <= buf.length) {
    const binLen = buf.readUInt32LE(binStart);
    const binType = buf.toString('utf8', binStart + 4, binStart + 8);
    if (binType.startsWith('BIN')) {
      bin = buf.subarray(binStart + 8, binStart + 8 + binLen);
    }
  }
  return { gltf, bin, bytes: buf.length };
}

function getTrianglesAndBounds(gltf) {
  let tris = 0;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of gltf.meshes ?? []) {
    for (const prim of mesh.primitives ?? []) {
      if (prim.indices !== undefined) {
        const acc = gltf.accessors[prim.indices];
        tris += Math.floor((acc?.count ?? 0) / 3);
      } else if (prim.attributes?.POSITION !== undefined) {
        const acc = gltf.accessors[prim.attributes.POSITION];
        tris += Math.floor((acc?.count ?? 0) / 3);
      }
      const posAcc = prim.attributes?.POSITION !== undefined ? gltf.accessors[prim.attributes.POSITION] : null;
      if (posAcc?.min && posAcc?.max) {
        for (let i = 0; i < 3; i++) {
          min[i] = Math.min(min[i], posAcc.min[i]);
          max[i] = Math.max(max[i], posAcc.max[i]);
        }
      }
    }
  }
  return { tris, min, max };
}

function getImageSizes(gltf, bin) {
  const results = [];
  for (const img of gltf.images ?? []) {
    let width = null;
    let height = null;
    if (img.bufferView !== undefined && bin.length > 0) {
      const bv = gltf.bufferViews[img.bufferView];
      const slice = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
      // PNG signature + IHDR width/height at offsets 16..24
      if (slice.length >= 24 && slice[0] === 0x89 && slice[1] === 0x50 && slice[2] === 0x4e && slice[3] === 0x47) {
        width = slice.readUInt32BE(16);
        height = slice.readUInt32BE(20);
      } else if (slice.length >= 4 && slice[0] === 0xff && slice[1] === 0xd8) {
        // JPEG SOF0/SOF2 marker width/height
        let o = 2;
        while (o + 9 < slice.length) {
          if (slice[o] !== 0xff) break;
          const marker = slice[o + 1];
          const segLen = slice.readUInt16BE(o + 2);
          if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7)) {
            height = slice.readUInt16BE(o + 5);
            width = slice.readUInt16BE(o + 7);
            break;
          }
          o += 2 + segLen;
        }
      }
    }
    results.push({ name: img.name || '(unnamed)', mime: img.mimeType || 'unknown', width, height });
  }
  return results;
}

function findGlbs(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '_packed') continue; // copies of these same models (scripts/assets.mjs); `assets.mjs check` looks at them
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...findGlbs(full));
    else if (entry.name.endsWith('.glb')) out.push(full);
  }
  return out;
}

let errors = 0;
let warnings = 0;

function ok(msg) {
  console.log(`  [OK]   ${msg}`);
}
function warn(msg) {
  warnings++;
  console.log(`  [WARN] ${msg}`);
}
function fail(msg) {
  errors++;
  console.log(`  [FAIL] ${msg}`);
}

const glbs = findGlbs(ASSETS_DIR);
if (glbs.length === 0) {
  fail('No .glb files found under public/assets/');
  process.exit(1);
}

for (const file of glbs) {
  const rel = path.relative(ASSETS_DIR, file);
  console.log(`\nChecking ${rel}`);
  const { gltf, bin, bytes } = parseGlb(file);
  const { tris, min, max } = getTrianglesAndBounds(gltf);
  const images = getImageSizes(gltf, bin);
  const nodeNames = (gltf.nodes ?? []).map((n) => n.name || '');
  const meshNames = (gltf.meshes ?? []).map((m) => m.name || '');
  const clipNames = (gltf.animations ?? []).map((a) => a.name || '');
  const jointCount = (gltf.skins ?? []).reduce((sum, s) => sum + (s.joints?.length ?? 0), 0);

  const isHero = rel === 'hero/hero_master.glb';
  const isTool = rel.startsWith('tools/');
  const isArmour = rel.startsWith('armour/');
  // A whole body that takes the hero's place (armour/set_<tier>.glb) is a character, not a piece worn over one.
  const isBody = isArmour && path.basename(rel).startsWith('set_');
  const isCharacter = isHero || rel.startsWith('npc/') || rel.startsWith('enemies/') || rel.startsWith('creatures/');

  // Triangle budget
  const triLimit = isCharacter || isBody ? 22000 : rel.startsWith('home/house_') ? 25000 : 3500;
  if (tris <= triLimit) ok(`Triangles: ${tris.toLocaleString()} (budget <= ${triLimit.toLocaleString()}), ${(bytes / 1024).toFixed(0)} KB`);
  else fail(`Triangles: ${tris.toLocaleString()} exceeds budget of ${triLimit.toLocaleString()}`);

  // Textures
  if (images.length === 0) {
    warn('No embedded textures found');
  } else {
    for (const img of images) {
      const dims = img.width && img.height ? `${img.width}x${img.height}` : 'unknown dims';
      const maxDim = isHero || isBody || rel.startsWith('home/house_') ? 2048 : 1024;
      if (img.width && Math.max(img.width, img.height) > maxDim) {
        warn(`Texture "${img.name}" is ${dims} (recommended <= ${maxDim}px)`);
      } else {
        ok(`Texture "${img.name}" (${img.mime}, ${dims})`);
      }
    }
  }

  // Hero-specific contract checks
  if (isHero) {
    const missingClips = PIPELINE_CLIPS.filter((c) => !clipNames.includes(c));
    if (missingClips.length === 0) ok(`All ${PIPELINE_CLIPS.length} required pipeline clips present`);
    else fail(`Missing required clips: ${missingClips.join(', ')}`);

    const presentEveryday = EVERYDAY_CLIPS.filter((c) => clipNames.includes(c));
    const missingEveryday = EVERYDAY_CLIPS.filter((c) => !clipNames.includes(c));
    if (missingEveryday.length === 0) ok(`All ${EVERYDAY_CLIPS.length} everyday clips present`);
    else warn(`Everyday clips: ${presentEveryday.length}/${EVERYDAY_CLIPS.length} present (next to add: ${missingEveryday.slice(0, 6).join(', ')})`);

    const missingSockets = REQUIRED_SOCKETS.filter((s) => !nodeNames.includes(s));
    if (missingSockets.length === 0) ok(`All ${REQUIRED_SOCKETS.length} equipment sockets present`);
    else fail(`Missing sockets: ${missingSockets.join(', ')}`);

    const fingerBones = nodeNames.filter((n) => /Hand(Thumb|Index|Middle|Ring|Pinky)[123]$/.test(n));
    if (fingerBones.length >= 18) ok(`Skeleton: ${jointCount} joints (${fingerBones.length} finger bones)`);
    else warn(`Skeleton: ${jointCount} joints, only ${fingerBones.length} finger bones (hand posing needs >= 18)`);

    const presentLayers = LAYERED_HERO_MESHES.filter((l) => nodeNames.includes(l) || meshNames.includes(l));
    if (presentLayers.length === LAYERED_HERO_MESHES.length) {
      ok(`Layered hero ready: all ${LAYERED_HERO_MESHES.length} body_*/wear_* meshes present`);
    } else {
      warn(`Hero mesh is not layered yet (${presentLayers.length}/${LAYERED_HERO_MESHES.length} named body_*/wear_* layers; current meshes: ${meshNames.join(', ')})`);
    }
  }

  if (isTool) {
    const lenY = max[1] - Math.min(0, min[1]);
    if (max[1] > 0.15 && lenY < 1.8) ok(`Tool length along +Y: ${lenY.toFixed(2)} m (grip near origin)`);
    else warn(`Tool bounds Y=[${min[1].toFixed(2)}, ${max[1].toFixed(2)}] — expected grip at origin and working end along +Y`);
    if (nodeNames.includes('grip_l')) ok('Two-handed empty `grip_l` present');
  }

  if (isArmour) {
    if (min[1] >= -0.05 && max[1] <= 1.85) ok(`Armour T-pose height range Y=[${min[1].toFixed(2)}, ${max[1].toFixed(2)}] m`);
    else warn(`Armour bounds Y=[${min[1].toFixed(2)}, ${max[1].toFixed(2)}] outside 1.65 m hero T-pose space`);
    if (jointCount > 0) ok(`Soft wearable skinned to ${jointCount} bones`);
    else ok('Rigid wearable (unskinned)');
  }
}

console.log(`\nSummary: ${glbs.length} GLB(s) checked, ${errors} error(s), ${warnings} warning(s).`);
process.exit(errors > 0 ? 1 : 0);
