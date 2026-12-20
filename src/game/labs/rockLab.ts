/**
 * The rock lab: `?rock`, or `?rock=boulder` to start close on one kind.
 *
 * Every kind of rock (world/rocks/rockShape.ts) side by side on a plain floor in the game's own light, painted
 * as the game paints them (rockMaterial.ts), with the hero's height beside them for scale. Turn them, change the
 * seed, go close on one, see the wire and the triangles, try a skin (a painted tiling texture, as the Gemini ones
 * will be) and the moss, all live. See docs/rocks.md.
 *
 * From a script: `__ROCK__` (see the end of this file).
 */
import { STONE_SKINS, type StoneSkin } from '../world/rocks/skins';
import * as THREE from 'three';
import { addDaylight, setPicture, SUN_OFFSET } from '../world/daylight';
import { rockMaterial, setRockSkin } from '../world/rocks/rockMaterial';
import { paintedStone } from '../world/rocks/paintedStone';
import { makeRock } from '../world/rocks/rocks';
import { ROCK_KINDS, triangles, type RockKind } from '../world/rocks/rockShape';

const GAP = 3.4;

/** A stand-in skin, drawn here, to see that the slot works before the painted ones exist: grey slabs with dark joints. */
function testSkin(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#7d766b';
  g.fillRect(0, 0, 512, 512);
  let s = 7;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < 512; y += 64) {
    for (let x = -(y % 128); x < 512; x += 128) {
      const v = 100 + Math.floor(r() * 40);
      g.fillStyle = `rgb(${v + 12},${v + 6},${v - 6})`;
      g.fillRect(x + 3, y + 3, 122, 58);
    }
  }
  g.strokeStyle = '#2b2620';
  g.lineWidth = 3;
  for (let y = 0; y <= 512; y += 64) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(512, y);
    g.stroke();
  }
  return new THREE.CanvasTexture(c);
}

export function startRockLab(start: string | null): void {
  document.getElementById('app')?.remove();
  document.getElementById('toast')?.remove();
  document.getElementById('loading')?.remove();
  document.title = 'Rock lab';
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#8f96a3';
  const bar = document.createElement('div');
  bar.id = 'rock-bar';
  bar.style.cssText = 'position:fixed;left:0;top:0;padding:8px;display:flex;flex-wrap:wrap;gap:5px;font:13px/1.2 ui-monospace,Menlo,monospace;color:#fff;z-index:2;max-width:80vw';
  document.body.appendChild(bar);
  const info = document.createElement('div');
  info.style.cssText = 'position:fixed;left:8px;bottom:8px;font:13px/1.4 ui-monospace,Menlo,monospace;color:#fff;text-shadow:0 1px 2px #000;z-index:2;white-space:pre';
  document.body.appendChild(info);

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  setPicture(renderer);
  renderer.domElement.style.cssText = 'display:block';
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8f96a3);
  const sun = addDaylight(scene);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x6f7a52, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const grid = new THREE.GridHelper(60, 60, 0x4a5238, 0x5d6745);
  grid.position.y = 0.002;
  scene.add(floor, grid);
  // The hero's height, 1.75 m, as a plain post: for scale.
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.75, 12), new THREE.MeshStandardMaterial({ color: 0xd8c7a8 }));
  post.position.set(-GAP * 0.75, 0.875, 1.6);
  post.castShadow = true;
  scene.add(post);

  const material = rockMaterial({ moss: 0.6 });
  const skin = testSkin();
  let seed = 1;
  let spin = true;
  let turn = 0.7;
  let close: RockKind | null = ROCK_KINDS.includes(start as RockKind) ? (start as RockKind) : null;
  const shelf = new THREE.Group();
  scene.add(shelf);
  const rocks = new Map<RockKind, THREE.Mesh>();
  const build = () => {
    for (const r of rocks.values()) {
      shelf.remove(r);
      r.geometry.dispose();
    }
    rocks.clear();
    ROCK_KINDS.forEach((kind, i) => {
      const rock = makeRock(kind, material, { seed });
      rock.position.x = (i - (ROCK_KINDS.length - 1) / 2) * GAP;
      shelf.add(rock);
      rocks.set(kind, rock);
    });
    report();
  };
  const report = () => {
    const lines = [...rocks].map(([k, r]) => `${k.padEnd(8)} ${String(Math.round(triangles(r.geometry))).padStart(6)} triangles  ${r.geometry.boundingBox!.getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(2)).join(' × ')} m`);
    info.textContent = `seed ${seed}${close ? `   close: ${close}` : ''}\n${lines.join('\n')}`;
  };

  const button = (label: string, act: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'font:inherit;padding:3px 8px;border-radius:4px;border:0;background:#2a2f3a;color:#fff;cursor:pointer';
    b.onclick = act;
    bar.appendChild(b);
    return b;
  };
  button('seed −', () => ((seed = Math.max(1, seed - 1)), build()));
  button('seed +', () => ((seed += 1), build()));
  button('turn', () => (spin = !spin));
  button('all', () => ((close = null), report()));
  for (const kind of ROCK_KINDS) button(kind, () => ((close = kind), report()));
  button('wire', () => (material.wireframe = !material.wireframe));
  button('skin', () => {
    const on = !material.userData.rock.uSkinOn.value;
    setRockSkin(material, on ? skin : null, 2.5);
    if (!on) material.color.set(0x6f685e);
  });
  button('moss', () => (material.userData.rock.uMoss.value = material.userData.rock.uMoss.value > 0 ? 0 : 0.6));

  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 200);
  const focus = new THREE.Vector3();
  let last = performance.now();
  /** Driven from a script (`npm run play`): time goes only by `step`. */
  let manual = false;
  const frame = (dt: number) => {
    if (spin) turn += dt * 0.35;
    const target = close ? rocks.get(close)! : null;
    if (target) {
      const box = target.geometry.boundingBox!;
      const r = target.geometry.boundingSphere!.radius;
      focus.set(target.position.x, (box.max.y + box.min.y) * 0.45, 0);
      camera.position.set(focus.x + Math.sin(turn) * r * 3.4, focus.y + r * 0.9, Math.cos(turn) * r * 3.4);
    } else {
      focus.set(0, 0.8, 0);
      camera.position.set(Math.sin(turn) * 6 + 0, 5.5, Math.cos(turn) * 3 + 14);
    }
    camera.lookAt(focus);
    sun.target.position.copy(focus);
    sun.position.copy(focus).add(SUN_OFFSET);
    const [w, h] = [window.innerWidth, window.innerHeight];
    if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio())) {
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(w, h);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!manual) frame(dt);
    requestAnimationFrame(tick);
  };
  build();
  requestAnimationFrame(tick);

  (window as unknown as Record<string, unknown>).__ROCK__ = {
    /** For `npm run play`, as the book lab: ready, step(seconds), and time only when stepped once `manual` is set. */
    ready: true,
    get manual() {
      return manual;
    },
    set manual(on: boolean) {
      manual = on;
    },
    step: (dt = 1 / 60) => frame(dt),
    kinds: ROCK_KINDS,
    /** Every rock again from this seed. */
    seed: (to: number) => ((seed = to), build()),
    /** Close on one kind, or null for all. */
    close: (kind: RockKind | null) => ((close = kind), report()),
    /** Stop the turning, at this angle (radians), or start it again with null. */
    turn: (to: number | null) => (to === null ? (spin = true) : ((spin = false), (turn = to))),
    wire: (on: boolean) => (material.wireframe = on),
    moss: (amount: number) => (material.userData.rock.uMoss.value = amount),
    /** A skin from a picture's address (a painted tiling texture), `'painted'` for the one drawn in code, `'test'` for the stand-in, or null for none. */
    skin: async (url: string | null, metres = 3) => {
      if (url === null) {
        setRockSkin(material, null);
        material.color.set(0x6f685e);
        return;
      }
      const tex = url === 'test' ? skin : url === 'painted' ? paintedStone(1) : await new THREE.TextureLoader().loadAsync(url);
      setRockSkin(material, tex, metres);
    },
    /**
     * Try a stone's look live (rocks/skins.ts): a kind's name ('cliff', 'wet'...) for its look as set, or a look of
     * your own: `{ file: 'assets/land/textures/rock_boulder.png', metres: 2.6, stone: 1.2, wide: 1.9, ink: 0.8, light: 1.1 }`.
     */
    look: async (look: string | (Partial<StoneSkin> & { file: string })) => {
      const l = typeof look === 'string' ? STONE_SKINS[look as keyof typeof STONE_SKINS] : { metres: 3, ...look };
      if (!l?.file) return;
      const tex = await new THREE.TextureLoader().loadAsync(`/${l.file.replace(/^\/+/, '')}`);
      setRockSkin(material, tex, l.metres, l);
    },
    stats: () => Object.fromEntries([...rocks].map(([k, r]) => [k, { triangles: triangles(r.geometry), size: r.geometry.boundingBox!.getSize(new THREE.Vector3()).toArray() }])),
    scene,
    camera,
    renderer,
  };
}
