import * as THREE from 'three';
import { SUN_OFFSET } from './daylight';

/**
 * Far trees drawn as pictures of the near ones. Each tree model the woods use is photographed
 * once, as it loads, from two sides and from a little above (as the valley is seen from the cliff),
 * with the game's own light, materials, leaf cards and ink. A far tree is then a single card that
 * turns to face the eye, showing that picture: so the woods below the cliff are drawn in the same
 * hand as the woods round home, and a new tree model gets its far self without anybody drawing it.
 */

/** Pixels of one picture in the sheet. */
const CELL_W = 256;
const CELL_H = 384;
/** How far above level the pictures are taken from, in radians: the valley seen from the edge. */
const ELEVATION = 0.35;
/** Sides each tree is taken from. */
const VIEWS = 2;

export interface CardSheet {
  texture: THREE.Texture;
  /** For each model and view: where its picture is in the sheet, and how big it is in metres for a model 1 m tall. */
  cells: Array<{ model: number; view: number; u: number; v: number; du: number; dv: number; width: number; height: number; base: number }>;
}

/**
 * Photograph `models` (each standing on y = 0) into one sheet. The renderer is borrowed for a
 * moment; nothing else of the scene is touched.
 */
export function photographTrees(renderer: THREE.WebGLRenderer, models: THREE.Object3D[], prepare?: (on: boolean) => void): CardSheet {
  const target = new THREE.WebGLRenderTarget(CELL_W * models.length, CELL_H * VIEWS, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });
  const stage = new THREE.Scene();
  stage.add(new THREE.HemisphereLight(0xc4d0e6, 0x4a433c, 1.7));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.3);
  stage.add(sun, sun.target);
  // Nearly straight lines of sight from far off, as the valley's trees are seen. (Not an orthographic
  // camera: the leaves' own shader takes a depth of 1 for the lens itself, and hides them.)
  const eye = new THREE.PerspectiveCamera(3, CELL_W / CELL_H, 10, 2000);
  const cells: CardSheet['cells'] = [];
  const box = new THREE.Box3();
  const corner = new THREE.Vector3();
  const viewport = renderer.getViewport(new THREE.Vector4());
  const scissor = renderer.getScissor(new THREE.Vector4());
  const scissorOn = renderer.getScissorTest();
  const before = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), autoClear: renderer.autoClear, shadows: renderer.shadowMap.enabled };
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  renderer.shadowMap.enabled = false;
  renderer.clear();
  prepare?.(true);
  models.forEach((original, m) => {
    const model = original.clone();
    model.position.set(0, 0, 0);
    model.rotation.set(0, 0, 0);
    model.scale.setScalar(1);
    model.updateMatrixWorld(true);
    stage.add(model);
    box.setFromObject(model);
    const tall = Math.max(box.max.y, 0.01);
    for (let view = 0; view < VIEWS; view++) {
      const yaw = (view / VIEWS) * Math.PI + 0.4;
      const toEye = new THREE.Vector3(Math.sin(yaw) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(yaw) * Math.cos(ELEVATION));
      const middle = box.getCenter(new THREE.Vector3());
      eye.position.copy(middle).addScaledVector(toEye, 600);
      eye.lookAt(middle);
      eye.updateMatrixWorld(true);
      // How much of the picture the tree takes, seen from there: its box's corners in the eye's view.
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let k = 0; k < 8; k++) {
        corner.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).applyMatrix4(eye.matrixWorldInverse);
        const s = -1 / corner.z;
        x0 = Math.min(x0, corner.x * s); x1 = Math.max(x1, corner.x * s);
        y0 = Math.min(y0, corner.y * s); y1 = Math.max(y1, corner.y * s);
      }
      // Leaf cards turn to face the eye and reach a little past the box: a margin round it. The eye is
      // moved sideways onto the middle of the picture (it is so far off that this is as good as aiming).
      const span = Math.max((y1 - y0) / 2, (x1 - x0) / 2 / eye.aspect) * 1.12;
      const right = new THREE.Vector3().setFromMatrixColumn(eye.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(eye.matrixWorld, 1);
      eye.position.addScaledVector(right, ((x0 + x1) / 2) * 600).addScaledVector(up, ((y0 + y1) / 2) * 600);
      eye.fov = THREE.MathUtils.radToDeg(2 * Math.atan(span));
      eye.updateMatrixWorld(true);
      eye.updateProjectionMatrix();
      // The sun stands where it does in the world, turned with the view (the eye looks along -z there).
      sun.position.copy(SUN_OFFSET).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw).add(middle);
      sun.target.position.copy(middle);
      sun.target.updateMatrixWorld();
      // (A target keeps its own viewport: set it there, then take the target up again.)
      target.viewport.set(m * CELL_W, view * CELL_H, CELL_W, CELL_H);
      target.scissor.copy(target.viewport);
      target.scissorTest = true;
      renderer.setRenderTarget(target);
      renderer.render(stage, eye);
      // Where the root comes in the picture, and how many metres the picture covers.
      const root = new THREE.Vector3(0, 0, 0).project(eye);
      const metresHigh = 2 * span * 600;
      cells.push({
        model: m,
        view,
        u: (m * CELL_W) / target.width,
        v: (view * CELL_H) / target.height,
        du: CELL_W / target.width,
        dv: CELL_H / target.height,
        width: (metresHigh * eye.aspect) / tall,
        height: metresHigh / tall,
        base: (root.y + 1) / 2,
      });
    }
    stage.remove(model);
  });
  prepare?.(false);
  renderer.setRenderTarget(before.target);
  renderer.setViewport(viewport);
  renderer.setScissor(scissor);
  renderer.setScissorTest(scissorOn);
  renderer.setClearColor(before.color, before.alpha);
  renderer.autoClear = before.autoClear;
  renderer.shadowMap.enabled = before.shadows;
  return { texture: target.texture, cells };
}

/** One far tree: where its root is, how tall it is in metres, which model, and a tint. */
export interface CardTree {
  x: number;
  y: number;
  z: number;
  height: number;
  model: number;
  tint: THREE.Color;
}

/**
 * Cards for many trees, in as many draws as there are blocks. `material` is given the sheet and
 * the turning; `prepare` is how the caller adds its own changes (the haze).
 */
export function cardMeshes(sheet: CardSheet, trees: CardTree[], material: THREE.MeshBasicMaterial, name: string, blockSize = 300): THREE.InstancedMesh[] {
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  material.map = sheet.texture;
  material.alphaTest = 0.5;
  material.side = THREE.DoubleSide;
  const blocks = new Map<string, CardTree[]>();
  for (const t of trees) {
    const key = `${Math.floor(t.x / blockSize)} ${Math.floor(t.z / blockSize)}`;
    if (!blocks.has(key)) blocks.set(key, []);
    blocks.get(key)!.push(t);
  }
  const out: THREE.InstancedMesh[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  let k = 0;
  for (const mine of blocks.values()) {
    const geometry = quad.clone();
    const cell = new Float32Array(mine.length * 4);
    const base = new Float32Array(mine.length);
    const mesh = new THREE.InstancedMesh(geometry, material, mine.length);
    mine.forEach((t, i) => {
      const views = sheet.cells.filter((c) => c.model === t.model);
      const c = views[k++ % views.length];
      cell.set([c.u, c.v, c.du, c.dv], i * 4);
      base[i] = c.base;
      // The card's size is in the matrix, so that each block knows how far its trees reach.
      mesh.setMatrixAt(i, m.compose(p.set(t.x, t.y, t.z), q, s.set(c.width * t.height, c.height * t.height, c.width * t.height)));
      mesh.setColorAt(i, t.tint);
    });
    geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 4));
    geometry.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 1));
    mesh.name = name;
    mesh.computeBoundingSphere();
    out.push(mesh);
  }
  return out;
}

/** The turning, for a material's shader: the card stands on its root and faces the eye. */
export function turnToEye(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'attribute vec4 aCell;\nattribute float aBase;\nvoid main() {')
    .replace(
      '#include <project_vertex>',
      `vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
      vec2 cardSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
      mvPosition.xy += vec2(position.x, position.y - aBase) * cardSize;
      gl_Position = projectionMatrix * mvPosition;`
    )
    .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = aCell.xy + uv * aCell.zw;');
}
