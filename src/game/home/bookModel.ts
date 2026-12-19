import * as THREE from 'three';
import { createToonMaterial } from '../../engine3d/toonMaterial';

/**
 * A book as a thing in the world: an old hardcover, its leather the owner's drawing of a binding
 * laid open (public/assets/books/cover.jpg: back cover, spine, front cover, left to right), its
 * title tooled in gold on the spine by the game, so every new book needs only its title.
 *
 * The book's own space: the spine along the left edge (x = -width / 2), the front cover at +z, the
 * bottom at y = 0. The front cover hangs on the spine and can swing open (`open`).
 */

export const BOOK = { width: 0.17, height: 0.23, thickness: 0.045, board: 0.004 };

/** Where the spine is across the cover picture: from the back cover's edge to the front cover's. */
const SPINE_U = [0.437, 0.562] as const;
/** Where the empty panel for the title is on the spine, from its top: between the second and third bands. */
const TITLE_PANEL = [0.235, 0.365] as const;

let cover: THREE.Texture | null = null;
const coverTexture = () => {
  if (cover) return cover;
  cover = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/books/cover.jpg`);
  cover.colorSpace = THREE.SRGBColorSpace;
  cover.anisotropy = 4;
  return cover;
};

/** A flat face of the binding: its corner of the picture, from `u0` to `u1` across it. */
const face = (width: number, height: number, u0: number, u1: number) => {
  const geometry = new THREE.PlaneGeometry(width, height);
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0));
  return geometry;
};

/** Paper seen from its edge: cream, with fine lines where the leaves lie one on another. */
let edges: THREE.Texture | null = null;
const pageEdges = () => {
  if (edges) return edges;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#e4d4ad';
  g.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 2) {
    g.fillStyle = `rgba(110, 85, 50, ${0.06 + 0.1 * Math.abs(Math.sin(y * 12.9898) % 1)})`;
    g.fillRect(0, y, 64, 1);
  }
  edges = new THREE.CanvasTexture(canvas);
  edges.colorSpace = THREE.SRGBColorSpace;
  return edges;
};

/** The title, in gold, for the spine's panel: in capitals, a word or two to a line. */
const spineTitle = (title: string) => {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const words = title.toUpperCase().split(/\s+/);
  const size = words.length > 2 ? 22 : 26;
  g.font = `600 ${size}px Georgia, 'Times New Roman', serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const top = 64 - ((words.length - 1) * size * 1.15) / 2;
  words.forEach((word, i) => {
    const y = top + i * size * 1.15;
    // Pressed into the leather: a dark edge under the gold.
    g.fillStyle = 'rgba(30, 15, 5, 0.75)';
    g.fillText(word, 65, y + 1.5, 120);
    g.fillStyle = '#d6b464';
    g.fillText(word, 64, y, 120);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

export interface BookModel {
  object: THREE.Group;
  /** Swing the front cover open, 0 (shut) .. 1 (lying back flat). */
  open: (k: number) => void;
}

export function createBookModel(title: string): BookModel {
  const { width: W, height: H, thickness: T, board: B } = BOOK;
  const book = new THREE.Group();
  book.name = `Book_${title}`;
  const leather = createToonMaterial({ map: coverTexture() });
  const plainLeather = createToonMaterial({ color: 0x4a2f1e });
  const paper = createToonMaterial({ map: pageEdges() });
  const inside = createToonMaterial({ color: 0xcdbb92 });

  // The leaves, a little in from the boards on three sides.
  const leaves = new THREE.Mesh(new THREE.BoxGeometry(W - 0.007, H - 0.008, T - 2 * B), [paper, paper, paper, paper, inside, inside]);
  leaves.position.set(-0.0005, H / 2, 0);
  book.add(leaves);

  // The back board and the spine stay put; the front board swings on the spine.
  const back = new THREE.Group();
  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(W, H, B), plainLeather);
  backBoard.position.set(0, H / 2, -T / 2 + B / 2);
  const backFace = new THREE.Mesh(face(W, H, 0, SPINE_U[0]), leather);
  backFace.rotation.y = Math.PI;
  backFace.position.set(0, H / 2, -T / 2 - 0.0003);
  back.add(backBoard, backFace);

  const spineBoard = new THREE.Mesh(new THREE.BoxGeometry(B, H, T), plainLeather);
  spineBoard.position.set(-W / 2 + B / 2, H / 2, 0);
  const spineFace = new THREE.Mesh(face(T, H, SPINE_U[0], SPINE_U[1]), leather);
  spineFace.rotation.y = -Math.PI / 2;
  spineFace.position.set(-W / 2 - 0.0003, H / 2, 0);
  const panel = (TITLE_PANEL[1] - TITLE_PANEL[0]) * H;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(T * 0.92, panel), new THREE.MeshBasicMaterial({ map: spineTitle(title), transparent: true, depthWrite: false }));
  label.rotation.y = -Math.PI / 2;
  label.position.set(-W / 2 - 0.0006, H * (1 - (TITLE_PANEL[0] + TITLE_PANEL[1]) / 2), 0);
  back.add(spineBoard, spineFace, label);

  const hinge = new THREE.Group();
  hinge.position.set(-W / 2, 0, T / 2);
  const frontBoard = new THREE.Mesh(new THREE.BoxGeometry(W, H, B), plainLeather);
  frontBoard.position.set(W / 2, H / 2, -B / 2);
  const frontFace = new THREE.Mesh(face(W, H, SPINE_U[1], 1), leather);
  frontFace.position.set(W / 2, H / 2, 0.0003);
  hinge.add(frontBoard, frontFace);

  book.add(back, hinge);
  book.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh !== label) mesh.castShadow = true;
  });

  return {
    object: book,
    open: (k) => {
      hinge.rotation.y = -Math.PI * THREE.MathUtils.clamp(k, 0, 1);
    },
  };
}
