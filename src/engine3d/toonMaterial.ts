import * as THREE from 'three';
import { WATER_LIGHT, WATER_LIGHT_PARS, waterDefines, waterUniforms } from './waterLight';

let sharedToonGradient: THREE.DataTexture | null = null;

/**
 * 4-step crisp hand-painted toon ramp (deep shadow -> shadow -> midtone -> warm highlight).
 */
export function getToonGradientMap(): THREE.DataTexture {
  if (sharedToonGradient) return sharedToonGradient;
  // Crisp anime/Hades-style cel bands (shadow floor lifted so hand-painted textures never crush to black)
  const colors = new Uint8Array([
    108, 108, 108, 255,
    166, 166, 166, 255,
    222, 222, 222, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedToonGradient = tex;
  return tex;
}

/**
 * Create a hand-painted cel-shaded material with crisp toon bands + subtle teal/warm rim glow.
 */
export function createToonMaterial(params: {
  color?: THREE.ColorRepresentation;
  map?: THREE.Texture;
  alphaMap?: THREE.Texture;
  transparent?: boolean;
  alphaTest?: number;
  side?: THREE.Side;
  rimColor?: THREE.ColorRepresentation;
  rimStrength?: number;
  /** A wet, drawn shine near the top left, as seen: 0 (none) to 1 (white). */
  glint?: number;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
}): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color: params.color ?? 0xffffff,
    map: params.map ?? null,
    alphaMap: params.alphaMap ?? null,
    transparent: params.transparent ?? false,
    alphaTest: params.alphaTest ?? 0,
    side: params.side ?? THREE.FrontSide,
    gradientMap: getToonGradientMap(),
    emissive: params.emissive ?? 0x000000,
    emissiveIntensity: params.emissiveIntensity ?? 0,
  });

  // Inject subtle stylized Fresnel rim light for crisp readability
  const rimCol = new THREE.Color(params.rimColor ?? 0xffe9c8);
  const rimPower = params.rimStrength ?? 0.2;
  const rimUniforms = {
    uRimColor: { value: rimCol },
    uRimStrength: { value: rimPower },
    /** Light the thing has whatever falls on it, as a share of its own colour (see `setFillLight`). */
    uFill: { value: 0 },
    uGlint: { value: params.glint ?? 0 },
    /** For what carries its own wetness (see src/game/world/wetness.ts): how soaked, its feet, its height, and 1 if it does. */
    uSoak: { value: new THREE.Vector4(0, 0, 1, 0) },
    /** Wet from wading: how much, and up to what height. */
    uDip: { value: new THREE.Vector2(0, 0) },
    /** How much darker it is when wet, and how much it shines. */
    uStuff: { value: new THREE.Vector2(0.2, 0.12) },
  };
  mat.userData.rimUniforms = rimUniforms;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = rimUniforms.uRimColor;
    shader.uniforms.uRimStrength = rimUniforms.uRimStrength;
    shader.uniforms.uFill = rimUniforms.uFill;
    shader.uniforms.uGlint = rimUniforms.uGlint;
    Object.assign(shader.uniforms, waterUniforms, { uSoak: rimUniforms.uSoak, uDip: rimUniforms.uDip, uStuff: rimUniforms.uStuff });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n#ifdef USE_SKINNING\nattribute float bare;\nvarying float vBare;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_SKINNING\nvBare = bare;\n#endif');

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRimColor;
        uniform float uRimStrength;
        uniform float uFill;
        uniform float uGlint;
        uniform vec4 uSoak;
        uniform vec2 uDip;
        uniform vec2 uStuff;
        #ifdef USE_SKINNING
        varying float vBare;
        #endif
        ${WATER_LIGHT_PARS}`
      )
      .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * uFill;\n${WATER_LIGHT}\n#include <opaque_fragment>`)
      .replace(
        '#include <dithering_fragment>',
        `vec3 rimN = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 rimV = normalize(vViewPosition);
        float rimAmt = 1.0 - max(dot(rimN, rimV), 0.0);
        float rimStep = smoothstep(0.68, 0.84, rimAmt);
        gl_FragColor.rgb += uRimColor * rimStep * uRimStrength;
        if (uGlint > 0.0) {
          // One long spot and a small one under it, with hard edges: ink and paint, not a reflection.
          vec2 spot = rimN.xy - vec2(-0.46, 0.60);
          spot = vec2(dot(spot, vec2(0.79, 0.61)), dot(spot, vec2(-0.61, 0.79)));
          float shine = 1.0 - smoothstep(0.9, 1.1, length(spot / vec2(0.19, 0.085)));
          shine = max(shine, 1.0 - smoothstep(0.85, 1.15, length((rimN.xy - vec2(-0.69, 0.33)) / 0.055)));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0), shine * uGlint * step(0.0, rimN.z));
        }
        #include <dithering_fragment>`
      );
    shader.fragmentShader = waterDefines() + shader.fragmentShader;
  };

  return mat;
}

export interface InkOutlineOptions {
  /** Optional texture whose alpha channel cuts out the outline (e.g. alpha-tested hair cards). */
  alphaCutMap?: THREE.Texture;
  alphaTest?: number;
}

/**
 * Inverted-hull dark ink outline material that supports BOTH static meshes AND SkinnedMesh!
 * Extrudes vertices along objectNormal BEFORE bone skinning so outlines bend seamlessly around every joint.
 */
export function createInkOutlineMaterial(
  thickness = 0.024,
  color: THREE.ColorRepresentation = 0x151113,
  depthPush = 0,
  opts?: InkOutlineOptions
): THREE.MeshBasicMaterial {
  const alphaCut = Boolean(opts?.alphaCutMap);
  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
    ...(alphaCut ? { map: opts!.alphaCutMap, alphaTest: opts?.alphaTest ?? 0.5 } : {}),
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOutlineThickness = { value: thickness };
    shader.uniforms.uOutlineDepthPush = { value: depthPush };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uOutlineThickness;
        uniform float uOutlineDepthPush;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float outlineViewDist = length((modelViewMatrix * vec4(transformed, 1.0)).xyz);
        float outlineDistScale = clamp(outlineViewDist / 3.8, 0.22, 1.0);
        transformed += normalize(normal) * (uOutlineThickness * outlineDistScale);`
        // 'normal' (the attribute) rather than 'objectNormal': MeshBasicMaterial only declares
        // objectNormal for skinned/env-mapped meshes, so static props failed to compile.
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        // Push the hull away from the camera (view space, metres) so it hides behind any surface
        // in front of it and only shows at the silhouette. Without this, a thin overhang such as
        // a hair fringe draws its hull as a black band across the face just below it.
        if (uOutlineDepthPush > 0.0) {
          mvPosition.z -= uOutlineDepthPush;
          gl_Position = projectionMatrix * mvPosition;
        }`
      );
    if (alphaCut) {
      // Keep solid ink color, using only the texture's alpha channel for cutout discard.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          diffuseColor.a *= texture2D( map, vMapUv ).a;
        #endif`
      );
    }
  };
  mat.customProgramCacheKey = () => `ink-outline-${alphaCut ? 'cut' : 'solid'}`;

  return mat;
}

/**
 * Build an outline geometry whose normals are averaged across vertices that share the same
 * 3D position (UV/hard-edge seams). Without welding, inverted-hull extrusion splits open at seams.
 */
function buildSmoothOutlineGeometry(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = src.getAttribute('position');
  const nrm = src.getAttribute('normal');
  if (!pos || !nrm) return src;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', pos);
  const uv = src.getAttribute('uv');
  if (uv) geo.setAttribute('uv', uv);
  const skinIndex = src.getAttribute('skinIndex');
  const skinWeight = src.getAttribute('skinWeight');
  if (skinIndex) geo.setAttribute('skinIndex', skinIndex);
  if (skinWeight) geo.setAttribute('skinWeight', skinWeight);
  if (src.index) geo.setIndex(src.index);

  const count = pos.count;
  const sums = new Map<string, [number, number, number]>();
  const keys = new Array<string>(count);
  for (let i = 0; i < count; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    keys[i] = k;
    let acc = sums.get(k);
    if (!acc) {
      acc = [0, 0, 0];
      sums.set(k, acc);
    }
    acc[0] += nrm.getX(i);
    acc[1] += nrm.getY(i);
    acc[2] += nrm.getZ(i);
  }

  const smooth = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const acc = sums.get(keys[i])!;
    const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
    smooth[i * 3] = acc[0] / len;
    smooth[i * 3 + 1] = acc[1] / len;
    smooth[i * 3 + 2] = acc[2] / len;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(smooth, 3));
  geo.boundingBox = src.boundingBox;
  geo.boundingSphere = src.boundingSphere;
  return geo;
}

/**
 * Attach a synced inverted-hull ink outline child to any Mesh or SkinnedMesh.
 */
export function attachInkOutline(
  mesh: THREE.Mesh | THREE.SkinnedMesh,
  thickness = 0.022,
  color: THREE.ColorRepresentation = 0x141013,
  depthPush = 0,
  opts?: InkOutlineOptions
): THREE.Mesh {
  const outlineMat = createInkOutlineMaterial(thickness, color, depthPush, opts);
  const outlineGeo = buildSmoothOutlineGeometry(mesh.geometry);
  let outline: THREE.Mesh;

  if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
    const sm = mesh as THREE.SkinnedMesh;
    const outlineSkinned = new THREE.SkinnedMesh(outlineGeo, outlineMat);
    outlineSkinned.bind(sm.skeleton, sm.bindMatrix);
    outline = outlineSkinned;
  } else {
    outline = new THREE.Mesh(outlineGeo, outlineMat);
  }

  outline.name = `${mesh.name}_outline`;
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.renderOrder = -1;
  mesh.add(outline);
  return outline;
}

// =============================================================================
// PROCEDURAL HAND-PAINTED TEXTURE GENERATORS (Matching the Hero's Art Palette)
// =============================================================================

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export interface HeroTextures {
  burlapTunic: THREE.CanvasTexture;
  burlapCloak: THREE.CanvasTexture;
  cloakAlpha: THREE.CanvasTexture;
  darkTrousers: THREE.CanvasTexture;
  leatherVest: THREE.CanvasTexture;
  leatherBoot: THREE.CanvasTexture;
  shieldFront: THREE.CanvasTexture;
  shieldBack: THREE.CanvasTexture;
  steelBlade: THREE.CanvasTexture;
  heroFace: THREE.CanvasTexture;
  hairStrands: THREE.CanvasTexture;
  dungeonFloor: THREE.CanvasTexture;
}

let cachedTextures: HeroTextures | null = null;

export function getHeroTextures(): HeroTextures {
  if (cachedTextures) return cachedTextures;

  // 1. Weathered Burlap Tunic / Cloak with ink hatching & stitched cloth patches
  const makeBurlap = (baseHex: string, darkHex: string, patches: boolean) => {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = baseHex;
    g.fillRect(0, 0, 256, 256);

    // Organic painterly dirt mottling
    for (let i = 0; i < 65; i++) {
      const x = (i * 97) % 256;
      const y = (i * 53) % 256;
      const r = 16 + (i % 28);
      const gr = g.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, i % 3 === 0 ? 'rgba(50,36,24,0.22)' : 'rgba(182,150,110,0.14)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Fine hand-inked cloth cross-hatching
    g.strokeStyle = 'rgba(34,24,16,0.20)';
    g.lineWidth = 1.2;
    for (let i = 0; i < 90; i++) {
      const x = (i * 41) % 256;
      const y = (i * 73) % 256;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 12, y + 6);
      g.stroke();
    }

    // Stitched patches matching the concept art!
    if (patches) {
      const drawPatch = (px: number, py: number, pw: number, ph: number, rot: number) => {
        g.save();
        g.translate(px, py);
        g.rotate(rot);
        g.fillStyle = darkHex;
        g.fillRect(-pw / 2, -ph / 2, pw, ph);
        g.strokeStyle = '#1b1410';
        g.lineWidth = 2.2;
        g.strokeRect(-pw / 2, -ph / 2, pw, ph);
        // Stitches around border
        g.lineWidth = 1.8;
        for (let sx = -pw / 2 + 6; sx < pw / 2 - 4; sx += 10) {
          g.beginPath();
          g.moveTo(sx, -ph / 2 - 4);
          g.lineTo(sx, -ph / 2 + 4);
          g.moveTo(sx, ph / 2 - 4);
          g.lineTo(sx, ph / 2 + 4);
          g.stroke();
        }
        g.restore();
      };
      drawPatch(68, 92, 42, 34, 0.14);
      drawPatch(186, 152, 38, 44, -0.18);
      drawPatch(126, 208, 34, 28, 0.08);
    }

    // Subtle bottom grime gradient
    const dirt = g.createLinearGradient(0, 175, 0, 256);
    dirt.addColorStop(0, 'rgba(35,28,20,0)');
    dirt.addColorStop(1, 'rgba(42,36,24,0.48)');
    g.fillStyle = dirt;
    g.fillRect(0, 175, 256, 81);

    return finalizeTexture(c);
  };

  // 2. Cloak tattered alpha cutout mask (ragged pointed hem + tiny moth holes!)
  const makeCloakAlpha = () => {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);

    // Carve jagged tattered bottom edge (v near bottom = y near 256)
    g.fillStyle = '#000000';
    g.beginPath();
    g.moveTo(0, 256);
    const notches = [
      [0, 208], [16, 232], [30, 198], [46, 242], [66, 214],
      [82, 248], [104, 218], [128, 252], [150, 215], [174, 246],
      [194, 210], [214, 240], [232, 204], [246, 230], [256, 212],
    ];
    for (const [x, y] of notches) g.lineTo(x, y);
    g.lineTo(256, 256);
    g.closePath();
    g.fill();

    // Small authentic worn tears near bottom hem
    g.beginPath();
    g.ellipse(88, 202, 5, 9, 0.2, 0, Math.PI * 2);
    g.ellipse(178, 198, 6, 8, -0.3, 0, Math.PI * 2);
    g.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  };

  // 3. Weathered Leather Texture (vest & boots)
  const makeLeather = (baseHex: string, scratchHex: string) => {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = baseHex;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 50; i++) {
      const x = (i * 83) % 256;
      const y = (i * 61) % 256;
      const r = 18 + (i % 26);
      const gr = g.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, i % 2 === 0 ? 'rgba(28,16,10,0.24)' : 'rgba(165,108,70,0.18)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.strokeStyle = scratchHex;
    g.lineWidth = 1.6;
    for (let i = 0; i < 36; i++) {
      const x = (i * 67) % 256;
      const y = (i * 47) % 256;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 16, y - 9);
      g.stroke();
    }
    return finalizeTexture(c);
  };

  // 4. Wooden Round Shield Front (planks + iron rim + central rivets + moss!)
  const makeShieldFront = () => {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#6c5137';
    g.fillRect(0, 0, 256, 256);

    // Vertical wood planks
    for (let x = 0; x < 256; x += 36) {
      g.fillStyle = (x / 36) % 2 === 0 ? '#6f5338' : '#5e452e';
      g.fillRect(x, 0, 36, 256);
      g.strokeStyle = '#1b1410';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 256);
      g.stroke();
    }
    // Wood grain & moss streaks
    g.strokeStyle = 'rgba(30,20,12,0.28)';
    g.lineWidth = 1.5;
    for (let i = 0; i < 40; i++) {
      const x = (i * 29) % 256;
      g.beginPath();
      g.moveTo(x, 0);
      g.bezierCurveTo(x + 6, 85, x - 6, 170, x + 2, 256);
      g.stroke();
    }
    // Subtle green dungeon moss patch
    const moss = g.createRadialGradient(180, 176, 4, 180, 176, 42);
    moss.addColorStop(0, 'rgba(92,118,52,0.55)');
    moss.addColorStop(1, 'rgba(92,118,52,0)');
    g.fillStyle = moss;
    g.fillRect(130, 130, 100, 100);

    // Outer hammered iron rim
    g.strokeStyle = '#646669';
    g.lineWidth = 26;
    g.beginPath();
    g.arc(128, 128, 114, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = '#181414';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(128, 128, 101, 0, Math.PI * 2);
    g.stroke();

    // Rim rivets
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rx = 128 + Math.cos(a) * 113;
      const ry = 128 + Math.sin(a) * 113;
      g.fillStyle = '#9aa0a6';
      g.beginPath();
      g.arc(rx, ry, 5, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#181414';
      g.lineWidth = 2;
      g.stroke();
    }

    return finalizeTexture(c);
  };

  // 5. Wooden Round Shield Back (diagonal wood brace + leather arm straps & iron buckle!)
  const makeShieldBack = () => {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#5a412c';
    g.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 36) {
      g.fillStyle = (x / 36) % 2 === 0 ? '#5c432d' : '#4e3825';
      g.fillRect(x, 0, 36, 256);
      g.strokeStyle = '#1a130f';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 256);
      g.stroke();
    }
    // Horizontal & diagonal wooden cross-brace
    g.fillStyle = '#735338';
    g.fillRect(20, 116, 216, 24);
    g.strokeStyle = '#1a130f';
    g.lineWidth = 3;
    g.strokeRect(20, 116, 216, 24);
    // Two vertical leather arm straps!
    const drawStrap = (sx: number) => {
      g.fillStyle = '#855132';
      g.fillRect(sx - 12, 66, 24, 124);
      g.strokeStyle = '#1a130f';
      g.lineWidth = 3;
      g.strokeRect(sx - 12, 66, 24, 124);
    };
    drawStrap(84);
    drawStrap(172);
    // Iron buckle on left strap
    g.strokeStyle = '#9da2a8';
    g.lineWidth = 4;
    g.strokeRect(72, 118, 24, 20);
    // Iron rim
    g.strokeStyle = '#5b5e63';
    g.lineWidth = 24;
    g.beginPath();
    g.arc(128, 128, 115, 0, Math.PI * 2);
    g.stroke();

    return finalizeTexture(c);
  };

  // 6. Rusted / Battle-worn Steel Blade Texture
  const makeSteel = () => {
    const [c, g] = makeCanvas(128, 256);
    const gr = g.createLinearGradient(0, 0, 128, 0);
    gr.addColorStop(0, '#7c8085');
    gr.addColorStop(0.48, '#bfc4c9');
    gr.addColorStop(0.52, '#8b9096');
    gr.addColorStop(1, '#cdd2d8');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 256);

    // Center fuller line
    g.strokeStyle = 'rgba(28,30,34,0.45)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(64, 24);
    g.lineTo(64, 244);
    g.stroke();

    // Warm rust patches matching the concept art sword!
    for (const [rx, ry, rr] of [[42, 72, 22], [86, 134, 26], [52, 198, 20]]) {
      const rg = g.createRadialGradient(rx, ry, 2, rx, ry, rr);
      rg.addColorStop(0, 'rgba(155,78,34,0.68)');
      rg.addColorStop(1, 'rgba(155,78,34,0)');
      g.fillStyle = rg;
      g.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
    }
    return finalizeTexture(c);
  };

  // 7. Expressive Hand-Painted Hero Face Texture (mapped cleanly to front hemisphere of 3D head!)
  const makeHeroFace = () => {
    const [c, g] = makeCanvas(512, 512);
    // Base warm skin tone matching head_front.png
    g.fillStyle = '#dfae8c';
    g.fillRect(0, 0, 512, 512);

    // Subtle warm cheek blush & shadow under chin
    const blushL = g.createRadialGradient(184, 304, 6, 184, 304, 52);
    blushL.addColorStop(0, 'rgba(196,112,86,0.32)');
    blushL.addColorStop(1, 'rgba(196,112,86,0)');
    g.fillStyle = blushL;
    g.fillRect(120, 240, 128, 128);

    const blushR = g.createRadialGradient(328, 304, 6, 328, 304, 52);
    blushR.addColorStop(0, 'rgba(196,112,86,0.32)');
    blushR.addColorStop(1, 'rgba(196,112,86,0)');
    g.fillStyle = blushR;
    g.fillRect(264, 240, 128, 128);

    // Dirt smudges on cheek (signature drifter detail!)
    g.fillStyle = 'rgba(84,56,40,0.28)';
    g.beginPath();
    g.ellipse(174, 322, 22, 10, 0.35, 0, Math.PI * 2);
    g.ellipse(336, 314, 16, 8, -0.25, 0, Math.PI * 2);
    g.fill();

    // Expressive eyes (big dark anime/illustrated eyes with bold lashes & crisp specular dots!)
    const drawEye = (cx: number, cy: number, flip: number) => {
      g.save();
      g.translate(cx, cy);
      // Sclera
      g.fillStyle = '#f6efe9';
      g.beginPath();
      g.ellipse(0, 2, 26, 20, 0, 0, Math.PI * 2);
      g.fill();
      // Dark brown iris
      g.fillStyle = '#3b2518';
      g.beginPath();
      g.ellipse(flip * 2, 2, 15, 16, 0, 0, Math.PI * 2);
      g.fill();
      // Pupil
      g.fillStyle = '#120b09';
      g.beginPath();
      g.arc(flip * 2, 3, 8, 0, Math.PI * 2);
      g.fill();
      // Crisp anime highlight catchlights
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(-6, -4, 5.2, 0, Math.PI * 2);
      g.arc(7, 7, 2.4, 0, Math.PI * 2);
      g.fill();
      // Bold upper eyelid ink line
      g.strokeStyle = '#17100e';
      g.lineWidth = 6.5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-28, -2);
      g.quadraticCurveTo(0, -24, 28, -2);
      g.stroke();
      // Lower eyelid accent
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(-20, 19);
      g.quadraticCurveTo(0, 24, 20, 18);
      g.stroke();
      g.restore();
    };
    drawEye(206, 264, 1);
    drawEye(306, 264, -1);

    // Determined angled dark eyebrows (signature focused expression!)
    g.fillStyle = '#241812';
    g.beginPath();
    g.moveTo(166, 232);
    g.lineTo(234, 244);
    g.lineTo(232, 254);
    g.lineTo(168, 244);
    g.closePath();
    g.fill();

    g.beginPath();
    g.moveTo(346, 232);
    g.lineTo(278, 244);
    g.lineTo(280, 254);
    g.lineTo(344, 244);
    g.closePath();
    g.fill();

    // Nose shadow & bridge
    g.fillStyle = 'rgba(148,88,62,0.45)';
    g.beginPath();
    g.moveTo(256, 274);
    g.lineTo(247, 306);
    g.lineTo(266, 308);
    g.closePath();
    g.fill();
    g.strokeStyle = '#2b1b14';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(250, 306);
    g.quadraticCurveTo(257, 312, 265, 306);
    g.stroke();

    // Resolute mouth
    g.strokeStyle = '#241612';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(230, 344);
    g.quadraticCurveTo(256, 340, 282, 346);
    g.stroke();
    // Subtle lower lip shadow
    g.strokeStyle = 'rgba(138,76,56,0.45)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(245, 355);
    g.lineTo(267, 355);
    g.stroke();

    // Hair cap painted on upper/back UV zone so zero bare scalp peeks between 3D hair tufts!
    g.fillStyle = '#332319';
    g.fillRect(0, 0, 512, 196);
    // Side hair burns
    g.fillRect(0, 180, 128, 332);
    g.fillRect(384, 180, 128, 332);
    // Jagged bangs painted onto forehead
    g.beginPath();
    g.moveTo(120, 190);
    g.lineTo(156, 236);
    g.lineTo(188, 200);
    g.lineTo(222, 240);
    g.lineTo(256, 198);
    g.lineTo(292, 242);
    g.lineTo(324, 200);
    g.lineTo(358, 234);
    g.lineTo(392, 190);
    g.closePath();
    g.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  // 8. Shaded Dark-Brown Hair Texture with crisp ink strands
  const makeHair = () => {
    const [c, g] = makeCanvas(128, 128);
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#493424');
    gr.addColorStop(0.55, '#342419');
    gr.addColorStop(1, '#221710');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(18,12,8,0.42)';
    g.lineWidth = 2;
    for (let x = 6; x < 128; x += 12) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 4, 128);
      g.stroke();
    }
    return finalizeTexture(c);
  };

  // 9. Atmospheric Dungeon Stone Flagstone Floor
  const makeDungeonFloor = () => {
    const [c, g] = makeCanvas(512, 512);
    g.fillStyle = '#1b1f27';
    g.fillRect(0, 0, 512, 512);

    const tile = 128;
    for (let row = 0; row < 4; row++) {
      const xOff = (row % 2) * 64;
      for (let col = -1; col < 5; col++) {
        const x = col * tile + xOff;
        const y = row * tile;
        const shade = 29 + (((row * 7 + col * 13) & 7) * 2);
        g.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 11})`;
        g.fillRect(x + 3, y + 3, tile - 6, tile - 6);
        // Subtle bevel highlight
        g.strokeStyle = 'rgba(195, 210, 235, 0.06)';
        g.lineWidth = 2;
        g.strokeRect(x + 4, y + 4, tile - 8, tile - 8);
        // Dark mortar crack
        g.strokeStyle = '#0e1015';
        g.lineWidth = 4;
        g.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
      }
    }
    // Subtle cracks & weathered stone dust
    for (let i = 0; i < 40; i++) {
      const x = (i * 113) % 512;
      const y = (i * 79) % 512;
      g.fillStyle = i % 3 === 0 ? 'rgba(98, 227, 200, 0.03)' : 'rgba(220, 185, 130, 0.035)';
      g.beginPath();
      g.arc(x, y, 18 + (i % 24), 0, Math.PI * 2);
      g.fill();
    }
    return finalizeTexture(c, 8, 8);
  };

  cachedTextures = {
    burlapTunic: makeBurlap('#9b7f5e', '#6f583f', true),
    burlapCloak: makeBurlap('#8d7253', '#614b34', true),
    cloakAlpha: makeCloakAlpha(),
    darkTrousers: makeBurlap('#554333', '#3e3024', true),
    leatherVest: makeLeather('#7c4c31', 'rgba(32,18,10,0.4)'),
    leatherBoot: makeLeather('#6a452d', 'rgba(26,16,10,0.42)'),
    shieldFront: makeShieldFront(),
    shieldBack: makeShieldBack(),
    steelBlade: makeSteel(),
    heroFace: makeHeroFace(),
    hairStrands: makeHair(),
    dungeonFloor: makeDungeonFloor(),
  };

  return cachedTextures;
}
