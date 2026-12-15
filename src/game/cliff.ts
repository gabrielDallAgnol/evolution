import * as THREE from 'three';
import { getToonGradientMap } from '../engine3d/toonMaterial';
import { loadStaticGlb } from './assets';
import { addForestShader } from './forest';
import { edgeZ, FALLS_X, noise, valleyHeight } from './hill';
import { WATER_Y } from './land';
import type { Level } from './level';
import { hazed, withWorld } from './vista';

/**
 * The cliff south of the house (docs/home-hill-plan.md): its face, from the lip down to the scree
 * 120 m below; the falls, where the stream goes over; and the big tree that stands alone at the edge.
 * The line of the edge is hill.ts's; the hero is kept from it by level.ts.
 */

/**
 * The rock close up, drawn per pixel from where it is: blotches a metre or two across, beds of
 * stone a few metres thick with soft joints, and here and there cracks that run down it. Not on the turf at the lip.
 */
const ROCK = /* glsl */ `
float rockHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rockNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rockHash(i), rockHash(i + vec3(1, 0, 0)), f.x), mix(rockHash(i + vec3(0, 1, 0)), rockHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(rockHash(i + vec3(0, 0, 1)), rockHash(i + vec3(1, 0, 1)), f.x), mix(rockHash(i + vec3(0, 1, 1)), rockHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float rockDetail(vec3 p) {
  if (p.y > -1.3) return 1.0;
  float blotch = 0.86 + 0.28 * rockNoise(p * 0.45) + 0.1 * rockNoise(p * 2.3);
  // Beds of stone a few metres thick, their joints soft and not everywhere.
  float wobble = rockNoise(p * vec3(0.08, 0.0, 0.08)) * 1.6;
  float bed = abs(fract(p.y / 3.4 + wobble) - 0.5);
  float beds = 1.0 - 0.16 * smoothstep(0.38, 0.5, bed) * smoothstep(0.35, 0.6, rockNoise(p * 0.21 + 7.0));
  // Cracks, here and there: down the face, and only where a patch of the rock is broken.
  float crack = abs(rockNoise(p * vec3(0.7, 0.09, 0.7)) - 0.5);
  float broken = smoothstep(0.58, 0.78, rockNoise(p * 0.13 + 3.0));
  float cracks = 1.0 - 0.3 * broken * (1.0 - smoothstep(0.0, 0.05, crack));
  float k = smoothstep(-1.3, -2.2, p.y);
  return mix(1.0, blotch * beds * cracks, k);
}
`;

/** Where the big tree stands: east of the house, a few steps back from the edge. */
export const BIG_TREE = { x: -127, z: edgeZ(-127) - 3.2, height: 12.5 };

/** Out from the edge, at a depth below the lip: a little lip of turf, then rock that leans out as it goes down, in bands with ledges. */
function faceOut(s: number, y: number): number {
  const d = -y;
  const batter = d * 0.07;
  const band = Math.floor(d / 6.5 + 0.6 * noise(s * 0.02, 3));
  // Each band of rock stands a little out from, or back under, the one above.
  const ledge = (noise(band * 1.7, s * 0.035) - 0.5) * 2.6;
  const rough = (noise(s * 0.16, d * 0.12) - 0.5) * 2.2 + (noise(s * 0.6 + 7, d * 0.5) - 0.5) * 0.6;
  // Right under the lip the turf and soil overhang a little before the rock begins.
  const lip = d < 1.4 ? -0.35 * Math.sin((d / 1.4) * Math.PI) : 0;
  // Buttresses and gullies: whole columns of rock that stand out, or are worn back, more the lower they go.
  const columns = (noise(s * 0.018, 11) - 0.5) * 9 + (noise(s * 0.055, 5) - 0.5) * 3.5;
  const gully = -2.4 * Math.max(0, 1 - Math.abs(((s * 0.021 + noise(s * 0.01, 2)) % 1) - 0.5) * 9);
  const settle = Math.min(1, d / 4);
  return lip + (batter + ledge + rough) * settle + (columns + gully) * Math.min(1, d / 18);
}

function faceGeometry(): { geometry: THREE.BufferGeometry; camera: THREE.BufferGeometry } {
  // Along the edge: a metre apart near home, coarser where it runs off into the distance.
  const xs: number[] = [];
  // Until it has gone round behind the nearest ridge of the mountains (about 850 m either way of home): ending
  // short of that, the hilltop beyond showed as a slab against the sky.
  for (let x = -1150; x <= 850; ) {
    xs.push(x);
    x += Math.abs(x + 150) < 110 ? 1 : Math.abs(x + 150) < 300 ? 3 : Math.abs(x + 150) < 600 ? 8 : 16;
  }
  const depths: number[] = [];
  for (let d = 0; d < 135; ) {
    depths.push(d);
    d += d < 3 ? 0.35 : d < 20 ? 1 : 2.5;
  }
  const position: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const along: number[] = [];
  let s = 0;
  xs.forEach((x, i) => {
    if (i > 0) s += Math.hypot(x - xs[i - 1], edgeZ(x) - edgeZ(xs[i - 1]));
    along.push(s);
  });
  const c = new THREE.Color();
  const rock = [new THREE.Color(0x8b8274), new THREE.Color(0x766d61), new THREE.Color(0x9a8f7d), new THREE.Color(0x6c665d)];
  const turf = new THREE.Color(0x5f6649);
  const soil = new THREE.Color(0x5a4a3a);
  xs.forEach((x, i) => {
    const z0 = edgeZ(x);
    const dz = (edgeZ(x + 0.5) - edgeZ(x - 0.5)) / 1;
    const l = Math.hypot(1, dz);
    const [nx, nz] = [-dz / l, 1 / l];
    for (const d of depths) {
      const out = faceOut(along[i], -d);
      const [px, pz] = [x + nx * out, z0 + nz * out];
      // The last row goes into the scree, below wherever the valley's floor is there.
      const y = d === depths[depths.length - 1] ? valleyHeight(px + nx * 2, pz + nz * 2) - 4 : -d;
      position.push(px, y, pz);
      const band = Math.floor(d / 6.5 + 0.6 * noise(along[i] * 0.02, 3));
      c.copy(rock[Math.abs(band) % rock.length]).lerp(rock[(Math.abs(band) + 1) % rock.length], noise(along[i] * 0.05, d * 0.3) * 0.6);
      c.multiplyScalar(0.86 + 0.28 * noise(along[i] * 0.4, d * 0.4));
      // Dark streaks where water runs down after rain, and paler rock where a slab has come away.
      c.multiplyScalar(1 - 0.28 * Math.max(0, noise(along[i] * 0.35, d * 0.015) - 0.55) * 2.5);
      if (noise(along[i] * 0.09 + 3, d * 0.06) > 0.78) c.lerp(new THREE.Color(0xb5aa95), 0.45);
      if (d < 0.5) c.copy(turf);
      else if (d < 1.4) c.copy(soil).lerp(turf, 0.2);
      colors.push(c.r, c.g, c.b);
    }
  });
  const n = depths.length;
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j;
      index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Ledges that face up catch moss and grass.
  const normal = geometry.getAttribute('normal');
  for (let k = 0; k < normal.count; k++) {
    const up = normal.getY(k);
    if (up > 0.45 && position[k * 3 + 1] < -1.5) {
      c.setRGB(colors[k * 3], colors[k * 3 + 1], colors[k * 3 + 2]).lerp(turf, Math.min(1, (up - 0.45) * 2.2));
      colors.splice(k * 3, 3, c.r, c.g, c.b);
    } else if (up < -0.2) {
      // Under an overhang it is in shade.
      colors.splice(k * 3, 3, colors[k * 3] * 0.75, colors[k * 3 + 1] * 0.75, colors[k * 3 + 2] * 0.75);
    }
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // What stops the camera: only the top of the face near home, where the camera can be.
  const near: number[] = [];
  xs.forEach((x, i) => {
    if (Math.abs(x + 150) > 75 || i === xs.length - 1) return;
    for (let j = 0; j < n - 1 && depths[j + 1] < 14; j++) {
      const a = i * n + j;
      near.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  });
  const camera = new THREE.BufferGeometry();
  camera.setAttribute('position', geometry.getAttribute('position'));
  camera.setIndex(near);
  return { geometry, camera };
}

/** The falls: the stream leaves the lip, curves out, and falls as a sheet that frays into spray. */
function falls(): { group: THREE.Group; update: (time: number) => void } {
  const group = new THREE.Group();
  group.name = 'Falls';
  const lip = edgeZ(FALLS_X);
  const rows = 80;
  const across = 7;
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const drop = -valleyHeight(FALLS_X, lip + 12) + 2;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    // Water leaving the lip at about 2.4 m/s: out = v t, down = g t² / 2, down to the foot.
    const fall = t * t * drop;
    const time = Math.sqrt((2 * fall) / 9.8);
    const out = 2.4 * time + 0.6 * t;
    const width = 2.4 + t * 3.2;
    for (let i = 0; i <= across; i++) {
      const u = i / across - 0.5;
      position.push(FALLS_X + u * width + Math.sin(t * 7 + u * 3) * 0.3 * t, WATER_Y - fall, lip - 0.7 + out + Math.abs(u) * 0.3 * t);
      uv.push(i / across, t * drop * 0.12);
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i;
      index.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const uniforms = { uTime: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniforms },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime;
      varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      void main() {
        // Streaks that run down, faster the further they have fallen, broken across.
        float y = vUv.y - uTime * (0.9 + vUv.y * 0.08);
        float streak = n(vec2(vUv.x * 18.0, y * 2.0)) * 0.6 + n(vec2(vUv.x * 41.0, y * 5.0)) * 0.4;
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float fray = smoothstep(0.25, 0.75, streak + 0.25 - vUv.y * 0.02);
        float a = edge * mix(0.55, 0.92, fray);
        vec3 c = mix(vec3(0.62, 0.72, 0.76), vec3(0.95, 0.97, 0.98), fray);
        gl_FragColor = vec4(c, a);
        #include <fog_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  hazed(material, 0.45, undefined, true);
  const sheet = new THREE.Mesh(geometry, material);
  sheet.name = 'Falls_Sheet';
  sheet.renderOrder = 3;
  group.add(sheet);
  // Spray at the foot, where the water hits the rocks: soft puffs that rise and drift.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.7)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const PUFFS = 26;
  const spray = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    hazed(new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, color: 0xeef3f5, opacity: 0.5 }), 0.45, undefined, true),
    PUFFS
  );
  spray.name = 'Falls_Spray';
  spray.frustumCulled = false;
  const foot = new THREE.Vector3(FALLS_X, WATER_Y - drop + 1, lip - 0.7 + 2.4 * Math.sqrt((2 * drop) / 9.8) + 0.6);
  group.add(spray);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  return {
    group,
    update: (time) => {
      uniforms.uTime.value = time;
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, 0);
      for (let k = 0; k < PUFFS; k++) {
        const age = (time * 0.18 + k / PUFFS) % 1;
        const a = k * 2.4;
        at.set(foot.x + Math.cos(a) * (2 + age * 9), foot.y + age * 14, foot.z + Math.sin(a) * (2 + age * 6) + age * 4);
        const s = 4 + age * 10;
        size.set(s, s, s);
        m.compose(at, q, size);
        spray.setMatrixAt(k, m);
      }
      spray.instanceMatrix.needsUpdate = true;
    },
  };
}

export interface Cliff {
  group: THREE.Group;
  /** Where the falls are heard from: the lip, where the stream goes over. */
  fallsAt: THREE.Vector3;
  update(time: number): void;
}

/** Built after the level and before the forest is drawn: it clears the trees from round the big tree. */
export function createCliff(level: Level): Cliff {
  const group = new THREE.Group();
  group.name = 'Cliff';
  level.group.add(group);
  const { geometry, camera } = faceGeometry();
  const material = hazed(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: getToonGradientMap() }), 0.6, {
    key: 'rock',
    change: (shader) => {
      withWorld(shader);
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${ROCK}\nvoid main() {`).replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= rockDetail(vWorld);');
    },
  });
  const face = new THREE.Mesh(geometry, material);
  face.name = 'Cliff_Face';
  face.receiveShadow = true;
  group.add(face);
  const stop = new THREE.Mesh(camera, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  stop.name = 'Cliff_Camera';
  stop.visible = false;
  group.add(stop);
  level.cameraSolids.push(stop);

  const water = falls();
  group.add(water.group);

  // The big tree: alone, so nothing else grows close to it.
  for (let i = level.trees.length - 1; i >= 0; i--) {
    const t = level.trees[i];
    if (Math.hypot(t.x - BIG_TREE.x, t.z - BIG_TREE.z) > 7) continue;
    level.blockers.splice(level.blockers.indexOf(t.blocker), 1);
    level.trees.splice(i, 1);
  }
  void loadStaticGlb('land/tree_oak_a.glb').then((model) => {
    if (!model) return;
    const box = new THREE.Box3().setFromObject(model);
    const scale = BIG_TREE.height / Math.max(0.1, box.max.y - box.min.y);
    model.scale.setScalar(scale);
    model.position.set(BIG_TREE.x, -box.min.y * scale - 0.05, BIG_TREE.z);
    model.rotation.y = 2.2;
    model.name = 'Big_Tree';
    // Drawn as the woods' trees are: leaves in clumps that face the eye, stirring in the wind like the rest.
    const seen = new Set<THREE.Material>();
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (seen.has(m)) continue;
        seen.add(m);
        addForestShader(m, m.alphaTest > 0 ? 0.0011 / scale : 0, false, mesh.geometry.hasAttribute('_center'));
      }
    });
    group.add(model);
    const r = 0.34 * scale;
    level.blockers.push({ x0: BIG_TREE.x - r, x1: BIG_TREE.x + r, z0: BIG_TREE.z - r, z1: BIG_TREE.z + r, y0: 0, y1: 4, round: r });
  });

  return {
    group,
    fallsAt: new THREE.Vector3(FALLS_X, WATER_Y, edgeZ(FALLS_X)),
    update: (time) => water.update(time),
  };
}
