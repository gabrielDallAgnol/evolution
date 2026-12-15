import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getToonGradientMap } from '../engine3d/toonMaterial';
import { unlitLight } from './daytime';
import { cardMeshes, type CardTree, photographTrees, turnToEye } from './treeCards';
import { edgeZ, noise, riverZ, VALLEY_Y, valleyHeight, VILLAGE } from './hill';

/**
 * What is seen from the cliff and cannot be reached yet (docs/home-hill-plan.md): the valley 120 m
 * below with its fields, woods and river, the village on its rise about 650 m away, the mountains that
 * close off everything behind home, and the tower, a faint shape on the horizon.
 *
 * All of it is scenery: nothing here is walked on or touched, it casts no shadows, and it is drawn
 * as plainly as will read at its distance. What makes it far is the haze (`hazed`): thinner than the
 * game's fog, so the village stays readable in fair weather and is lost in rain.
 */

const HAZE = /* glsl */ `
#ifdef USE_FOG
  // Air between here and there: thinner than the fog the near world uses, and grown with it.
  float haze = 1.0 - exp(-vFogDepth * uHaze / fogFar);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(haze, 0.0, 1.0));
#endif
`;

/**
 * Give a material the far air in place of the fog. `thickness` 1 is the valley's; the cliff uses less.
 * `unlit` is for what no light falls on (pictures, smoke, falling water): it is darkened at night
 * as the lights are (daytime.ts), where it would otherwise glow.
 */
export function hazed<M extends THREE.Material>(material: M, thickness = 1, more?: { key: string; change: (shader: THREE.WebGLProgramParametersWithUniforms) => void }, unlit = false): M {
  (material as unknown as { fog: boolean }).fog = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHaze = { value: 0.62 * thickness };
    if (unlit) shader.uniforms.uUnlit = unlitLight;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <fog_fragment>', (unlit ? 'gl_FragColor.rgb *= uUnlit;\n' : '') + HAZE)
      .replace('void main() {', `uniform float uHaze;${unlit ? '\nuniform float uUnlit;' : ''}\nvoid main() {`);
    more?.change(shader);
  };
  material.customProgramCacheKey = () => `hazed${thickness}${more?.key ?? ''}${unlit ? 'unlit' : ''}`;
  return material;
}

/** Where the world is, for a fragment shader: `vWorld`. */
export function withWorld(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vWorld;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n  vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec3 vWorld;\nvoid main() {');
}

/**
 * A drawn edge for plain far shapes: darker where the surface turns away from the eye, as the ink line
 * round the near trees does, so that the far woods are drawn in the same hand.
 */
export const INKED = {
  key: 'inked',
  change: (shader: THREE.WebGLProgramParametersWithUniforms): void => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `{
        float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
        outgoingLight *= mix(0.42, 1.0, smoothstep(0.08, 0.42, facing));
      }
      #include <opaque_fragment>`
    );
  },
};

/** Fields drawn per pixel: a patchwork of strips in a few crops, with hedges between, where \`aTilled\` says the land is farmed. */
const FIELDS = /* glsl */ `
  {
    vec2 p = vWorld.xz + vec2(13.0 * sin(vWorld.z * 0.01), 9.0 * sin(vWorld.x * 0.013));
    vec2 cell = floor(p / vec2(46.0, 38.0));
    vec2 f = fract(p / vec2(46.0, 38.0));
    float pick = fract(sin(cell.x * 1.731 + cell.y * 2.377) * 437.585);
    float orchard = step(0.8, fract(sin((cell.x + 31.0) * 1.731 + (cell.y - 17.0) * 2.377) * 437.585));
    vec3 crop = pick < 0.2 ? vec3(0.66, 0.6, 0.33) : pick < 0.4 ? vec3(0.55, 0.6, 0.32) : pick < 0.6 ? vec3(0.62, 0.55, 0.36) : pick < 0.8 ? vec3(0.48, 0.56, 0.3) : vec3(0.7, 0.64, 0.4);
    // Furrows along each field, turned one way or the other.
    float along = pick > 0.5 ? f.x : f.y;
    crop *= 0.93 + 0.07 * sin(along * 90.0);
    float hedge = 1.0 - smoothstep(0.0, 0.035, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
    // An orchard is grass under its trees (the trees are cards: farWoods).
    crop = mix(crop, vec3(0.42, 0.52, 0.3), orchard);
    crop = mix(crop, vec3(0.24, 0.3, 0.18), hedge * 0.8);
    diffuseColor.rgb = mix(diffuseColor.rgb, crop * crop * 1.2, vTilled);
  }
`;

const color = (hex: number) => new THREE.Color(hex);
const GRASS = [color(0x6f7a45), color(0x7c8a4c), color(0x86884e), color(0x657244)];
const WOOD = color(0x3f4f33);
const ROCK = color(0x7a756c);

const hash = (x: number, z: number) => {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** Where the valley's woods stand: thick between the cliff and the river toward the east (the first stretch of the journey), in clumps elsewhere. */
function wooded(x: number, z: number): number {
  const out = z - edgeZ(x);
  const river = Math.abs(z - riverZ(x));
  const village = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  let w = noise(x * 0.008 + 3, z * 0.008) * 0.9 + noise(x * 0.03, z * 0.03 + 5) * 0.35 - 0.42;
  // The deep forest at the cliff's foot, east of home.
  w += 0.55 * Math.exp(-(((x + 20) / 260) ** 2)) * Math.exp(-(((out - 110) / 90) ** 2));
  // Kept back from the river's banks and the village's fields.
  w -= 0.6 * Math.exp(-((river / 30) ** 2)) + 0.9 * Math.exp(-((village / (VILLAGE.radius * 2.4)) ** 2));
  return w;
}

/**
 * How much the land is farmed, 0..1: round the village, along the river near it, and in patches of farms
 * out across the valley; never where the woods stand. (It was where the land was both near the village and
 * near the river: everything else was bare grass, and from the cliff the valley read as an empty green.)
 */
function farmed(x: number, z: number, w = wooded(x, z)): number {
  const out = z - edgeZ(x);
  const near = Math.hypot(x - VILLAGE.x, z - VILLAGE.z) / (VILLAGE.radius * 8);
  const byRiver = Math.exp(-(((z - riverZ(x)) / 220) ** 2)) * Math.max(0, 1 - Math.abs(x - VILLAGE.x) / 1600);
  const farms = (noise(x * 0.004 + 7, z * 0.004 + 2) - 0.5) * 6 * Math.min(1, Math.max(0, (out - 200) / 150));
  return Math.max(0, Math.min(1, Math.max((1 - near) * 2, byRiver * 1.6, farms)) - Math.max(0, w) * 4);
}

/** Which field a point is in, as the fields are drawn (FIELDS), and how far it is from that field's edge in metres. */
function fieldAt(x: number, z: number): { cell: [number, number]; edge: number; pick: number; orchard: boolean } {
  const px = x + 13 * Math.sin(z * 0.01);
  const pz = z + 9 * Math.sin(x * 0.013);
  const cx = Math.floor(px / 46);
  const cz = Math.floor(pz / 38);
  const fx = px / 46 - cx;
  const fz = pz / 38 - cz;
  const pick = fieldPick(cx, cz);
  return { cell: [cx, cz], edge: Math.min(fx * 46, (1 - fx) * 46, fz * 38, (1 - fz) * 38), pick, orchard: fieldPick(cx + 31, cz - 17) > 0.8 };
}
/** The same in the shader and here: small arguments, so that the GPU's sine agrees with this one. */
const fieldPick = (cx: number, cz: number) => {
  const v = Math.sin(cx * 1.731 + cz * 2.377) * 437.585;
  return v - Math.floor(v);
};

/** The valley floor, from the cliff's foot out to the far hills: finer near the cliff, coarse far off. */
function valleyMesh(): THREE.Mesh {
  const xs: number[] = [];
  // Far past anything that can be seen, so that it ends in the air and never at an edge. (It ran 2 km either
  // way, and looking along the cliff its end showed as a slab with the river on it.)
  for (let x = -7000; x <= 7000; ) {
    xs.push(x);
    x += Math.min(Math.abs(x + 150) > 2500 ? 260 : 80, 6 + Math.abs(x + 150) * 0.05);
  }
  const position: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const tilled: number[] = [];
  const rows: number[] = [];
  for (let out = -6; out < 8000; ) {
    rows.push(out);
    out += Math.min(out > 3000 ? 300 : 90, 3 + out * 0.045);
  }
  const c = new THREE.Color();
  for (const out of rows) {
    for (const x of xs) {
      const z = Math.max(edgeZ(x), -1800) + out; // (Far to the sides the edge runs off north, behind the mountains: the floor need not follow.)
      const y = valleyHeight(x, z);
      position.push(x, y, z);
      // Fields in a patchwork near the village and along the river, grass elsewhere, woods where they stand.
          const w = wooded(x, z);
      // Farmed round the village and along the river, where there are no woods.
      tilled.push(farmed(x, z, w));
      c.copy(GRASS[Math.floor(noise(x * 0.01, z * 0.01) * GRASS.length * 0.999)]);
      if (w > 0) c.lerp(WOOD, Math.min(1, w * 3));
      // Scree under the cliff, and rock on the far hills' tops.
      if (out < 30) c.lerp(ROCK, Math.max(0, 1 - out / 30) * 0.85);
      if (y > -20) c.lerp(ROCK, Math.min(1, (y + 20) / 60));
      c.multiplyScalar(0.92 + 0.16 * hash(x * 0.37, z * 0.41));
      colors.push(c.r, c.g, c.b);
    }
  }
  const n = xs.length;
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aTilled', new THREE.Float32BufferAttribute(tilled, 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const material = hazed(new THREE.MeshLambertMaterial({ vertexColors: true }), 1, {
    key: 'fields',
    change: (shader) => {
      withWorld(shader);
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float aTilled;\nvarying float vTilled;\nvoid main() {\n  vTilled = aTilled;');
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vTilled;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>\n${FIELDS}`);
    },
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Valley';
  return mesh;
}

/** The valley's woods: plain cones and rounds, many to one draw, thinned out with distance. */
function farWoods(rand: () => number): { meshes: THREE.InstancedMesh[]; trees: CardTree[] } {
  // (A fir is two cones, one on the other; a leafy tree a lumpy ball on a short trunk.)
  const cone = mergeGeometries([new THREE.ConeGeometry(1, 0.7, 7).translate(0, 0.45, 0), new THREE.ConeGeometry(0.7, 0.55, 7).translate(0, 0.85, 0)])!;
  const ball = new THREE.IcosahedronGeometry(1, 0);
  const where = ball.getAttribute('position');
  for (let k = 0; k < where.count; k++) {
    const f = 0.82 + 0.3 * hash(Math.round(where.getX(k) * 9), Math.round(where.getY(k) * 9 + where.getZ(k) * 5));
    where.setXYZ(k, where.getX(k) * f, where.getY(k) * f * 0.85, where.getZ(k) * f);
  }
  ball.computeVertexNormals();
  const round = ball.translate(0, 0.9, 0);
  const tones = [0x34472e, 0x3d5233, 0x2f3f2b, 0x48583a];
  const out: THREE.InstancedMesh[] = [];
  const place: Array<{ x: number; y: number; z: number; s: number; tone: number; kind: number }> = [];
  for (let tries = 0; tries < 400000 && place.length < 26000; tries++) {
    // Most of them near enough to read as trees; fewer far away, where the colour of the ground says woods.
    const x = -1600 + rand() * 3400;
    const out = Math.pow(rand(), 1.8) * 2200;
    const z = edgeZ(x) + 8 + out;
    const w = wooded(x, z);
    if (w < 0.02 || rand() > Math.min(1, w * 4)) continue;
    const s = 5 + rand() * 6 + out * 0.004;
    place.push({ x, y: valleyHeight(x, z) - 0.5, z, s, tone: Math.floor(rand() * tones.length), kind: rand() < 0.55 ? 0 : 1 });
  }
  // In blocks 300 m wide, so that those out of sight are not drawn at all.
  const material = hazed(new THREE.MeshToonMaterial({ gradientMap: getToonGradientMap() }), 1, INKED);
  const blocks = new Map<string, typeof place>();
  for (const p of place) {
    const key = `${p.kind} ${Math.floor(p.x / 300)} ${Math.floor((p.z - edgeZ(p.x)) / 300)}`;
    if (!blocks.has(key)) blocks.set(key, []);
    blocks.get(key)!.push(p);
  }
  for (const [key, mine] of blocks) {
    const kind = Number(key.split(' ')[0]);
    const mesh = new THREE.InstancedMesh(kind === 0 ? cone : round, material, mine.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    mine.forEach((p, i) => {
      const [w, h] = kind === 0 ? [p.s * 0.32, p.s * 1.2] : [p.s * 0.45, p.s * 0.6];
      m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rand() * 6.3), new THREE.Vector3(w, h, w));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new THREE.Color(tones[p.tone]).multiplyScalar(0.85 + rand() * 0.3));
    });
    mesh.name = kind === 0 ? 'Valley_Firs' : 'Valley_Trees';
    mesh.computeBoundingSphere();
    out.push(mesh);
  }
  // The same trees, for cards once the tree models have loaded: firs are pines, rounds oaks or birches.
  const own = luck(41);
  const trees: CardTree[] = place.map((p) => ({ x: p.x, y: p.y + 0.3, z: p.z, height: p.s * (p.kind === 0 ? 1.6 : 1.45), model: p.kind === 0 ? Math.floor(own() * 2) : 2 + Math.floor(own() * 3), tint: cardTint(own) }));
  // Among the fields: trees along the hedges, and orchards in rows.
  const leafy = (x: number, z: number, height: number) => trees.push({ x, y: valleyHeight(x, z) - 0.2, z, height, model: 2 + Math.floor(own() * 3), tint: cardTint(own) });
  for (let k = 0; k < 220000; k++) {
    const x = -1400 + own() * 3400;
    const z = edgeZ(x) + 60 + own() * 1500;
    const f = farmed(x, z);
    if (f < 0.5) continue;
    const field = fieldAt(x, z);
    if (field.orchard) {
      // On a grid 7 m apart, from the field's own corner.
      const gx = Math.round(x / 7) * 7;
      const gz = Math.round(z / 7) * 7;
      if (Math.hypot(gx - x, gz - z) < 0.6 && fieldAt(gx, gz).edge > 4) leafy(gx, gz, 5 + own() * 1.5);
    } else if (field.edge < 1.2 && own() < 0.08) leafy(x, z, 7 + own() * 6);
  }
  // Alders along the river's banks, with gaps, and not through the village.
  for (let x = -2000; x < 2600; x += 6 + own() * 8) {
    if (Math.abs(x - VILLAGE.x) < 120 || own() < 0.35) continue;
    const side = own() < 0.5 ? -1 : 1;
    const z = riverZ(x) + side * (13 + own() * 7);
    if (z - edgeZ(x) < 40) continue;
    leafy(x, z, 8 + own() * 6);
  }
  return { meshes: out, trees };
}

/** Luck of its own, so that what draws on it does not move what grew before it. */
function luck(seed: number): () => number {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Colour for a far tree's card: its own picture, a little darker or warmer here and there. */
function cardTint(rand: () => number): THREE.Color {
  const t = new THREE.Color(1, 1, 1).multiplyScalar(0.6 + rand() * 0.25);
  return t.multiply(new THREE.Color(0.9, 1, 0.85).lerp(new THREE.Color(1, 1, 1), rand()));
}

/** A ribbon of water along a line of points, `width` across, a little above the bed. */
function ribbon(points: Array<[number, number]>, width: (i: number) => number, lift: number, material: THREE.Material): THREE.Mesh {
  const position: number[] = [];
  const index: number[] = [];
  points.forEach(([x, z], i) => {
    const [px, pz] = points[Math.max(0, i - 1)];
    const [nx, nz] = points[Math.min(points.length - 1, i + 1)];
    const [dx, dz] = [nx - px, nz - pz];
    const l = Math.hypot(dx, dz) || 1;
    const [sx, sz] = [(-dz / l) * width(i) * 0.5, (dx / l) * width(i) * 0.5];
    // (The valley is drawn from points tens of metres apart: over the highest of the land beside it, or the land shows through.)
    const y = Math.max(valleyHeight(x + sx, z + sz), valleyHeight(x - sx, z - sz), valleyHeight(x, z)) + lift;
    position.push(x + sx, y, z + sz, x - sx, y, z - sz);
    if (i > 0) {
      const a = (i - 1) * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

/** The river, and the brook the falls make, which winds out across the valley to join it. */
function waters(fallsX: number): THREE.Mesh[] {
  const material = hazed(new THREE.MeshLambertMaterial({ color: 0x6b8291, emissive: 0x1c2a34, side: THREE.DoubleSide }));
  // Reeds, alders and wet grass along both banks: a dark edge, without which a river from above is a road.
  const banks = hazed(new THREE.MeshLambertMaterial({ color: 0x3e4a30, side: THREE.DoubleSide }));
  // The brook runs in the shade of the woods: darker, and with less of the sky in it.
  const shaded = hazed(new THREE.MeshLambertMaterial({ color: 0x587080, emissive: 0x141c22, side: THREE.DoubleSide }));
  const river: Array<[number, number]> = [];
  for (let x = -7000; x <= 7000; x += Math.abs(x + 150) > 2500 ? 40 : 12) river.push([x, riverZ(x)]);
  const brook: Array<[number, number]> = [];
  const start = edgeZ(fallsX) + 14;
  const end = riverZ(fallsX + 120);
  for (let k = 0; k <= 160; k++) {
    const t = k / 160;
    // Winding: bends of a few tens of metres, wider as it slows toward the river.
    const wind = (14 + 26 * t) * Math.sin(t * 23 + 0.6) + 9 * Math.sin(t * 61);
    brook.push([fallsX + 140 * t * t + wind, start + (end - start) * t + 6 * Math.sin(t * 37)]);
  }
  // (Laid on the land either side of it: the valley's points are tens of metres apart, and in its own bed it was under them.)
  const a = ribbon(river, () => 16, 1.2, material);
  const aBank = ribbon(river, () => 25, 0.9, banks);
  aBank.name = 'River_Banks';
  const b = ribbon(brook, (i) => 1.6 + i * 0.02, 0.9, shaded);
  const bBank = ribbon(brook, (i) => 4.5 + i * 0.03, 0.75, banks);
  bBank.name = 'Brook_Banks';
  a.name = 'River';
  b.name = 'Brook';
  return [aBank, bBank, a, b];
}

/** The village: houses with steep roofs round a green, a church tower, a mill, fields round about, and smoke. */
function village(rand: () => number): { group: THREE.Group; smoke: THREE.Object3D[]; lamps: THREE.Vector3[] } {
  const group = new THREE.Group();
  group.name = 'Village';
  const walls = [0xd8cdb6, 0xcbbd9c, 0xe2d8c4, 0xb9a988, 0xc9b08a];
  const roofs = [0x8a4b35, 0x7a4030, 0x5d5a5c, 0x95583c, 0x6b3a2c];
  const wallGeometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const roofShape = new THREE.Shape([new THREE.Vector2(-0.62, 0), new THREE.Vector2(0.62, 0), new THREE.Vector2(0, 0.75)]);
  const roofGeometry = new THREE.ExtrudeGeometry(roofShape, { depth: 1.1, bevelEnabled: false }).translate(0, 0, -0.55);
  const wallMats = walls.map((c) => hazed(new THREE.MeshLambertMaterial({ color: c })));
  const roofMats = roofs.map((c) => hazed(new THREE.MeshLambertMaterial({ color: c })));
  const smoke: THREE.Object3D[] = [];
  // Windows that are lit at night: one or two on a long side of each house (with luck of their own, so the village stands as it did).
  const lamps: THREE.Vector3[] = [];
  const own = luck(5309);
  const house = (x: number, z: number, w: number, d: number, h: number, yaw: number, chimney = false) => {
    const y = valleyHeight(x, z) - 0.6;
    const one = new THREE.Group();
    one.position.set(x, y, z);
    one.rotation.y = yaw;
    const wall = new THREE.Mesh(wallGeometry, wallMats[Math.floor(rand() * wallMats.length)]);
    wall.scale.set(w, h + 0.6, d);
    const roof = new THREE.Mesh(roofGeometry, roofMats[Math.floor(rand() * roofMats.length)]);
    roof.scale.set(w, w * 0.9, d);
    roof.position.y = h + 0.6;
    one.add(wall, roof);
    if (chimney) {
      const stack = new THREE.Mesh(wallGeometry, roofMats[2]);
      stack.scale.set(0.7, w * 0.75, 0.7);
      stack.position.set(w * 0.22, h + 0.6, d * 0.2);
      one.add(stack);
      smoke.push(Object.assign(new THREE.Object3D(), { name: 'chimney' }));
      smoke[smoke.length - 1].position.set(x + Math.cos(yaw) * w * 0.22 + Math.sin(yaw) * d * 0.2, y + h + 0.6 + w * 0.75, z - Math.sin(yaw) * w * 0.22 + Math.cos(yaw) * d * 0.2);
    }
    group.add(one);
    for (const side of [-1, 1]) {
      if (own() < 0.45) continue;
      const along = (own() - 0.5) * d * 0.6;
      const out = side * (w / 2 + 0.15);
      lamps.push(new THREE.Vector3(x + Math.cos(yaw) * out + Math.sin(yaw) * along, y + 0.6 + Math.min(1.6, h * 0.4), z - Math.sin(yaw) * out + Math.cos(yaw) * along));
    }
  };
  // Houses along two lanes that cross at the green, facing them.
  const lanes = [0.35, 0.35 + Math.PI / 2 + 0.2];
  for (const lane of lanes) {
    for (let k = -6; k <= 6; k++) {
      if (Math.abs(k) < 1) continue;
      for (const side of [-1, 1]) {
        if (rand() < 0.18) continue;
        const along = k * 11 + (rand() - 0.5) * 4;
        const off = side * (9 + rand() * 4);
        const x = VILLAGE.x + Math.cos(lane) * along - Math.sin(lane) * off;
        const z = VILLAGE.z + Math.sin(lane) * along + Math.cos(lane) * off;
        house(x, z, 5 + rand() * 2.5, 7 + rand() * 4, 3 + rand() * 2.2, -lane + (rand() - 0.5) * 0.15, rand() < 0.4);
      }
    }
  }
  // Farms out among the fields.
  for (let i = 0; i < 9; i++) {
    const a = rand() * Math.PI * 2;
    const r = VILLAGE.radius * (1.4 + rand() * 1.6);
    const [x, z] = [VILLAGE.x + Math.cos(a) * r, VILLAGE.z + Math.sin(a) * r];
    if (Math.abs(z - riverZ(x)) < 20) continue;
    house(x, z, 6, 10, 3.5, rand() * 6.3, true);
    house(x + 9, z + 4, 7, 12, 4.5, rand() * 6.3);
  }
  // The church on the green, with its tower.
  {
    const x = VILLAGE.x + 6;
    const z = VILLAGE.z - 5;
    house(x, z, 8, 16, 7, 0.35);
    const y = valleyHeight(x, z);
    const tower = new THREE.Mesh(wallGeometry, wallMats[2]);
    tower.scale.set(4.5, 19, 4.5);
    tower.position.set(x - Math.sin(0.35) * 9, y, z + Math.cos(0.35) * 9);
    tower.rotation.y = -0.35;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.4, 10, 4).translate(0, 5, 0).rotateY(Math.PI / 4), roofMats[2]);
    spire.position.copy(tower.position).y += 19;
    spire.rotation.y = -0.35;
    group.add(tower, spire);
  }
  // A mill by the river, with its sails.
  {
    const x = VILLAGE.x - 120;
    const z = riverZ(x) - 26;
    const y = valleyHeight(x, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.6, 11, 8).translate(0, 5.5, 0), wallMats[0]);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.2, 3.5, 8).translate(0, 12.7, 0), roofMats[0]);
    body.position.set(x, y, z);
    cap.position.set(x, y, z);
    const sails = new THREE.Group();
    sails.name = 'Mill_Sails';
    for (let k = 0; k < 4; k++) {
      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.5, 8, 0.2).translate(0, 4.3, 0), wallMats[3]);
      sail.rotation.z = (k * Math.PI) / 2;
      sails.add(sail);
    }
    sails.position.set(x, y + 10, z - 3.4);
    group.add(body, cap, sails);
  }
  for (const m of group.children) m.matrixAutoUpdate = m.name === 'Mill_Sails';
  group.traverse((o) => o.updateMatrix());
  return { group, smoke, lamps };
}

/** Smoke from the village's chimneys: a few soft puffs each, rising and drifting off with the wind. */
function chimneySmoke(chimneys: THREE.Object3D[]): { mesh: THREE.InstancedMesh; update: (time: number) => void } {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(canvas);
  const PUFFS = 7;
  const material = hazed(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: 0xd9dde0, opacity: 0.55 }), 0.8, undefined, true);
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, Math.max(1, chimneys.length * PUFFS));
  mesh.name = 'Village_Smoke';
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  return {
    mesh,
    update: (time) => {
      // Faced toward the cliff, which is where it is seen from: from there a plane facing north-west is as good as a sprite.
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.PI + 0.6);
      chimneys.forEach((c, i) => {
        for (let k = 0; k < PUFFS; k++) {
          const age = (time * 0.07 + k / PUFFS + i * 0.37) % 1;
          at.copy(c.position).add(new THREE.Vector3(age * 14 + Math.sin(age * 5 + i) * 1.5, age * 22, -age * 5));
          const s = 2 + age * 9;
          size.set(s, s, s);
          m.compose(at, q, size);
          mesh.setMatrixAt(i * PUFFS + k, m);
          mesh.setColorAt(i * PUFFS + k, new THREE.Color(1, 1, 1).multiplyScalar(1 - age * 0.9));
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}

/**
 * The mountains behind home, as a painter puts them behind a landscape: three ridges one behind the
 * other, each a flat shape against the sky, paler and bluer the further off, with snow along the top
 * of the last. (They were a lit mesh with snow by slope: seen from the yard, a grey smear with streaks.)
 * Open to the south, over the valley. The pass to the north-east is a dip in the last ridge.
 */
function mountains(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Mountains';
  const centre = { x: -150, z: 0 };
  const layers = [
    { r: 1900, top: 260, rough: 0.9, color: 0x4d5a4c, ridge: 0x5f6b58, reach: 1.75, seed: 3 },
    { r: 2900, top: 520, rough: 1.1, color: 0x6a7582, ridge: 0x7d8894, reach: 1.85, seed: 11 },
    { r: 4300, top: 1150, rough: 1.3, color: 0x8a95a6, ridge: 0xf0f3f6, reach: 1.95, seed: 23 },
  ];
  const c = new THREE.Color();
  layers.forEach((layer, k) => {
    const n = 420;
    const position: number[] = [];
    const colors: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= n; i++) {
      const a = -layer.reach + (2 * layer.reach * i) / n;
      // Peaks and saddles: sharp crests from folded noise, broad shoulders under them.
      const p = a * 7 + layer.seed;
      const crest = 1 - Math.abs(noise(p * 0.55, layer.seed) * 2 - 1);
      const shoulder = noise(p * 0.18 + 5, layer.seed * 2);
      const crag = noise(p * 2.2, layer.seed + 9) * 0.12 * layer.rough;
      // Dying away to the sides, where the valley opens.
      const k2 = Math.max(0, Math.min(1, (layer.reach - Math.abs(a)) / 0.9));
      const side = k2 * k2 * (3 - 2 * k2);
      let h = layer.top * ((k === 0 ? 0.55 : 0.35) + 0.65 * crest ** 1.4 * 0.7 + 0.45 * shoulder + crag) * side;
      if (k === 2) h -= layer.top * 0.55 * Math.exp(-(((a - 0.55) / 0.07) ** 2));
      const [sx, cz] = [Math.sin(a), -Math.cos(a)];
      const x = centre.x + sx * layer.r;
      const z = centre.z + cz * layer.r;
      // The foot well under the horizon, a row just under the ridge, and the ridge: the colour changes only
      // near the top, as snow lies on the last ridge and light catches the nearer ones.
      const snowy = k === 2 ? Math.min(1, Math.max(0, (h - layer.top * 0.8) / (layer.top * 0.3))) : 0;
      // (Ragged where it ends, as snow lies in gullies and not on the ribs between.)
      const cap = k === 2 ? (40 + 220 * snowy) * (0.6 + 0.8 * noise(p * 3.1, 2)) : 30 + h * 0.15;
      // (Where a ridge dies away it goes down under the valley's floor: left 40 m above it, its end stood as a slab on the horizon.)
      const topY = VALLEY_Y - 90 + (130 + h) * side;
      position.push(x, VALLEY_Y - 200, z, x, topY - cap, z, x, topY, z);
      c.set(layer.color).multiplyScalar(0.9);
      colors.push(c.r, c.g, c.b);
      c.set(layer.color);
      colors.push(c.r, c.g, c.b);
      c.set(layer.color).lerp(new THREE.Color(layer.ridge), k === 2 ? snowy : 0.45);
      colors.push(c.r, c.g, c.b);
      if (i < n) {
        const [a0, b0] = [i * 3, i * 3 + 3];
        index.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1, a0 + 1, b0 + 1, a0 + 2, a0 + 2, b0 + 1, b0 + 2);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(index);
    // Flat colour, as painted: the air between does the rest. (Lit, they would show the strips they are made of.)
    const mesh = new THREE.Mesh(geometry, hazed(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), [0.42, 0.2, 0.11][k], undefined, true));
    mesh.renderOrder = -2 - k;
    group.add(mesh);
  });
  return group;
}

/** The tower: a thin dark shape far off to the south-east, standing over the horizon's haze. Nothing more is known of it. */
function tower(): THREE.Mesh {
  const shape = new THREE.LatheGeometry(
    [
      [60, 0], [52, 40], [40, 170], [46, 190], [34, 205], [30, 330], [38, 345], [26, 360], [6, 420], [0, 432],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    7
  );
  const mesh = new THREE.Mesh(shape, hazed(new THREE.MeshLambertMaterial({ color: 0x5a6070 }), 0.7));
  mesh.position.set(2600, VALLEY_Y + 40, 4600);
  mesh.name = 'Tower';
  return mesh;
}

/**
 * The top of the hill beyond the woods the hero walks in: the same height, out to the mountains and
 * along the whole cliff, so that from the edge the cliff is seen running off with land on top of it.
 * A little below the ground of the woods, which covers it where both are.
 */
function farTop(rand: () => number): { objects: THREE.Object3D[]; trees: CardTree[] } {
  const xs: number[] = [];
  for (let x = -1150; x <= 850; x += Math.abs(x + 150) < 300 ? 10 : 30) xs.push(x);
  const position: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const c = new THREE.Color();
  const rows = 40;
  for (const x of xs) {
    const edge = edgeZ(x);
    for (let j = 0; j <= rows; j++) {
      // Close together near the edge, where it is seen from.
      const t = 1 - (1 - j / rows) ** 2.2;
      const z = -2000 + (edge - 0.2 + 2000) * t;
      position.push(x, -0.3 + (j === rows ? -0.4 : 0), z);
      c.copy(GRASS[3]).lerp(WOOD, 0.45 + 0.3 * noise(x * 0.01, z * 0.01)).multiplyScalar(0.9 + 0.2 * hash(x, z));
      colors.push(c.r, c.g, c.b);
    }
  }
  const n = rows + 1;
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < rows; j++) {
      const a = i * n + j;
      index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry, hazed(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  ground.name = 'Far_Top';
  // Woods on it, past the thicket round home and back from the edge.
  const cone = mergeGeometries([new THREE.ConeGeometry(1, 0.7, 7).translate(0, 0.45, 0), new THREE.ConeGeometry(0.7, 0.55, 7).translate(0, 0.85, 0)])!;
  const material = hazed(new THREE.MeshToonMaterial({ gradientMap: getToonGradientMap() }), 1, INKED);
  const blocks = new Map<string, THREE.Matrix4[]>();
  const tones: THREE.Color[] = [];
  const trees: CardTree[] = [];
  const own = luck(77);
  for (let tries = 0, placed = 0; tries < 40000 && placed < 7000; tries++) {
    const x = -1100 + rand() * 2200;
    const z = -900 + rand() * 1000;
    const home = Math.hypot(x + 150, z + 4);
    // (Not where they can be seen close: plain cones beside the drawn trees look like what they are.)
    if (home < 140 || z > edgeZ(x) - 6 || noise(x * 0.01 + 4, z * 0.01) < 0.35 || rand() > 0.6 + 0.4 * Math.min(1, (home - 140) / 200)) continue;
    const s = 8 + rand() * 7;
    const key = `${Math.floor(x / 300)} ${Math.floor(z / 300)}`;
    if (!blocks.has(key)) blocks.set(key, []);
    blocks.get(key)!.push(new THREE.Matrix4().compose(new THREE.Vector3(x, -0.4, z), new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rand() * 6.3), new THREE.Vector3(s * 0.34, s * 1.2, s * 0.34)));
    tones.push(new THREE.Color([0x34472e, 0x3d5233, 0x2f3f2b][Math.floor(rand() * 3)]));
    trees.push({ x, y: -0.2, z, height: s * 1.5, model: Math.floor(own() * 2), tint: cardTint(own) });
    placed++;
  }
  const out: THREE.Object3D[] = [ground];
  let k = 0;
  for (const matrices of blocks.values()) {
    const mesh = new THREE.InstancedMesh(cone, material, matrices.length);
    matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, tones[k++ % tones.length]);
    });
    mesh.name = 'Top_Firs';
    mesh.computeBoundingSphere();
    out.push(mesh);
  }
  return { objects: out, trees };
}

/** The village's lit windows, as points a few pixels wide that show through the dark and the air. */
function windowLights(lamps: THREE.Vector3[]): { object: THREE.Object3D; show: (dark: number) => void } {
  const geometry = new THREE.BufferGeometry().setFromPoints(lamps);
  // A soft round dot.
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const r = Math.hypot(i + 0.5 - size / 2, j + 0.5 - size / 2) / (size / 2);
      const a = Math.max(0, 1 - r) ** 1.6;
      data.set([255, 255, 255, Math.round(a * 255)], (j * size + i) * 4);
    }
  }
  const dot = new THREE.DataTexture(data, size, size);
  dot.needsUpdate = true;
  const make = (px: number, color: number) =>
    new THREE.Points(geometry, new THREE.PointsMaterial({ color, size: px, sizeAttenuation: false, map: dot, transparent: true, depthWrite: false, fog: false, toneMapped: false, opacity: 0 }));
  const core = make(4, 0xffd08a);
  const halo = make(14, 0xff9a40);
  const object = new THREE.Group();
  object.name = 'Village_Lights';
  object.add(halo, core);
  object.visible = false;
  return {
    object,
    show: (dark) => {
      object.visible = dark > 0.02;
      (core.material as THREE.PointsMaterial).opacity = Math.min(1, dark * 1.4);
      (halo.material as THREE.PointsMaterial).opacity = Math.min(1, dark * 1.4) * 0.35;
    },
  };
}

/**
 * Hawks circling over the valley, below the cliff's top: seen from above, they say how high home is.
 * Each is two dark wings that beat now and then and glide between.
 */
function hawks(): { group: THREE.Group; update: (time: number) => void } {
  const group = new THREE.Group();
  group.name = 'Hawks';
  const wing = new THREE.BufferGeometry();
  // A body and two long wings, tips swept back: 1.3 m across.
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.35, 0.65, 0, -0.18, 0.12, 0, -0.05, 0, 0, 0.35, -0.12, 0, -0.05, -0.65, 0, -0.18, 0, 0, 0.35, 0.12, 0, -0.05, -0.12, 0, -0.05, 0, 0, -0.4, 0.12, 0, -0.05, -0.12, 0, -0.05], 3));
  wing.computeVertexNormals();
  const material = hazed(new THREE.MeshBasicMaterial({ color: 0x2b2622, side: THREE.DoubleSide }), 0.8, undefined, true);
  const birds = [
    { x: -120, z: 150, y: -45, r: 38, speed: 0.11, phase: 0 },
    { x: -60, z: 220, y: -70, r: 55, speed: -0.08, phase: 2 },
    { x: -210, z: 120, y: -30, r: 30, speed: 0.14, phase: 4 },
  ].map((b) => {
    const mesh = new THREE.Mesh(wing.clone(), material);
    mesh.scale.setScalar(1.6);
    group.add(mesh);
    return { ...b, mesh, base: (wing.getAttribute('position').array as Float32Array).slice() };
  });
  return {
    group,
    update: (time) => {
      for (const b of birds) {
        const a = time * b.speed + b.phase;
        b.mesh.position.set(b.x + Math.cos(a) * b.r, b.y + Math.sin(time * 0.2 + b.phase) * 4, b.z + Math.sin(a) * b.r);
        // Facing along the circle, banked into it.
        b.mesh.rotation.set(0, -a + (b.speed > 0 ? Math.PI : 0), Math.sign(b.speed) * 0.35, 'YXZ');
        // A few beats, then a long glide.
        const beat = (time * 0.35 + b.phase) % 1 < 0.25 ? Math.sin(time * 9 + b.phase) * 0.22 : 0.04;
        const at = b.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let k = 0; k < at.count; k++) {
          const x = b.base[k * 3];
          at.setY(k, Math.abs(x) > 0.3 ? beat * Math.abs(x) * 2 : 0);
        }
        at.needsUpdate = true;
      }
    },
  };
}

export interface Vista {
  group: THREE.Group;
  /** `light` is how light the day is (daytime.ts): 1 by day, 0 at night, when the village's windows are lit. */
  update(time: number, light?: number): void;
  /**
   * Put the far woods' plain shapes away for cards with pictures of the woods' own tree models:
   * pines, then oaks and birches (see treeCards.ts). `prepare` readies the models' shaders to be photographed.
   */
  cardTrees(renderer: THREE.WebGLRenderer, models: { pines: THREE.Object3D[]; leafy: THREE.Object3D[] }, prepare?: (on: boolean) => void): void;
}

export function createVista(scene: THREE.Scene, fallsX: number): Vista {
  let seed = 9001;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const group = new THREE.Group();
  group.name = 'Vista';
  const town = village(rand);
  const smoke = chimneySmoke(town.smoke);
  const flying = hawks();
  const lights = windowLights(town.lamps);
  const woods = farWoods(rand);
  const top = farTop(rand);
  // Cards go in here when the tree models are in (a group from the start, so the pool's mirror knows to leave it out).
  const cards = new THREE.Group();
  cards.name = 'Far_Cards';
  group.add(valleyMesh(), ...woods.meshes, ...waters(fallsX), town.group, lights.object, smoke.mesh, mountains(), tower(), ...top.objects, flying.group, cards);
  group.traverse((o) => {
    o.castShadow = false;
    o.receiveShadow = false;
  });
  scene.add(group);
  const sails = town.group.getObjectByName('Mill_Sails');
  return {
    group,
    cardTrees: (renderer, models, prepare) => {
      const all = [...models.pines.slice(0, 2), ...models.leafy.slice(0, 3)];
      if (all.length < 5) return;
      const sheet = photographTrees(renderer, all, prepare);
      const material = hazed(new THREE.MeshBasicMaterial({ color: 0xffffff }), 1, { key: 'card', change: turnToEye }, true);
      cards.add(...cardMeshes(sheet, woods.trees, material, 'Valley_Cards'), ...cardMeshes(sheet, top.trees, material, 'Top_Cards'));
      for (const mesh of [...woods.meshes, ...top.objects.filter((o) => o.name === 'Top_Firs')]) mesh.visible = false;
    },
    update: (time, light = 1) => {
      smoke.update(time);
      lights.show(1 - light);
      // Hawks go to roost.
      flying.group.visible = light > 0.4;
      if (flying.group.visible) flying.update(time);
      if (sails) {
        sails.rotation.z = time * 0.35;
        sails.updateMatrix();
      }
    },
  };
}
