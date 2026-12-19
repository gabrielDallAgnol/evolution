import * as THREE from 'three';
import { waterUniforms } from '../../engine3d/waterLight';

/**
 * Where the rain gets to. The world round the hero is drawn from straight above, and what is kept is
 * not its colour but the height of the first thing the rain meets: one height for what stops it and one for
 * leaves, which only slow it. The falling rain, the splashes, the ground, everything painted and
 * everything that can get wet ask this map, and nothing else decides what is under cover.
 *
 * The rule for what is in it: whatever casts a shadow keeps off the rain. So a new roof, rock or
 * tree needs nothing done, and a hole in a roof is a hole. (Things that move about and get wet themselves are
 * left out, or the hero would shelter himself.)
 */

const SIZE = 28;
const POINTS = 352;
const NOTHING = -100;
/** Seconds between looks at the world. */
const EVERY = 0.4;

export class RainMap {
  private readonly target = new THREE.WebGLRenderTarget(POINTS, POINTS, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private readonly eye = new THREE.OrthographicCamera(-SIZE / 2, SIZE / 2, SIZE / 2, -SIZE / 2, 0.1, 80);
  /** Writes heights, the higher one winning. */
  private readonly solid = heights('vec4(vHeight, -100.0, 0.0, 1.0)');
  private readonly leaf = heights('vec4(-100.0, vHeight, 0.0, 1.0)');
  private heights: Uint16Array | null = null;
  private corner = new THREE.Vector2();
  private since = Infinity;
  private reading = false;

  constructor(private readonly scene: THREE.Scene, private readonly world: THREE.Object3D) {
    this.eye.up.set(0, 0, -1);
    waterUniforms.uCover.value = this.target.texture;
  }

  /**
   * Look again, if it is time. `movers` are left out. `atOnce` waits for the answer, for checks that step the
   * game themselves; in play it comes a frame or two later, so that nothing stands still for it.
   */
  update(renderer: THREE.WebGLRenderer, dt: number, focus: { x: number; z: number }, movers: Iterable<THREE.Object3D>, atOnce: boolean): void {
    this.since += dt;
    if (this.since < EVERY || this.reading) return;
    this.since = 0;
    const cell = SIZE / POINTS;
    const [x, z] = [Math.round(focus.x / cell) * cell, Math.round(focus.z / cell) * cell];
    this.eye.position.set(x, 40, z);
    this.eye.lookAt(x, 0, z);

    /** Three kinds: no shelter at all, leaves on a living tree, and all the rest. */
    const nothing: THREE.Object3D[] = [];
    const leaves: THREE.Object3D[] = [];
    const solids: THREE.Object3D[] = [];
    const hidden: THREE.Object3D[] = [];
    const hide = (o: THREE.Object3D) => {
      if (!o.visible) return;
      o.visible = false;
      hidden.push(o);
    };
    for (const o of this.scene.children) if (o !== this.world) hide(o);
    for (const o of movers) hide(o);
    this.world.traverseVisible((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh && !(o as THREE.Sprite).isSprite) return;
      // (A roof of branches is painted as leaves are, but is laid to keep water out. A tree standing by itself, to be felled, has its leaves by name.)
      const growing = mesh.userData.leaves === true || /^leaves/.test(mesh.name);
      (!mesh.castShadow ? nothing : growing ? leaves : solids).push(o);
    });
    // (Hidden by their layer and not by `visible`, which would hide what hangs on them as well.)
    const only = (skip: THREE.Object3D[], draw: () => void) => {
      const masks = skip.map((o) => o.layers.mask);
      for (const o of skip) o.layers.mask = 0;
      draw();
      skip.forEach((o, i) => (o.layers.mask = masks[i]));
    };
    const { background, fog, overrideMaterial } = this.scene;
    const before = renderer.getRenderTarget();
    const auto = renderer.shadowMap.autoUpdate;
    const autoClear = renderer.autoClear;
    const color = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    this.scene.background = null;
    this.scene.fog = null;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(new THREE.Color().setRGB(NOTHING, NOTHING, 0), 1);
    renderer.clear();
    renderer.autoClear = false;
    only([...nothing, ...leaves], () => {
      this.scene.overrideMaterial = this.solid;
      renderer.render(this.scene, this.eye);
    });
    only([...nothing, ...solids], () => {
      this.scene.overrideMaterial = this.leaf;
      renderer.render(this.scene, this.eye);
    });
    Object.assign(this.scene, { background, fog, overrideMaterial });
    renderer.autoClear = autoClear;
    renderer.shadowMap.autoUpdate = auto;
    renderer.setClearColor(color, alpha);
    renderer.setRenderTarget(before);
    for (const o of hidden) o.visible = true;
    waterUniforms.uCoverRect.value.set(x - SIZE / 2, z - SIZE / 2, 1 / SIZE, 1);

    const into = new Uint16Array(POINTS * POINTS * 4);
    const keep = () => {
      this.heights = into;
      this.corner.set(x - SIZE / 2, z - SIZE / 2);
    };
    if (atOnce) {
      renderer.readRenderTargetPixels(this.target, 0, 0, POINTS, POINTS, into);
      keep();
    } else {
      this.reading = true;
      void renderer
        .readRenderTargetPixelsAsync(this.target, 0, 0, POINTS, POINTS, into)
        .then(keep, () => undefined)
        .finally(() => (this.reading = false));
    }
  }

  /** How much of the rain reaches a point: 1 under the open sky, about half under leaves, 0 under a roof. */
  openAt(x: number, y: number, z: number): number {
    if (!this.heights) return 1;
    let sum = 0;
    for (const [dx, dz] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) {
      const i = Math.floor(((x + dx - this.corner.x) / SIZE) * POINTS);
      const j = Math.floor((1 - (z + dz - this.corner.y) / SIZE) * POINTS);
      if (i < 0 || j < 0 || i >= POINTS || j >= POINTS) {
        sum += 1;
        continue;
      }
      const at = (j * POINTS + i) * 4;
      if (THREE.DataUtils.fromHalfFloat(this.heights[at]) > y) continue;
      sum += THREE.DataUtils.fromHalfFloat(this.heights[at + 1]) > y ? LEAVES_LET_THROUGH : 1;
    }
    return sum / 4;
  }
}

export const LEAVES_LET_THROUGH = 0.45;

function heights(out: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'Rain_Map',
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying float vHeight;
      void main() {
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 at = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          at = instanceMatrix * at;
        #endif
        at = modelMatrix * at;
        vHeight = at.y;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: `varying float vHeight;\nvoid main() { gl_FragColor = ${out}; }`,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    toneMapped: false,
  });
}
