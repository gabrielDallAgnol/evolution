import * as THREE from 'three';
import { attachInkOutline, createToonMaterial } from '../../engine3d/toonMaterial';
import type { WearPart, WearableDef } from './equipment';

export type GearTierId = 'base' | 'scavenger' | 'woodsman' | 'spire_iron' | 'relic_warden';

export interface GearSetDef {
  id: GearTierId;
  tier: number;
  name: string;
  subtitle: string;
  wearables: WearableDef[];
  /** Custom 3D sword (grip at origin, blade along +Y, edge along +X). Null keeps the default rusted sword. */
  buildSword: (() => THREE.Object3D) | null;
  /** Custom 3D shield (painted face +Z, straps -Z, centred at origin). Null keeps the default plank shield. */
  buildShield: (() => THREE.Object3D) | null;
  /** Custom 3D hand-axe (grip at origin, working end along +Y). Null keeps the default hand-axe. */
  buildAxe: (() => THREE.Object3D) | null;
}

// =============================================================================
// HAND-PAINTED PROCEDURAL TEXTURES FOR THE FOUR GEAR TIERS
// =============================================================================

interface GearTextures {
  patchworkLeather: THREE.CanvasTexture;
  scavengerPack: THREE.CanvasTexture;
  bucklerWood: THREE.CanvasTexture;
  quiltedLeather: THREE.CanvasTexture;
  forestWool: THREE.CanvasTexture;
  oakRoundShield: THREE.CanvasTexture;
  hammeredSteel: THREE.CanvasTexture;
  oxbloodCape: THREE.CanvasTexture;
  ironHeaterShield: THREE.CanvasTexture;
  obsidianRunePlate: THREE.CanvasTexture;
  midnightGoldCloak: THREE.CanvasTexture;
  relicBellShield: THREE.CanvasTexture;
  relicBlade: THREE.CanvasTexture;
}

let cachedGearTextures: GearTextures | null = null;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function toTex(c: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function getGearTextures(): GearTextures {
  if (cachedGearTextures) return cachedGearTextures;

  // 1. Tier 1: Patchwork stitched leather
  const patchworkLeather = (() => {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#7b5336';
    g.fillRect(0, 0, 256, 256);
    const patches: Array<[number, number, number, number, string]> = [
      [0, 0, 128, 128, '#6e492e'],
      [128, 0, 128, 110, '#865b3c'],
      [0, 128, 140, 128, '#815738'],
      [140, 110, 116, 146, '#67432a'],
    ];
    for (const [x, y, w, h, col] of patches) {
      g.fillStyle = col;
      g.fillRect(x, y, w, h);
      g.strokeStyle = '#23160d';
      g.lineWidth = 3;
      g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }
    // Cross-stitches along patch seams
    g.strokeStyle = '#c4a67c';
    g.lineWidth = 2.4;
    for (let i = 10; i < 250; i += 16) {
      g.beginPath();
      g.moveTo(122, i);
      g.lineTo(134, i + 7);
      g.moveTo(i, 122);
      g.lineTo(i + 7, 134);
      g.stroke();
    }
    // Mottled grime & scratches
    for (let i = 0; i < 45; i++) {
      const x = (i * 73) % 256;
      const y = (i * 47) % 256;
      g.fillStyle = i % 2 === 0 ? 'rgba(25,14,8,0.18)' : 'rgba(184,132,88,0.12)';
      g.beginPath();
      g.arc(x, y, 10 + (i % 18), 0, Math.PI * 2);
      g.fill();
    }
    return toTex(c);
  })();

  // 2. Tier 1: Canvas foraging pack
  const scavengerPack = (() => {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#978362';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(42,32,20,0.16)';
    g.lineWidth = 1.5;
    for (let i = 0; i < 256; i += 8) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, 256);
      g.moveTo(0, i);
      g.lineTo(256, i);
      g.stroke();
    }
    g.fillStyle = '#6c492e';
    g.fillRect(46, 0, 24, 256);
    g.fillRect(186, 0, 24, 256);
    g.strokeStyle = '#1e130c';
    g.lineWidth = 3;
    g.strokeRect(46, 0, 24, 256);
    g.strokeRect(186, 0, 24, 256);
    return toTex(c);
  })();

  // 3. Tier 1: Small wooden buckler planks
  const bucklerWood = (() => {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#755336';
    g.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) {
      g.fillStyle = (x / 32) % 2 === 0 ? '#785638' : '#65462c';
      g.fillRect(x, 0, 32, 256);
      g.strokeStyle = '#1e140d';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 256);
      g.stroke();
    }
    g.strokeStyle = '#5a5d62';
    g.lineWidth = 22;
    g.beginPath();
    g.arc(128, 128, 115, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = '#181412';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(128, 128, 104, 0, Math.PI * 2);
    g.stroke();
    return toTex(c);
  })();

  // 4. Tier 2: Diamond-quilted saddle-brown leather
  const quiltedLeather = (() => {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#855335';
    g.fillRect(0, 0, 256, 256);
    const step = 32;
    for (let y = -step; y < 256 + step; y += step) {
      for (let x = -step; x < 256 + step; x += step) {
        const gr = g.createRadialGradient(x + step * 0.5, y + step * 0.45, 2, x + step * 0.5, y + step * 0.5, step * 0.65);
        gr.addColorStop(0, 'rgba(176,120,76,0.34)');
        gr.addColorStop(1, 'rgba(32,16,8,0.28)');
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x + step * 0.5, y);
        g.lineTo(x + step, y + step * 0.5);
        g.lineTo(x + step * 0.5, y + step);
        g.lineTo(x, y + step * 0.5);
        g.closePath();
        g.fill();
      }
    }
    g.strokeStyle = '#2a180d';
    g.lineWidth = 2.6;
    for (let i = -256; i < 512; i += step) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + 256, 256);
      g.moveTo(i + 256, 0);
      g.lineTo(i, 256);
      g.stroke();
    }
    return toTex(c, 1.5, 1.5);
  })();

  // 5. Tier 2: Weathered pine-green ranger cloth
  const forestWool = (() => {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#4e6346';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 55; i++) {
      const x = (i * 89) % 256;
      const y = (i * 59) % 256;
      const r = 16 + (i % 24);
      const gr = g.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, i % 2 === 0 ? 'rgba(30,44,24,0.22)' : 'rgba(122,146,102,0.16)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const dirt = g.createLinearGradient(0, 175, 0, 256);
    dirt.addColorStop(0, 'rgba(54,42,26,0)');
    dirt.addColorStop(1, 'rgba(62,48,28,0.52)');
    g.fillStyle = dirt;
    g.fillRect(0, 175, 256, 81);
    return toTex(c);
  })();

  // 6. Tier 2: Oak iron-rimmed round shield
  const oakRoundShield = (() => {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#7e5938';
    g.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) {
      g.fillStyle = (x / 32) % 2 === 0 ? '#845d3b' : '#704d30';
      g.fillRect(x, 0, 32, 256);
      g.strokeStyle = '#24170d';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 256);
      g.stroke();
    }
    g.strokeStyle = '#7a8088';
    g.lineWidth = 26;
    g.beginPath();
    g.arc(128, 128, 113, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = '#1b1818';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(128, 128, 100, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillStyle = '#b6bcc4';
      g.beginPath();
      g.arc(128 + Math.cos(a) * 113, 128 + Math.sin(a) * 113, 4.5, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#1a1818';
      g.lineWidth = 2;
      g.stroke();
    }
    return toTex(c);
  })();

  // 7. Tier 3: Battle-worn hammered gunmetal steel
  const hammeredSteel = (() => {
    const [c, g] = makeCanvas(256, 256);
    const gr = g.createLinearGradient(0, 0, 256, 256);
    gr.addColorStop(0, '#9aa1ab');
    gr.addColorStop(0.5, '#7c838d');
    gr.addColorStop(1, '#686f78');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 65; i++) {
      const x = (i * 97) % 256;
      const y = (i * 53) % 256;
      const r = 12 + (i % 20);
      const rg = g.createRadialGradient(x, y, 1, x, y, r);
      rg.addColorStop(0, i % 3 === 0 ? 'rgba(235,242,250,0.16)' : 'rgba(34,38,44,0.18)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Battle scratches & subtle rust wear
    g.strokeStyle = 'rgba(28,30,36,0.45)';
    g.lineWidth = 2.2;
    for (let i = 0; i < 18; i++) {
      const x = (i * 67 + 14) % 230;
      const y = (i * 83 + 22) % 230;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 24, y - 14 + (i % 10));
      g.stroke();
    }
    return toTex(c);
  })();

  // 8. Tier 3: Worn oxblood-crimson wool cape
  const oxbloodCape = (() => {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#76312d';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 45; i++) {
      const x = (i * 71) % 256;
      const y = (i * 43) % 256;
      const r = 18 + (i % 24);
      const gr = g.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, i % 2 === 0 ? 'rgba(42,14,12,0.24)' : 'rgba(154,72,58,0.14)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const mud = g.createLinearGradient(0, 175, 0, 256);
    mud.addColorStop(0, 'rgba(64,46,32,0)');
    mud.addColorStop(1, 'rgba(72,52,34,0.56)');
    g.fillStyle = mud;
    g.fillRect(0, 175, 256, 81);
    return toTex(c);
  })();

  // 9. Tier 3: Battle-dented steel heater shield face
  const ironHeaterShield = (() => {
    const [c, g] = makeCanvas(256, 256);
    const gr = g.createLinearGradient(0, 0, 256, 256);
    gr.addColorStop(0, '#9fa6b0');
    gr.addColorStop(0.5, '#7c838d');
    gr.addColorStop(1, '#5d636c');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    // Centre vertical bevel ridge highlight
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(0, 0, 128, 256);
    g.strokeStyle = '#24272d';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(128, 0);
    g.lineTo(128, 256);
    g.stroke();
    // Crossed sword scars
    g.strokeStyle = '#2a2d33';
    g.lineWidth = 4.5;
    g.beginPath();
    g.moveTo(64, 72);
    g.lineTo(106, 118);
    g.moveTo(98, 76);
    g.lineTo(68, 110);
    g.moveTo(154, 108);
    g.lineTo(206, 148);
    g.stroke();
    return toTex(c);
  })();

  // 10. Tier 4: Obsidian-iron plate with antique bell-bronze filigree & teal Spire runes
  const obsidianRunePlate = (() => {
    const [c, g] = makeCanvas(256, 256);
    const gr = g.createLinearGradient(0, 0, 256, 256);
    gr.addColorStop(0, '#4f5764');
    gr.addColorStop(0.5, '#3b414c');
    gr.addColorStop(1, '#2b303a');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    // Gilded bronze trim bands
    g.fillStyle = '#b99352';
    g.fillRect(0, 0, 256, 16);
    g.fillRect(0, 240, 256, 16);
    g.strokeStyle = '#181412';
    g.lineWidth = 3;
    g.strokeRect(0, 0, 256, 16);
    g.strokeRect(0, 240, 256, 16);
    // Luminous pale-teal Spire rune chevron tracery
    g.strokeStyle = '#7bf0dc';
    g.lineWidth = 3.5;
    g.shadowColor = '#4de8cf';
    g.shadowBlur = 8;
    for (const cy of [74, 148, 206]) {
      g.beginPath();
      g.moveTo(42, cy - 18);
      g.lineTo(128, cy + 16);
      g.lineTo(214, cy - 18);
      g.stroke();
    }
    g.shadowBlur = 0;
    return toTex(c);
  })();

  // 11. Tier 4: Midnight-navy cloak with antique gold embroidered hem border
  const midnightGoldCloak = (() => {
    const [c, g] = makeCanvas(256, 256);
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#2a3754');
    gr.addColorStop(0.75, '#24304a');
    gr.addColorStop(1, '#1d263b');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    // Gold border along left, right and bottom hem
    g.strokeStyle = '#c59d56';
    g.lineWidth = 10;
    g.strokeRect(10, 10, 236, 234);
    g.strokeStyle = '#e5c683';
    g.lineWidth = 2.5;
    g.strokeRect(18, 18, 220, 218);
    // Subtle weathering near hem
    const hemWear = g.createLinearGradient(0, 200, 0, 256);
    hemWear.addColorStop(0, 'rgba(72,56,38,0)');
    hemWear.addColorStop(1, 'rgba(72,56,38,0.34)');
    g.fillStyle = hemWear;
    g.fillRect(0, 200, 256, 56);
    return toTex(c);
  })();

  // 12. Tier 4: Relic Bell Shield face (dark iron + glowing teal rune ring)
  const relicBellShield = (() => {
    const [c, g] = makeCanvas(256, 256);
    const gr = g.createRadialGradient(128, 118, 14, 128, 128, 130);
    gr.addColorStop(0, '#4f5a69');
    gr.addColorStop(0.65, '#343b47');
    gr.addColorStop(1, '#232832');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    // Luminous pale-teal circular rune halo behind the 3D sculpted bell
    g.strokeStyle = '#7bf0dc';
    g.lineWidth = 5;
    g.shadowColor = '#52ebd3';
    g.shadowBlur = 12;
    g.beginPath();
    g.arc(128, 118, 66, 0, Math.PI * 2);
    g.stroke();
    // Cardinal rune ticks
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.moveTo(128 + Math.cos(a) * 68, 118 + Math.sin(a) * 68);
      g.lineTo(128 + Math.cos(a) * 84, 118 + Math.sin(a) * 84);
      g.stroke();
    }
    g.shadowBlur = 0;
    return toTex(c);
  })();

  // 13. Tier 4: Relic sword steel blade with luminous teal fuller
  const relicBlade = (() => {
    const [c, g] = makeCanvas(128, 256);
    const gr = g.createLinearGradient(0, 0, 128, 0);
    gr.addColorStop(0, '#7c8796');
    gr.addColorStop(0.45, '#cfd8e4');
    gr.addColorStop(0.55, '#a2aebf');
    gr.addColorStop(1, '#dde6f0');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 256);
    g.strokeStyle = '#7bf0dc';
    g.lineWidth = 10;
    g.shadowColor = '#52ebd3';
    g.shadowBlur = 10;
    g.beginPath();
    g.moveTo(64, 22);
    g.lineTo(64, 218);
    g.stroke();
    g.shadowBlur = 0;
    return toTex(c);
  })();

  cachedGearTextures = {
    patchworkLeather,
    scavengerPack,
    bucklerWood,
    quiltedLeather,
    forestWool,
    oakRoundShield,
    hammeredSteel,
    oxbloodCape,
    ironHeaterShield,
    obsidianRunePlate,
    midnightGoldCloak,
    relicBellShield,
    relicBlade,
  };
  return cachedGearTextures;
}

// =============================================================================
// SHARED GEOMETRY HELPERS (ALL COORDS IN 1.65 m HERO T-POSE METRES)
// =============================================================================

function meshPart(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  at: [number, number, number] = [0, 0, 0],
  outline = 0.011,
  rot?: [number, number, number],
  scale?: [number, number, number]
): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...at);
  if (rot) m.rotation.set(...rot);
  if (scale) m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  if (outline > 0) attachInkOutline(m, outline, 0x161112, 0.018);
  return m;
}

/**
 * Curved torso shell built from an elliptical loft profile (y, rx, rz, zCenter).
 * Fits hero_master.glb's measured torso cross-section cleanly with no bulky cylinder gaps.
 */
function createTorsoShellGeometry(
  profile: Array<{ y: number; rx: number; rz: number; zc: number }>,
  radialSegs = 22
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const yMin = profile[0].y;
  const yMax = profile[profile.length - 1].y;
  const span = Math.max(0.001, yMax - yMin);

  for (let r = 0; r < profile.length; r++) {
    const { y, rx, rz, zc } = profile[r];
    const v = (y - yMin) / span;
    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const a = u * Math.PI * 2;
      positions.push(Math.sin(a) * rx, y, zc + Math.cos(a) * rz);
      uvs.push(u, v);
    }
  }
  const stride = radialSegs + 1;
  for (let r = 0; r < profile.length - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved draped cape mesh hanging from the shoulders down the back, flaring outward so legs
 * clear it during running and rolling. Named `cloak_pivot` so the game can add gentle run sway.
 */
function buildDrapedCape(params: {
  material: THREE.Material;
  collarMat?: THREE.Material;
  claspMat: THREE.Material;
  length?: number;
  topWidth?: number;
  bottomWidth?: number;
  zClear?: number;
}): THREE.Group {
  const { material, collarMat = material, claspMat, length = 0.72, topWidth = 0.20, bottomWidth = 0.34, zClear = 0.135 } = params;
  const root = new THREE.Group();

  // Shoulder mantle / collar band sitting cleanly around y=1.18
  const mantle = meshPart(
    new THREE.TorusGeometry(0.155, 0.036, 8, 20),
    collarMat,
    [0, 1.175, 0.005],
    0.01,
    [Math.PI / 2 + 0.08, 0, 0],
    [1.12, 0.96, 1.0]
  );
  root.add(mantle);

  // Twin brooches / clasps at the front collarbone
  for (const sx of [-1, 1]) {
    const clasp = meshPart(
      new THREE.CylinderGeometry(0.025, 0.025, 0.016, 12),
      claspMat,
      [sx * 0.115, 1.155, 0.125],
      0.007,
      [Math.PI / 2 - 0.18, 0, 0]
    );
    root.add(clasp);
  }

  // Draped cloth sheet pivoted at the upper back so it can tilt softly with movement speed
  const pivot = new THREE.Group();
  pivot.name = 'cloak_pivot';
  pivot.position.set(0, 1.16, -zClear);

  const cols = 10;
  const rows = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const w = THREE.MathUtils.lerp(topWidth, bottomWidth, Math.pow(t, 0.85));
    const y = -t * length;
    // Gentle outward sweep backward so running thighs & heels clear the hem without clipping stowed shield
    const zBack = -t * 0.075 - Math.sin(t * Math.PI) * 0.012;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const sx = (u - 0.5) * 2; // -1 .. +1
      // Wrap slightly around sides at top, ripple softly into folds at bottom hem
      const wrapZ = sx * sx * (0.045 * (1 - t * 0.45));
      const foldZ = Math.sin(u * Math.PI * 4) * 0.012 * t;
      // Subtle weathered scalloped hem
      const hemDip = r === rows ? (Math.sin(u * Math.PI * 5) * 0.018 - (1 - sx * sx) * 0.03) : 0;
      positions.push(sx * w, y + hemDip, zBack + wrapZ + foldZ);
      uvs.push(u, 1 - t);
    }
  }
  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = (r + 1) * stride + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const capeMesh = new THREE.Mesh(geo, material);
  capeMesh.castShadow = true;
  capeMesh.receiveShadow = true;
  pivot.add(capeMesh);
  root.add(pivot);
  return root;
}

/**
 * Curved heater/kite shield shape extruded smoothly (front face +Z, straps -Z).
 */
function createHeaterShieldGeometry(width: number, height: number, depth: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, hh * 0.88);
  shape.quadraticCurveTo(0, hh * 1.04, hw, hh * 0.88);
  shape.lineTo(hw * 0.96, hh * 0.18);
  shape.quadraticCurveTo(hw * 0.78, -hh * 0.62, 0, -hh);
  shape.quadraticCurveTo(-hw * 0.78, -hh * 0.62, -hw * 0.96, hh * 0.18);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -depth * 0.5);
  // Normalize UVs to 0..1 across shield face so shield textures centre accurately
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + hw) / width, (pos.getY(i) + hh) / height);
    }
    uv.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Open-faced helmet dome + brim + rear neck guard sized directly to hero_master.glb's head
 * (Head centre ~(0, 1.46, 0.005), half-width 0.195, half-depth 0.185).
 */
function buildOpenHelmetBase(params: {
  domeMat: THREE.Material;
  trimMat: THREE.Material;
  cheekMat?: THREE.Material;
  withNasal?: boolean;
  withRidge?: boolean;
  withWings?: boolean;
  gemMat?: THREE.Material;
}): THREE.Group {
  const { domeMat, trimMat, cheekMat = domeMat, withNasal = false, withRidge = false, withWings = false, gemMat } = params;
  const g = new THREE.Group();
  const hy = 1.455;
  const hz = 0.004;

  // Main upper skull dome covering crown and back of hair cleanly
  const dome = meshPart(
    new THREE.SphereGeometry(0.228, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    domeMat,
    [0, hy, hz],
    0.012,
    [-0.08, 0, 0],
    [1.02, 1.0, 1.01]
  );
  g.add(dome);

  // Rear & side neck apron wrapping lower back of head down to nape (open across +Z face)
  const apronGeo = new THREE.SphereGeometry(0.226, 20, 10, Math.PI * 0.80, Math.PI * 1.40, Math.PI * 0.42, Math.PI * 0.44);
  const apron = meshPart(apronGeo, cheekMat, [0, hy, hz], 0.011, [0, 0, 0], [1.03, 1.04, 1.03]);
  g.add(apron);

  // Riveted brow rim band encircling the helmet
  const brow = meshPart(
    new THREE.TorusGeometry(0.228, 0.018, 8, 26),
    trimMat,
    [0, hy + 0.015, hz + 0.004],
    0.009,
    [Math.PI / 2 - 0.08, 0, 0],
    [1.02, 1.01, 1.0]
  );
  g.add(brow);

  // Cheek guards framing the jaw cleanly on left & right
  for (const sx of [-1, 1]) {
    const cheek = meshPart(
      new THREE.BoxGeometry(0.036, 0.145, 0.105),
      cheekMat,
      [sx * 0.214, hy - 0.055, hz + 0.042],
      0.008,
      [0, sx * -0.18, sx * -0.1]
    );
    g.add(cheek);
  }

  // Central crest ridge (front to back)
  if (withRidge) {
    const ridge = meshPart(
      new THREE.TorusGeometry(0.232, 0.018, 6, 20, Math.PI * 0.94),
      trimMat,
      [0, hy, hz],
      0.008,
      [0, Math.PI / 2, 0.08]
    );
    g.add(ridge);
  }

  // Vertical nasal bar descending cleanly over the nose bridge
  if (withNasal) {
    const nasal = meshPart(
      new THREE.BoxGeometry(0.032, 0.138, 0.022),
      trimMat,
      [0, hy - 0.042, hz + 0.226],
      0.007,
      [0.08, 0, 0]
    );
    g.add(nasal);
  }

  // Swept bronze cheek-wings for Tier 4 Relic Warden
  if (withWings) {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(0.055, 0.04);
    wingShape.lineTo(0.095, 0.18);
    wingShape.lineTo(0.042, 0.13);
    wingShape.lineTo(0.018, 0.15);
    wingShape.lineTo(-0.012, 0.03);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 1,
    });
    for (const sx of [-1, 1]) {
      const wing = meshPart(
        wingGeo,
        trimMat,
        [sx * 0.222, hy + 0.025, hz + 0.02],
        0.007,
        [-0.22, sx > 0 ? 0.25 : Math.PI - 0.25, sx * -0.12]
      );
      g.add(wing);
    }
  }

  // Faceted pale-teal brow runestone jewel
  if (gemMat) {
    const bezel = meshPart(
      new THREE.OctahedronGeometry(0.034, 0),
      trimMat,
      [0, hy + 0.048, hz + 0.224],
      0.006,
      [0, 0, 0],
      [0.85, 1.25, 0.42]
    );
    const gem = meshPart(
      new THREE.OctahedronGeometry(0.024, 0),
      gemMat,
      [0, hy + 0.048, hz + 0.232],
      0,
      [0, 0, 0],
      [0.75, 1.15, 0.4]
    );
    g.add(bezel, gem);
  }

  return g;
}

/**
 * Layered curved shoulder pauldron hugging hero_master.glb's shoulder (`±0.22, 1.14, -0.008`).
 */
function buildLayeredPauldron(
  side: 'Left' | 'Right',
  plateMat: THREE.Material,
  trimMat: THREE.Material,
  layers = 2,
  furMat?: THREE.Material
): THREE.Group {
  const sx = side === 'Left' ? 1 : -1;
  const g = new THREE.Group();
  const baseX = sx * 0.222;
  const baseY = 1.135;
  const baseZ = -0.008;

  // Main upper dome cap
  const cap = meshPart(
    new THREE.SphereGeometry(0.106, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    plateMat,
    [baseX, baseY + 0.015, baseZ],
    0.01,
    [0, 0, sx * -0.22],
    [1.14, 0.92, 1.06]
  );
  g.add(cap);

  // Trim rim on main cap
  const rim = meshPart(
    new THREE.TorusGeometry(0.103, 0.012, 6, 18),
    trimMat,
    [baseX + sx * 0.004, baseY + 0.01, baseZ],
    0.006,
    [Math.PI / 2, sx * 0.22, 0],
    [1.14, 1.06, 1.0]
  );
  g.add(rim);

  // Lower overlapping lames hugging the upper arm
  for (let i = 1; i < layers; i++) {
    const lame = meshPart(
      new THREE.CylinderGeometry(0.088 - i * 0.004, 0.095 - i * 0.004, 0.052, 14, 1, false, -Math.PI * 0.65, Math.PI * 1.3),
      i % 2 === 1 ? plateMat : trimMat,
      [baseX + sx * (0.048 * i), baseY - 0.006 * i, baseZ],
      0.008,
      [0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI / 2]
    );
    g.add(lame);
  }

  // Optional fur collar tuft tucked under the inner edge (Tier 2 Woodsman)
  if (furMat) {
    for (let k = -1; k <= 1; k++) {
      const tuft = meshPart(
        new THREE.SphereGeometry(0.036, 8, 6),
        furMat,
        [baseX - sx * 0.068, baseY + 0.045, baseZ + k * 0.042],
        0.006,
        undefined,
        [1.0, 0.72, 0.9]
      );
      g.add(tuft);
    }
  }

  return g;
}

/**
 * Forearm vambrace / bracer centred accurately on hero_master.glb's forearm (`±0.455, 1.125, -0.016`).
 */
function buildForearmGuard(
  side: 'Left' | 'Right',
  bodyMat: THREE.Material,
  cuffMat: THREE.Material,
  withElbowCouter = false
): THREE.Group {
  const sx = side === 'Left' ? 1 : -1;
  const g = new THREE.Group();
  const y = 1.125;
  const z = -0.016;

  // Main tapered tube along X with generous upper-cuff clearance over the elbow/sleeve
  const sleeve = meshPart(
    new THREE.CylinderGeometry(0.064, 0.055, 0.155, 14),
    bodyMat,
    [sx * 0.456, y, z],
    0.009,
    [0, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2]
  );
  g.add(sleeve);

  // Wrist & elbow cuff rings
  for (const offset of [-0.068, 0.068]) {
    const ring = meshPart(
      new THREE.TorusGeometry(offset > 0 ? 0.056 : 0.064, 0.009, 6, 16),
      cuffMat,
      [sx * (0.456 + offset), y, z],
      0.005,
      [0, Math.PI / 2, 0]
    );
    g.add(ring);
  }

  // Optional sculpted elbow guard
  if (withElbowCouter) {
    const couter = meshPart(
      new THREE.SphereGeometry(0.058, 10, 8),
      cuffMat,
      [sx * 0.368, y, z - 0.022],
      0.007,
      undefined,
      [0.95, 1.08, 0.88]
    );
    g.add(couter);
  }

  return g;
}

/**
 * Hand gauntlet plate / fingerless glove back centred on hero_master.glb's hand (`±0.585, 1.132, 0.005`).
 */
function buildHandGuard(side: 'Left' | 'Right', mat: THREE.Material, knuckleMat: THREE.Material): THREE.Group {
  const sx = side === 'Left' ? 1 : -1;
  const g = new THREE.Group();
  const plate = meshPart(
    new THREE.BoxGeometry(0.092, 0.032, 0.088),
    mat,
    [sx * 0.592, 1.152, 0.006],
    0.006
  );
  const knuckles = meshPart(
    new THREE.BoxGeometry(0.024, 0.026, 0.092),
    knuckleMat,
    [sx * 0.635, 1.154, 0.006],
    0.005
  );
  g.add(plate, knuckles);
  return g;
}

/**
 * Shin greave + knee guard centred accurately on hero_master.glb's shin (`±0.145, 0.24, -0.025`).
 */
function buildShinGreave(
  side: 'Left' | 'Right',
  greaveMat: THREE.Material,
  strapMat: THREE.Material,
  kneeMat: THREE.Material | null,
  height = 0.245,
  yCenter = 0.245
): THREE.Group {
  const sx = side === 'Left' ? 1 : -1;
  const g = new THREE.Group();
  const x = sx * 0.145;
  const z = -0.024;

  const tube = meshPart(
    new THREE.CylinderGeometry(0.094, 0.082, height, 14),
    greaveMat,
    [x, yCenter, z],
    0.01,
    undefined,
    [0.98, 1.0, 1.06]
  );
  g.add(tube);

  // Horizontal leather/metal straps
  for (const dy of [-height * 0.28, height * 0.28]) {
    const strap = meshPart(
      new THREE.TorusGeometry(0.088, 0.011, 6, 16),
      strapMat,
      [x, yCenter + dy, z],
      0.006,
      [Math.PI / 2, 0, 0],
      [0.99, 1.08, 1.0]
    );
    g.add(strap);
  }

  // Raised front knee cop / knee pad at knee height (y ≈ 0.375, z ≈ +0.068)
  if (kneeMat) {
    const knee = meshPart(
      new THREE.SphereGeometry(0.068, 12, 10),
      kneeMat,
      [x - sx * 0.005, 0.378, 0.066],
      0.008,
      undefined,
      [1.02, 1.12, 0.62]
    );
    g.add(knee);
  }

  return g;
}

/**
 * Armored sabaton toe cap on LeftFoot / RightFoot.
 */
function buildSabatonCap(side: 'Left' | 'Right', plateMat: THREE.Material, trimMat: THREE.Material): THREE.Group {
  const sx = side === 'Left' ? 1 : -1;
  const g = new THREE.Group();
  const cap = meshPart(
    new THREE.SphereGeometry(0.074, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    plateMat,
    [sx * 0.188, 0.026, 0.078],
    0.008,
    [0.14, 0, 0],
    [0.98, 0.85, 1.38]
  );
  const band = meshPart(
    new THREE.BoxGeometry(0.132, 0.028, 0.036),
    trimMat,
    [sx * 0.185, 0.062, 0.048],
    0.006,
    [0.32, 0, 0]
  );
  g.add(cap, band);
  return g;
}

/**
 * Belt + layered hip tassets attached to `Hips` (around y = 0.72..0.82).
 */
function buildBeltAndTassets(params: {
  beltMat: THREE.Material;
  buckleMat: THREE.Material;
  tassetMat: THREE.Material;
  tassetTrimMat?: THREE.Material;
  pouches?: boolean;
}): THREE.Group {
  const { beltMat, buckleMat, tassetMat, tassetTrimMat = buckleMat, pouches = false } = params;
  const g = new THREE.Group();

  const belt = meshPart(
    new THREE.TorusGeometry(0.205, 0.024, 8, 24),
    beltMat,
    [0, 0.805, 0.018],
    0.008,
    [Math.PI / 2, 0, 0],
    [1.05, 0.82, 1.0]
  );
  const buckle = meshPart(
    new THREE.BoxGeometry(0.064, 0.056, 0.024),
    buckleMat,
    [0, 0.805, 0.188],
    0.006
  );
  g.add(belt, buckle);

  // Layered hip tasset plates flaring gently over upper thighs
  for (const sx of [-1, 1]) {
    const tasset = meshPart(
      new THREE.BoxGeometry(0.135, 0.175, 0.032),
      tassetMat,
      [sx * 0.125, 0.695, 0.145],
      0.008,
      [-0.14, sx * 0.34, sx * -0.1]
    );
    const trim = meshPart(
      new THREE.BoxGeometry(0.142, 0.022, 0.036),
      tassetTrimMat,
      [sx * 0.132, 0.618, 0.156],
      0.005,
      [-0.14, sx * 0.34, sx * -0.1]
    );
    const sidePlate = meshPart(
      new THREE.BoxGeometry(0.032, 0.155, 0.135),
      tassetMat,
      [sx * 0.222, 0.70, 0.02],
      0.008,
      [0, 0, sx * -0.16]
    );
    g.add(tasset, trim, sidePlate);
  }

  if (pouches) {
    for (const sx of [-1, 1]) {
      const pouch = meshPart(
        new THREE.BoxGeometry(0.075, 0.085, 0.058),
        beltMat,
        [sx * 0.198, 0.745, 0.088],
        0.007,
        [0, sx * 0.45, 0]
      );
      g.add(pouch);
    }
  }

  return g;
}

/**
 * Custom sword builder (grip at origin, blade along +Y, cutting edge along +X, total length ~0.92 m).
 */
function buildCustomSword(params: {
  bladeMat: THREE.Material;
  guardMat: THREE.Material;
  gripMat: THREE.Material;
  pommelMat: THREE.Material;
  bladeLength?: number;
  bladeWidth?: number;
  guardWidth?: number;
  sweptGuard?: boolean;
  gemMat?: THREE.Material;
}): THREE.Group {
  const {
    bladeMat,
    guardMat,
    gripMat,
    pommelMat,
    bladeLength = 0.78,
    bladeWidth = 0.094,
    guardWidth = 0.24,
    sweptGuard = false,
    gemMat,
  } = params;

  const g = new THREE.Group();
  // Grip centred near origin (-0.11 .. +0.09)
  const grip = meshPart(new THREE.CylinderGeometry(0.020, 0.022, 0.20, 8), gripMat, [0, -0.01, 0], 0.009);
  const pommel = meshPart(new THREE.OctahedronGeometry(0.034, 1), pommelMat, [0, -0.125, 0], 0.008);
  g.add(grip, pommel);

  if (sweptGuard) {
    const centerBlock = meshPart(new THREE.BoxGeometry(0.078, 0.044, 0.052), guardMat, [0, 0.095, 0], 0.009);
    g.add(centerBlock);
    for (const sx of [-1, 1]) {
      const quill = meshPart(
        new THREE.BoxGeometry(guardWidth * 0.46, 0.028, 0.038),
        guardMat,
        [sx * guardWidth * 0.30, 0.115, 0],
        0.008,
        [0, 0, sx * 0.26]
      );
      g.add(quill);
    }
  } else {
    const guard = meshPart(new THREE.BoxGeometry(guardWidth, 0.034, 0.048), guardMat, [0, 0.092, 0], 0.01);
    g.add(guard);
  }

  if (gemMat) {
    const gem = meshPart(new THREE.OctahedronGeometry(0.022, 0), gemMat, [0, 0.098, 0.026], 0, undefined, [0.8, 1.15, 0.45]);
    const gemB = meshPart(new THREE.OctahedronGeometry(0.022, 0), gemMat, [0, 0.098, -0.026], 0, undefined, [0.8, 1.15, 0.45]);
    g.add(gem, gemB);
  }

  // Tapered double-edged blade along +Y
  const hw = bladeWidth * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw * 0.80, bladeLength * 0.78);
  shape.lineTo(0, bladeLength);
  shape.lineTo(-hw * 0.80, bladeLength * 0.78);
  shape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
  });
  bladeGeo.translate(0, 0.105, -0.009);
  const pos = bladeGeo.attributes.position;
  const uv = bladeGeo.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + hw) / bladeWidth, (pos.getY(i) - 0.105) / bladeLength);
    }
    uv.needsUpdate = true;
  }
  const blade = meshPart(bladeGeo, bladeMat, [0, 0, 0], 0.012);
  g.add(blade);
  return g;
}

/**
 * Custom round shield (front face +Z, straps -Z).
 */
function buildRoundShield(params: {
  radius: number;
  frontMat: THREE.Material;
  backMat: THREE.Material;
  rimMat: THREE.Material;
  bossMat: THREE.Material;
  strapMat: THREE.Material;
}): THREE.Group {
  const { radius, frontMat, backMat, rimMat, bossMat, strapMat } = params;
  const g = new THREE.Group();
  const discGeo = new THREE.CylinderGeometry(radius, radius, 0.04, 24);
  discGeo.rotateX(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, [rimMat, frontMat, backMat]);
  disc.castShadow = true;
  disc.receiveShadow = true;
  attachInkOutline(disc, 0.015, 0x161112, 0.016);
  g.add(disc);

  const boss = meshPart(
    new THREE.SphereGeometry(radius * 0.28, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    bossMat,
    [0, 0, 0.016],
    0.01,
    [Math.PI / 2, 0, 0]
  );
  const strap = meshPart(
    new THREE.TorusGeometry(0.065, 0.014, 8, 12, Math.PI),
    strapMat,
    [0, 0, -0.018],
    0,
    [0, Math.PI, 0]
  );
  g.add(boss, strap);
  return g;
}

/**
 * Custom heater shield (front face +Z, straps -Z), with optional sculpted 3D Spire Bell emblem!
 */
function buildHeaterShield(params: {
  faceMat: THREE.Material;
  rimMat: THREE.Material;
  strapMat: THREE.Material;
  width?: number;
  height?: number;
  withBellCrest?: boolean;
  bellMat?: THREE.Material;
  glowMat?: THREE.Material;
}): THREE.Group {
  const { faceMat, rimMat, strapMat, width = 0.46, height = 0.58, withBellCrest = false, bellMat = rimMat, glowMat } = params;
  const g = new THREE.Group();

  const bodyGeo = createHeaterShieldGeometry(width, height, 0.032);
  const body = meshPart(bodyGeo, faceMat, [0, 0, 0], 0.014);
  g.add(body);

  // Raised perimeter frame slightly behind & wider than face for bold riveted iron/bronze border
  const frameGeo = createHeaterShieldGeometry(width + 0.036, height + 0.036, 0.024);
  const frame = meshPart(frameGeo, rimMat, [0, 0, -0.008], 0.012);
  g.add(frame);

  // Back arm strap
  const strap = meshPart(
    new THREE.TorusGeometry(0.068, 0.014, 8, 12, Math.PI),
    strapMat,
    [0, 0.02, -0.022],
    0,
    [0, Math.PI, 0]
  );
  g.add(strap);

  // Iconic 3D Spire Bell crest for Tier 4 Relic Warden!
  if (withBellCrest) {
    const bellGroup = new THREE.Group();
    bellGroup.position.set(0, 0.03, 0.026);
    bellGroup.rotation.z = -0.18;

    const bellCrown = meshPart(new THREE.SphereGeometry(0.036, 12, 8), bellMat, [0, 0.052, 0], 0.006);
    const bellSkirt = meshPart(new THREE.CylinderGeometry(0.032, 0.072, 0.115, 14), bellMat, [0, -0.008, 0], 0.008);
    const bellLip = meshPart(new THREE.TorusGeometry(0.072, 0.012, 8, 16), bellMat, [0, -0.064, 0], 0.006, [Math.PI / 2, 0, 0]);
    const clapper = meshPart(new THREE.SphereGeometry(0.020, 8, 8), bellMat, [0, -0.078, 0.006], 0.005);
    bellGroup.add(bellCrown, bellSkirt, bellLip, clapper);

    if (glowMat) {
      const runeRing = meshPart(new THREE.TorusGeometry(0.115, 0.009, 6, 22), glowMat, [0, 0.015, 0.024], 0);
      g.add(runeRing);
    }
    g.add(bellGroup);
  }

  return g;
}

// =============================================================================
// THE FOUR PROGRESSION-TIER 3D GEAR SETS (+ BASE TIER 0)
// =============================================================================

export const GEAR_SETS: GearSetDef[] = [
  // ---------------------------------------------------------------------------
  // TIER 0: BASE (STARTING RAGS)
  // ---------------------------------------------------------------------------
  {
    id: 'base',
    tier: 0,
    name: 'Starting Rags',
    subtitle: 'Wren’s weathered burlap tunic, rope belt & rusted sword',
    wearables: [],
    buildSword: null,
    buildShield: null,
    buildAxe: null,
  },

  // ---------------------------------------------------------------------------
  // TIER 1: PATCHWORK SCAVENGER
  // ---------------------------------------------------------------------------
  {
    id: 'scavenger',
    tier: 1,
    name: 'Patchwork Scavenger',
    subtitle: 'Stitched leather vest, scrap pauldron, foraging pack & buckler',
    wearables: [
      {
        id: 't1_scarf',
        slot: 'head',
        build: (): WearPart[] => {
          const scarfMat = createToonMaterial({ color: 0x4f5143, rimColor: 0xffe4bc, rimStrength: 0.12 });
          const g = new THREE.Group();
          const wrap = meshPart(
            new THREE.TorusGeometry(0.128, 0.042, 10, 20),
            scarfMat,
            [0, 1.205, 0.006],
            0.011,
            [Math.PI / 2 + 0.1, 0, 0],
            [1.08, 0.96, 1.0]
          );
          const drape = meshPart(
            new THREE.ConeGeometry(0.105, 0.14, 10),
            scarfMat,
            [0, 1.125, 0.118],
            0.009,
            [Math.PI, 0, 0],
            [1.15, 1.0, 0.42]
          );
          g.add(wrap, drape);
          return [{ bone: 'Spine2', object: g }];
        },
      },
      {
        id: 't1_patchwork_vest',
        slot: 'chest',
        hides: ['body_torso'],
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const vestMat = createToonMaterial({ map: tex.patchworkLeather, rimColor: 0xffe5bd, rimStrength: 0.14 });
          const strapMat = createToonMaterial({ color: 0x52341f, rimColor: 0xffe0b5, rimStrength: 0.12 });
          const buckleMat = createToonMaterial({ color: 0x70757d, rimColor: 0xeaf2fa, rimStrength: 0.18 });
          const cordMat = createToonMaterial({ color: 0xb79665, rimColor: 0xfff0d0, rimStrength: 0.12 });
          const g = new THREE.Group();

          const shell = meshPart(
            createTorsoShellGeometry([
              { y: 0.84, rx: 0.195, rz: 0.155, zc: 0.022 },
              { y: 0.94, rx: 0.205, rz: 0.162, zc: 0.020 },
              { y: 1.05, rx: 0.214, rz: 0.156, zc: 0.014 },
              { y: 1.15, rx: 0.195, rz: 0.132, zc: 0.008 },
            ]),
            vestMat,
            [0, 0, 0],
            0.012
          );
          g.add(shell);

          // Diagonal chest strap + iron buckle
          const crossStrap = meshPart(
            new THREE.BoxGeometry(0.36, 0.036, 0.026),
            strapMat,
            [0, 1.01, 0.168],
            0.007,
            [0, 0, 0.56]
          );
          const buckle = meshPart(
            new THREE.BoxGeometry(0.042, 0.044, 0.032),
            buckleMat,
            [0.06, 1.048, 0.174],
            0.005,
            [0, 0, 0.56]
          );
          // Front chest lacing ties
          for (let i = 0; i < 3; i++) {
            const lace = meshPart(
              new THREE.BoxGeometry(0.056, 0.012, 0.018),
              cordMat,
              [0, 0.90 + i * 0.036, 0.176],
              0.004,
              [0, 0, i % 2 === 0 ? 0.28 : -0.28]
            );
            g.add(lace);
          }
          g.add(crossStrap, buckle);
          return [{ bone: 'Spine2', object: g }];
        },
      },
      {
        id: 't1_scrap_pauldron',
        slot: 'shoulders',
        build: (): WearPart[] => {
          const woodMat = createToonMaterial({ color: 0x6e4b30, rimColor: 0xffe2ba, rimStrength: 0.13 });
          const ironMat = createToonMaterial({ color: 0x696f78, rimColor: 0xe6effa, rimStrength: 0.18 });
          // Asymmetrical single left-shoulder riveted scrap guard matching Tier 1 art
          const left = buildLayeredPauldron('Left', woodMat, ironMat, 2);
          return [{ bone: 'LeftArm', object: left }];
        },
      },
      {
        id: 't1_leather_bracers',
        slot: 'forearms',
        build: (): WearPart[] => {
          const leatherMat = createToonMaterial({ color: 0x6a462b, rimColor: 0xffe2ba, rimStrength: 0.12 });
          const wrapMat = createToonMaterial({ color: 0x9b825d, rimColor: 0xffefd0, rimStrength: 0.1 });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}ForeArm`,
            object: buildForearmGuard(side, leatherMat, wrapMat, false),
          }));
        },
      },
      {
        id: 't1_knee_pads',
        slot: 'shins',
        build: (): WearPart[] => {
          const padMat = createToonMaterial({ color: 0x744d31, rimColor: 0xffe2ba, rimStrength: 0.12 });
          const strapMat = createToonMaterial({ color: 0x452d1c, rimColor: 0xffdeb4, rimStrength: 0.1 });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}Leg`,
            object: buildShinGreave(side, strapMat, strapMat, padMat, 0.14, 0.19),
          }));
        },
      },
      {
        id: 't1_foraging_pack',
        slot: 'back',
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const canvasMat = createToonMaterial({ map: tex.scavengerPack, rimColor: 0xffe7c2, rimStrength: 0.13 });
          const rollMat = createToonMaterial({ color: 0xc2b08d, rimColor: 0xfff4da, rimStrength: 0.12 });
          const leatherMat = createToonMaterial({ color: 0x5c3b24, rimColor: 0xffe0b5, rimStrength: 0.12 });
          const ropeMat = createToonMaterial({ color: 0xb69362, rimColor: 0xfff0d0, rimStrength: 0.12 });
          const g = new THREE.Group();

          // Main pack sack sitting snugly on the back of Spine2
          const sack = meshPart(new THREE.BoxGeometry(0.24, 0.27, 0.115), canvasMat, [0, 0.99, -0.175], 0.011);
          const flap = meshPart(new THREE.BoxGeometry(0.246, 0.085, 0.122), leatherMat, [0, 1.09, -0.175], 0.009);
          // Rolled cloth bedroll strapped across the top of the pack
          const bedroll = meshPart(
            new THREE.CylinderGeometry(0.052, 0.052, 0.29, 12),
            rollMat,
            [0, 1.155, -0.175],
            0.01,
            [0, 0, Math.PI / 2]
          );
          // Bedroll leather tie straps
          for (const sx of [-0.085, 0.085]) {
            const tie = meshPart(
              new THREE.TorusGeometry(0.054, 0.009, 6, 14),
              leatherMat,
              [sx, 1.155, -0.175],
              0.005,
              [0, Math.PI / 2, 0]
            );
            g.add(tie);
          }
          // Coiled hemp rope loop hanging on the left side of the pack
          for (let i = 0; i < 2; i++) {
            const coil = meshPart(
              new THREE.TorusGeometry(0.058, 0.011, 6, 16),
              ropeMat,
              [0.068, 0.895, -0.232 - i * 0.012],
              0.006,
              [0, 0.18, 0],
              [0.72, 1.25, 1.0]
            );
            g.add(coil);
          }
          g.add(sack, flap, bedroll);
          return [{ bone: 'Spine2', object: g }];
        },
      },
    ],
    buildSword: () => {
      const bladeMat = createToonMaterial({ color: 0x878c93, rimColor: 0xf4f8ff, rimStrength: 0.22 });
      const guardMat = createToonMaterial({ color: 0x52565c, rimColor: 0xdce6f4, rimStrength: 0.16 });
      const gripMat = createToonMaterial({ color: 0x9b7c54, rimColor: 0xffe7c2, rimStrength: 0.12 });
      return buildCustomSword({
        bladeMat,
        guardMat,
        gripMat,
        pommelMat: guardMat,
        bladeLength: 0.72,
        bladeWidth: 0.088,
        guardWidth: 0.20,
      });
    },
    buildShield: () => {
      const tex = getGearTextures();
      const frontMat = createToonMaterial({ map: tex.bucklerWood, rimColor: 0xffe4bc, rimStrength: 0.16 });
      const backMat = createToonMaterial({ color: 0x593d27, rimColor: 0xffdeb4, rimStrength: 0.12 });
      const rimMat = createToonMaterial({ color: 0x5c6066, rimColor: 0xe6effa, rimStrength: 0.2 });
      const strapMat = createToonMaterial({ color: 0x6b462c, rimColor: 0xffe0b5, rimStrength: 0.1 });
      return buildRoundShield({
        radius: 0.24,
        frontMat,
        backMat,
        rimMat,
        bossMat: rimMat,
        strapMat,
      });
    },
    buildAxe: null,
  },

  // ---------------------------------------------------------------------------
  // TIER 2: WOODSMAN LEATHER
  // ---------------------------------------------------------------------------
  {
    id: 'woodsman',
    tier: 2,
    name: 'Woodsman Leather',
    subtitle: 'Pine-green ranger hood & cloak, quilted cuirass, oak round shield',
    wearables: [
      {
        id: 't2_ranger_hood',
        slot: 'head',
        hides: ['body_hair'],
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const hoodMat = createToonMaterial({ map: tex.forestWool, rimColor: 0xdce8c8, rimStrength: 0.16 });
          const innerMat = createToonMaterial({ color: 0x1e261c, side: THREE.BackSide, rimStrength: 0 });
          const g = new THREE.Group();
          const hy = 1.46;
          const hz = 0.002;

          // Snug symmetrical ranger cowl open cleanly over +Z face
          const cowlGeo = new THREE.SphereGeometry(0.236, 22, 16, Math.PI * 0.78, Math.PI * 1.44, 0.06, Math.PI * 0.80);
          const cowlOuter = meshPart(cowlGeo, hoodMat, [0, hy, hz - 0.008], 0.012, undefined, [1.02, 1.05, 1.07]);
          const cowlInner = new THREE.Mesh(cowlGeo, innerMat);
          cowlInner.position.set(0, hy, hz - 0.008);
          cowlInner.scale.set(0.99, 1.02, 1.04);

          // Solid top crown cap so no seam shows from above
          const crown = meshPart(
            new THREE.SphereGeometry(0.238, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.44),
            hoodMat,
            [0, hy + 0.008, hz - 0.008],
            0.011,
            [0.14, 0, 0],
            [1.02, 1.04, 1.07]
          );

          // Soft rolled fabric rim framing Wren's face closely
          const rim = meshPart(
            new THREE.TorusGeometry(0.214, 0.024, 10, 24, Math.PI * 1.24),
            hoodMat,
            [0, hy - 0.002, hz + 0.130],
            0.01,
            [0, 0, -Math.PI * 0.12]
          );

          // Soft draped cowl peak resting gently at the back of the head
          const peak = meshPart(
            new THREE.ConeGeometry(0.135, 0.22, 10),
            hoodMat,
            [0, hy + 0.01, hz - 0.220],
            0.011,
            [-Math.PI * 0.62, 0, 0]
          );

          g.add(cowlOuter, cowlInner, crown, rim, peak);
          return [{ bone: 'Head', object: g }];
        },
      },
      {
        id: 't2_quilted_cuirass',
        slot: 'chest',
        hides: ['body_torso'],
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const leatherMat = createToonMaterial({ map: tex.quiltedLeather, rimColor: 0xffe4bc, rimStrength: 0.15 });
          const strapMat = createToonMaterial({ color: 0x52321e, rimColor: 0xffdeb4, rimStrength: 0.12 });
          const brassMat = createToonMaterial({ color: 0xc99c4e, rimColor: 0xfff3c4, rimStrength: 0.26 });
          const g = new THREE.Group();

          const shell = meshPart(
            createTorsoShellGeometry([
              { y: 0.83, rx: 0.198, rz: 0.156, zc: 0.022 },
              { y: 0.94, rx: 0.208, rz: 0.165, zc: 0.020 },
              { y: 1.05, rx: 0.216, rz: 0.158, zc: 0.014 },
              { y: 1.15, rx: 0.198, rz: 0.135, zc: 0.008 },
            ]),
            leatherMat,
            [0, 0, 0],
            0.012
          );
          // Front central brass-buckled leather tabs
          for (let i = 0; i < 3; i++) {
            const tab = meshPart(new THREE.BoxGeometry(0.088, 0.024, 0.022), strapMat, [0, 0.91 + i * 0.056, 0.178], 0.005);
            const clasp = meshPart(new THREE.BoxGeometry(0.028, 0.026, 0.026), brassMat, [0, 0.91 + i * 0.056, 0.181], 0.004);
            g.add(tab, clasp);
          }
          // Cross-chest sword baldric strap
          const baldric = meshPart(
            new THREE.BoxGeometry(0.39, 0.038, 0.026),
            strapMat,
            [0, 1.01, 0.172],
            0.007,
            [0, 0, -0.58]
          );
          g.add(shell, baldric);
          return [
            { bone: 'Spine2', object: g },
            {
              bone: 'Hips',
              object: buildBeltAndTassets({
                beltMat: strapMat,
                buckleMat: brassMat,
                tassetMat: leatherMat,
                tassetTrimMat: strapMat,
                pouches: true,
              }),
            },
          ];
        },
      },
      {
        id: 't2_leather_pauldrons',
        slot: 'shoulders',
        build: (): WearPart[] => {
          const leatherMat = createToonMaterial({ color: 0x825133, rimColor: 0xffe4bc, rimStrength: 0.15 });
          const trimMat = createToonMaterial({ color: 0x563520, rimColor: 0xffdeb4, rimStrength: 0.12 });
          const furMat = createToonMaterial({ color: 0xa69478, rimColor: 0xfff2dc, rimStrength: 0.14 });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}Arm`,
            object: buildLayeredPauldron(side, leatherMat, trimMat, 2, furMat),
          }));
        },
      },
      {
        id: 't2_scout_bracers',
        slot: 'forearms',
        build: (): WearPart[] => {
          const leatherMat = createToonMaterial({ color: 0x7a4c30, rimColor: 0xffe4bc, rimStrength: 0.14 });
          const strapMat = createToonMaterial({ color: 0x4e301d, rimColor: 0xffdeb4, rimStrength: 0.12 });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}ForeArm`,
            object: buildForearmGuard(side, leatherMat, strapMat, false),
          }));
        },
      },
      {
        id: 't2_scout_gloves',
        slot: 'hands',
        build: (): WearPart[] => {
          const gloveMat = createToonMaterial({ color: 0x5a3823, rimColor: 0xffdeb4, rimStrength: 0.12 });
          const trimMat = createToonMaterial({ color: 0x885637, rimColor: 0xffe5bd, rimStrength: 0.14 });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}Hand`,
            object: buildHandGuard(side, gloveMat, trimMat),
          }));
        },
      },
      {
        id: 't2_boot_guards',
        slot: 'shins',
        build: (): WearPart[] => {
          const bootMat = createToonMaterial({ color: 0x6b452c, rimColor: 0xffe0b5, rimStrength: 0.13 });
          const strapMat = createToonMaterial({ color: 0x442a1a, rimColor: 0xffd9a8, rimStrength: 0.12 });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}Leg`,
            object: buildShinGreave(side, bootMat, strapMat, null, 0.22, 0.215),
          }));
        },
      },
      {
        id: 't2_ranger_cloak',
        slot: 'back',
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const cloakMat = createToonMaterial({
            map: tex.forestWool,
            side: THREE.DoubleSide,
            rimColor: 0xdce8c8,
            rimStrength: 0.14,
          });
          const brassMat = createToonMaterial({ color: 0xc99c4e, rimColor: 0xfff3c4, rimStrength: 0.28 });
          return [
            {
              bone: 'Spine2',
              object: buildDrapedCape({
                material: cloakMat,
                claspMat: brassMat,
                length: 0.68,
                topWidth: 0.20,
                bottomWidth: 0.34,
                zClear: 0.132,
              }),
            },
          ];
        },
      },
    ],
    buildSword: () => {
      const bladeMat = createToonMaterial({ color: 0xb2b9c2, rimColor: 0xffffff, rimStrength: 0.28 });
      const guardMat = createToonMaterial({ color: 0x737982, rimColor: 0xebf3ff, rimStrength: 0.22 });
      const gripMat = createToonMaterial({ color: 0x6c4328, rimColor: 0xffe2ba, rimStrength: 0.14 });
      return buildCustomSword({
        bladeMat,
        guardMat,
        gripMat,
        pommelMat: guardMat,
        bladeLength: 0.78,
        bladeWidth: 0.094,
        guardWidth: 0.23,
      });
    },
    buildShield: () => {
      const tex = getGearTextures();
      const frontMat = createToonMaterial({ map: tex.oakRoundShield, rimColor: 0xffe6c0, rimStrength: 0.18 });
      const backMat = createToonMaterial({ color: 0x62432a, rimColor: 0xffdeb4, rimStrength: 0.12 });
      const rimMat = createToonMaterial({ color: 0x7b828b, rimColor: 0xf0f6ff, rimStrength: 0.24 });
      const strapMat = createToonMaterial({ color: 0x5c3923, rimColor: 0xffe0b5, rimStrength: 0.12 });
      return buildRoundShield({
        radius: 0.29,
        frontMat,
        backMat,
        rimMat,
        bossMat: rimMat,
        strapMat,
      });
    },
    buildAxe: null,
  },

  // ---------------------------------------------------------------------------
  // TIER 3: SPIRE IRON PLATE
  // ---------------------------------------------------------------------------
  {
    id: 'spire_iron',
    tier: 3,
    name: 'Spire Iron Plate',
    subtitle: 'Battle-scarred steel nasal helm, breastplate, oxblood cape & heater shield',
    wearables: [
      {
        id: 't3_iron_helm',
        slot: 'head',
        hides: ['body_hair'],
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const steelMat = createToonMaterial({ map: tex.hammeredSteel, rimColor: 0xedf4ff, rimStrength: 0.24 });
          const trimMat = createToonMaterial({ color: 0x595f68, rimColor: 0xdbe7f5, rimStrength: 0.2 });
          return [
            {
              bone: 'Head',
              object: buildOpenHelmetBase({
                domeMat: steelMat,
                trimMat,
                withNasal: true,
                withRidge: true,
              }),
            },
          ];
        },
      },
      {
        id: 't3_steel_breastplate',
        slot: 'chest',
        hides: ['body_torso'],
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const steelMat = createToonMaterial({ map: tex.hammeredSteel, rimColor: 0xedf4ff, rimStrength: 0.24 });
          const darkSteelMat = createToonMaterial({ color: 0x4c525b, rimColor: 0xd8e4f2, rimStrength: 0.18 });
          const leatherMat = createToonMaterial({ color: 0x5e3b24, rimColor: 0xffe0b5, rimStrength: 0.12 });
          const g = new THREE.Group();

          // Contoured hammered steel cuirass
          const cuirass = meshPart(
            createTorsoShellGeometry([
              { y: 0.84, rx: 0.198, rz: 0.156, zc: 0.022 },
              { y: 0.95, rx: 0.214, rz: 0.168, zc: 0.022 },
              { y: 1.07, rx: 0.222, rz: 0.162, zc: 0.015 },
              { y: 1.16, rx: 0.196, rz: 0.135, zc: 0.008 },
            ]),
            steelMat,
            [0, 0, 0],
            0.013
          );
          // Raised front chest keel ridge & gorget collar rim
          const keel = meshPart(new THREE.BoxGeometry(0.026, 0.24, 0.034), darkSteelMat, [0, 1.01, 0.184], 0.006);
          const gorget = meshPart(
            new THREE.TorusGeometry(0.122, 0.026, 8, 18),
            darkSteelMat,
            [0, 1.18, 0.008],
            0.009,
            [Math.PI / 2 + 0.08, 0, 0],
            [1.1, 0.94, 1.0]
          );
          g.add(cuirass, keel, gorget);
          return [
            { bone: 'Spine2', object: g },
            {
              bone: 'Hips',
              object: buildBeltAndTassets({
                beltMat: leatherMat,
                buckleMat: darkSteelMat,
                tassetMat: steelMat,
                tassetTrimMat: darkSteelMat,
                pouches: true,
              }),
            },
          ];
        },
      },
      {
        id: 't3_steel_pauldrons',
        slot: 'shoulders',
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const steelMat = createToonMaterial({ map: tex.hammeredSteel, rimColor: 0xedf4ff, rimStrength: 0.24 });
          const trimMat = createToonMaterial({ color: 0x515761, rimColor: 0xdce7f5, rimStrength: 0.18 });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}Arm`,
            object: buildLayeredPauldron(side, steelMat, trimMat, 3),
          }));
        },
      },
      {
        id: 't3_steel_vambraces',
        slot: 'forearms',
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const steelMat = createToonMaterial({ map: tex.hammeredSteel, rimColor: 0xedf4ff, rimStrength: 0.22 });
          const trimMat = createToonMaterial({ color: 0x4f555e, rimColor: 0xdce7f5, rimStrength: 0.18 });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}ForeArm`,
            object: buildForearmGuard(side, steelMat, trimMat, true),
          }));
        },
      },
      {
        id: 't3_iron_gauntlets',
        slot: 'hands',
        build: (): WearPart[] => {
          const gloveMat = createToonMaterial({ color: 0x4b3527, rimColor: 0xffdeb4, rimStrength: 0.12 });
          const ironMat = createToonMaterial({ color: 0x808792, rimColor: 0xf0f6ff, rimStrength: 0.22 });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}Hand`,
            object: buildHandGuard(side, gloveMat, ironMat),
          }));
        },
      },
      {
        id: 't3_steel_greaves',
        slot: 'shins',
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const steelMat = createToonMaterial({ map: tex.hammeredSteel, rimColor: 0xedf4ff, rimStrength: 0.22 });
          const strapMat = createToonMaterial({ color: 0x523421, rimColor: 0xffdeb4, rimStrength: 0.12 });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}Leg`,
            object: buildShinGreave(side, steelMat, strapMat, steelMat, 0.255, 0.245),
          }));
        },
      },
      {
        id: 't3_sabatons',
        slot: 'feet',
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const steelMat = createToonMaterial({ map: tex.hammeredSteel, rimColor: 0xedf4ff, rimStrength: 0.22 });
          const strapMat = createToonMaterial({ color: 0x4e3220, rimColor: 0xffdeb4, rimStrength: 0.12 });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}Foot`,
            object: buildSabatonCap(side, steelMat, strapMat),
          }));
        },
      },
      {
        id: 't3_oxblood_cape',
        slot: 'back',
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const capeMat = createToonMaterial({
            map: tex.oxbloodCape,
            side: THREE.DoubleSide,
            rimColor: 0xffc8b5,
            rimStrength: 0.16,
          });
          const broochMat = createToonMaterial({ color: 0x8a919b, rimColor: 0xf4f8ff, rimStrength: 0.26 });
          return [
            {
              bone: 'Spine2',
              object: buildDrapedCape({
                material: capeMat,
                claspMat: broochMat,
                length: 0.74,
                topWidth: 0.21,
                bottomWidth: 0.36,
                zClear: 0.135,
              }),
            },
          ];
        },
      },
    ],
    buildSword: () => {
      const tex = getGearTextures();
      const bladeMat = createToonMaterial({ map: tex.hammeredSteel, rimColor: 0xffffff, rimStrength: 0.3 });
      const guardMat = createToonMaterial({ color: 0x676d77, rimColor: 0xedf4ff, rimStrength: 0.24 });
      const gripMat = createToonMaterial({ color: 0x4d3121, rimColor: 0xffdeb4, rimStrength: 0.14 });
      return buildCustomSword({
        bladeMat,
        guardMat,
        gripMat,
        pommelMat: guardMat,
        bladeLength: 0.82,
        bladeWidth: 0.10,
        guardWidth: 0.25,
      });
    },
    buildShield: () => {
      const tex = getGearTextures();
      const faceMat = createToonMaterial({ map: tex.ironHeaterShield, rimColor: 0xedf4ff, rimStrength: 0.24 });
      const rimMat = createToonMaterial({ color: 0x525861, rimColor: 0xdbe7f5, rimStrength: 0.2 });
      const strapMat = createToonMaterial({ color: 0x523421, rimColor: 0xffdeb4, rimStrength: 0.12 });
      return buildHeaterShield({
        faceMat,
        rimMat,
        strapMat,
        width: 0.44,
        height: 0.56,
      });
    },
    buildAxe: null,
  },

  // ---------------------------------------------------------------------------
  // TIER 4: RELIC WARDEN
  // ---------------------------------------------------------------------------
  {
    id: 'relic_warden',
    tier: 4,
    name: 'Relic Warden',
    subtitle: 'Obsidian-iron & bell-bronze rune plate, winged helm & Spire Bell shield',
    wearables: [
      {
        id: 't4_warden_helm',
        slot: 'head',
        hides: ['body_hair'],
        build: (): WearPart[] => {
          const obsidianMat = createToonMaterial({ color: 0x3b424e, rimColor: 0x9cf0e0, rimStrength: 0.26 });
          const bronzeMat = createToonMaterial({
            color: 0xc89d54,
            emissive: 0x2a1b04,
            emissiveIntensity: 0.25,
            rimColor: 0xfff2b8,
            rimStrength: 0.34,
          });
          const runeGemMat = createToonMaterial({
            color: 0x7ef2de,
            emissive: 0x45e8ce,
            emissiveIntensity: 0.85,
            rimColor: 0xffffff,
            rimStrength: 0.5,
          });
          return [
            {
              bone: 'Head',
              object: buildOpenHelmetBase({
                domeMat: obsidianMat,
                trimMat: bronzeMat,
                cheekMat: obsidianMat,
                withRidge: true,
                withWings: true,
                gemMat: runeGemMat,
              }),
            },
          ];
        },
      },
      {
        id: 't4_relic_cuirass',
        slot: 'chest',
        hides: ['body_torso'],
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const plateMat = createToonMaterial({ map: tex.obsidianRunePlate, rimColor: 0x8ef0de, rimStrength: 0.26 });
          const obsidianMat = createToonMaterial({ color: 0x3a414d, rimColor: 0x98eee0, rimStrength: 0.24 });
          const bronzeMat = createToonMaterial({
            color: 0xc89d54,
            emissive: 0x261804,
            emissiveIntensity: 0.22,
            rimColor: 0xfff2b8,
            rimStrength: 0.34,
          });
          const leatherMat = createToonMaterial({ color: 0x4c3020, rimColor: 0xffe0b5, rimStrength: 0.14 });
          const g = new THREE.Group();

          const cuirass = meshPart(
            createTorsoShellGeometry([
              { y: 0.84, rx: 0.200, rz: 0.158, zc: 0.022 },
              { y: 0.95, rx: 0.218, rz: 0.170, zc: 0.022 },
              { y: 1.07, rx: 0.226, rz: 0.165, zc: 0.015 },
              { y: 1.16, rx: 0.198, rz: 0.136, zc: 0.008 },
            ]),
            plateMat,
            [0, 0, 0],
            0.013
          );
          // Sculpted antique bronze chest chevron crest
          for (const sx of [-1, 1]) {
            const crest = meshPart(
              new THREE.BoxGeometry(0.115, 0.022, 0.026),
              bronzeMat,
              [sx * 0.048, 1.045, 0.182],
              0.005,
              [0, sx * -0.18, sx * 0.42]
            );
            g.add(crest);
          }
          const gorget = meshPart(
            new THREE.TorusGeometry(0.126, 0.026, 8, 20),
            bronzeMat,
            [0, 1.18, 0.008],
            0.009,
            [Math.PI / 2 + 0.08, 0, 0],
            [1.12, 0.95, 1.0]
          );
          g.add(cuirass, gorget);
          return [
            { bone: 'Spine2', object: g },
            {
              bone: 'Hips',
              object: buildBeltAndTassets({
                beltMat: leatherMat,
                buckleMat: bronzeMat,
                tassetMat: obsidianMat,
                tassetTrimMat: bronzeMat,
                pouches: false,
              }),
            },
          ];
        },
      },
      {
        id: 't4_warden_pauldrons',
        slot: 'shoulders',
        build: (): WearPart[] => {
          const obsidianMat = createToonMaterial({ color: 0x3b424e, rimColor: 0x9cf0e0, rimStrength: 0.26 });
          const bronzeMat = createToonMaterial({
            color: 0xc89d54,
            emissive: 0x261804,
            emissiveIntensity: 0.22,
            rimColor: 0xfff2b8,
            rimStrength: 0.34,
          });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}Arm`,
            object: buildLayeredPauldron(side, obsidianMat, bronzeMat, 3),
          }));
        },
      },
      {
        id: 't4_relic_vambraces',
        slot: 'forearms',
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const plateMat = createToonMaterial({ map: tex.obsidianRunePlate, rimColor: 0x9cf0e0, rimStrength: 0.26 });
          const bronzeMat = createToonMaterial({
            color: 0xc89d54,
            emissive: 0x261804,
            emissiveIntensity: 0.22,
            rimColor: 0xfff2b8,
            rimStrength: 0.34,
          });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}ForeArm`,
            object: buildForearmGuard(side, plateMat, bronzeMat, true),
          }));
        },
      },
      {
        id: 't4_relic_gauntlets',
        slot: 'hands',
        build: (): WearPart[] => {
          const obsidianMat = createToonMaterial({ color: 0x3b424e, rimColor: 0x9cf0e0, rimStrength: 0.24 });
          const bronzeMat = createToonMaterial({ color: 0xc89d54, rimColor: 0xfff2b8, rimStrength: 0.32 });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}Hand`,
            object: buildHandGuard(side, obsidianMat, bronzeMat),
          }));
        },
      },
      {
        id: 't4_relic_greaves',
        slot: 'shins',
        build: (): WearPart[] => {
          const obsidianMat = createToonMaterial({ color: 0x3b424e, rimColor: 0x9cf0e0, rimStrength: 0.24 });
          const bronzeMat = createToonMaterial({
            color: 0xc89d54,
            emissive: 0x261804,
            emissiveIntensity: 0.22,
            rimColor: 0xfff2b8,
            rimStrength: 0.34,
          });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}Leg`,
            object: buildShinGreave(side, obsidianMat, bronzeMat, bronzeMat, 0.26, 0.245),
          }));
        },
      },
      {
        id: 't4_relic_sabatons',
        slot: 'feet',
        build: (): WearPart[] => {
          const obsidianMat = createToonMaterial({ color: 0x3b424e, rimColor: 0x9cf0e0, rimStrength: 0.24 });
          const bronzeMat = createToonMaterial({ color: 0xc89d54, rimColor: 0xfff2b8, rimStrength: 0.32 });
          return (['Left', 'Right'] as const).map((side) => ({
            bone: `${side}Foot`,
            object: buildSabatonCap(side, obsidianMat, bronzeMat),
          }));
        },
      },
      {
        id: 't4_warden_cloak',
        slot: 'back',
        build: (): WearPart[] => {
          const tex = getGearTextures();
          const cloakMat = createToonMaterial({
            map: tex.midnightGoldCloak,
            side: THREE.DoubleSide,
            rimColor: 0xaad8ff,
            rimStrength: 0.18,
          });
          const bronzeMat = createToonMaterial({
            color: 0xc89d54,
            emissive: 0x261804,
            emissiveIntensity: 0.25,
            rimColor: 0xfff2b8,
            rimStrength: 0.34,
          });
          return [
            {
              bone: 'Spine2',
              object: buildDrapedCape({
                material: cloakMat,
                claspMat: bronzeMat,
                length: 0.78,
                topWidth: 0.22,
                bottomWidth: 0.38,
                zClear: 0.136,
              }),
            },
          ];
        },
      },
    ],
    buildSword: () => {
      const tex = getGearTextures();
      const bladeMat = createToonMaterial({
        map: tex.relicBlade,
        emissive: 0x194741,
        emissiveIntensity: 0.35,
        rimColor: 0xaaf8ea,
        rimStrength: 0.36,
      });
      const bronzeMat = createToonMaterial({
        color: 0xcfa356,
        emissive: 0x2b1b04,
        emissiveIntensity: 0.28,
        rimColor: 0xfff3be,
        rimStrength: 0.38,
      });
      const gripMat = createToonMaterial({ color: 0x3f2a22, rimColor: 0xffdeb4, rimStrength: 0.14 });
      const gemMat = createToonMaterial({
        color: 0x7ef2de,
        emissive: 0x45e8ce,
        emissiveIntensity: 0.9,
        rimColor: 0xffffff,
        rimStrength: 0.5,
      });
      return buildCustomSword({
        bladeMat,
        guardMat: bronzeMat,
        gripMat,
        pommelMat: bronzeMat,
        bladeLength: 0.85,
        bladeWidth: 0.104,
        guardWidth: 0.28,
        sweptGuard: true,
        gemMat,
      });
    },
    buildShield: () => {
      const tex = getGearTextures();
      const faceMat = createToonMaterial({
        map: tex.relicBellShield,
        emissive: 0x113631,
        emissiveIntensity: 0.28,
        rimColor: 0x9cf0e0,
        rimStrength: 0.28,
      });
      const bronzeMat = createToonMaterial({
        color: 0xcda155,
        emissive: 0x2b1b04,
        emissiveIntensity: 0.28,
        rimColor: 0xfff3be,
        rimStrength: 0.38,
      });
      const strapMat = createToonMaterial({ color: 0x452d1f, rimColor: 0xffdeb4, rimStrength: 0.12 });
      const glowMat = createToonMaterial({
        color: 0x7ef2de,
        emissive: 0x45e8ce,
        emissiveIntensity: 0.85,
        rimColor: 0xffffff,
        rimStrength: 0.5,
      });
      return buildHeaterShield({
        faceMat,
        rimMat: bronzeMat,
        strapMat,
        width: 0.46,
        height: 0.60,
        withBellCrest: true,
        bellMat: bronzeMat,
        glowMat,
      });
    },
    buildAxe: null,
  },
];
