import * as THREE from 'three';
import type { LeafThroughObject } from 'leafthrough';
import { coverBack, coverFront, endpaper, unwhite } from './bookPages';

/**
 * Hard covers for a LeafThrough book (docs/house-building.md, "The book in 3D"): two boards and a
 * leather spine between them, as wide as the block of leaves is thick.
 *
 * LeafThrough has no boards: its covers are leaves like the rest, printed with the leather. Here the
 * first and last leaves (the front and back covers) are hidden and a board drawn in each one's place,
 * turned with it but stiff: their curl is taken away, so they swing flat about the spine as a board
 * does. Each board stands off the table where its leaf would (LeafThrough's `uStackGap`) and is turned
 * by its leaf's angle (`uFlipRotation`). The spine is a leather band from the back board's spine edge
 * to the front board's, bowed out away from the leaves: shut, it spans the whole block.
 *
 * A shut board presses the leaves flat. LeafThrough bows resting leaves up off the spine (up to 0.048
 * of a page, about 8 mm, more than the whole block is thick), and shut under a flat board they rose
 * through it. Here their bow (`uStackLift`, which scales the bow and the wrinkles) is taken away while
 * a board is shut on them, and comes back as it opens.
 *
 * In LeafThrough's own units (a page 1 wide, the spine up the y axis, the pages on z = 0 facing +z).
 * It reaches into LeafThrough's engine, which is private: written against leafthrough 0.1.8.
 */

/** How much bigger than the leaves a board is, all round, and how thick, in page widths (a page is 170 mm). */
const OVERHANG = 0.022;
const THICK = 0.02;
/** How far the spine bows out, as a share of its width, and how thick its leather is (over the board's thickness). */
const BOW = 0.32;
const SPINE_LEATHER = 0.006;
/** The lowest the spine may bow, in the book's own units: the table under it in the lab (bookLab.ts) is at -0.04. */
const FLOOR = -0.038;
/** How wide the leather folded over a board's edges shows inside it, as a share of the board's width. */
const TURN_IN = 0.055;
const SPINE_STEPS = 14;
const LEATHER_EDGE = 0x3b2416;

interface Sheet {
  index: number;
  mesh: THREE.Object3D;
  curve: { arc: number };
  curveTarget: { arc: number };
  progress: number;
  uniforms: { uStackGap: { value: number }; uStackLift: { value: number }; uFlipRotation: { value: THREE.Vector2 } };
  __board?: boolean;
}
interface SpreadEngine {
  sheets: Sheet[];
  group: THREE.Group;
  settings: { paper: { sheetGap: number } };
  applyUniforms: (sheet: Sheet) => void;
}

const texture = (canvas: HTMLCanvasElement | HTMLImageElement) => {
  const t = canvas instanceof HTMLCanvasElement ? new THREE.CanvasTexture(canvas) : new THREE.Texture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
};

let leather: Promise<HTMLImageElement | null> | null = null;
/** The owner's binding picture (public/assets/books/cover.jpg): back cover, spine, front cover. */
const binding = () =>
  (leather ??= new Promise((done) => {
    const i = new Image();
    i.onload = () => done(i);
    i.onerror = () => done(null);
    i.src = `${import.meta.env.BASE_URL}assets/books/cover.jpg`;
  }));

/** The inside of a board: the endpaper pasted down, and round it the leather folded over the board's edges. */
const turnedIn = async (paper: HTMLCanvasElement) => {
  const img = await binding();
  const c = document.createElement('canvas');
  c.width = paper.width;
  c.height = paper.height;
  const g = c.getContext('2d')!;
  if (img) {
    g.drawImage(img, img.width * 0.6, img.height * 0.1, img.width * 0.35, img.height * 0.8, 0, 0, c.width, c.height);
    unwhite(g, c.width, c.height);
  }
  else {
    g.fillStyle = '#4a2f1e';
    g.fillRect(0, 0, c.width, c.height);
  }
  const m = Math.round(c.width * TURN_IN);
  g.save();
  g.shadowColor = 'rgba(20, 10, 2, 0.55)';
  g.shadowBlur = 10;
  g.drawImage(paper, m, m, c.width - 2 * m, c.height - 2 * m);
  g.restore();
  return c;
};

/** The spine's leather, from the middle of the owner's binding picture, with the title in gold in its panel. */
const spineLeather = async (title: string) => {
  const img = await binding();
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 1300;
  const g = c.getContext('2d')!;
  if (img) {
    g.drawImage(img, img.width * 0.437, 0, img.width * 0.125, img.height, 0, 0, c.width, c.height);
    unwhite(g, c.width, c.height);
  } else {
    g.fillStyle = '#4a2f1e';
    g.fillRect(0, 0, c.width, c.height);
  }
  // The title runs up the spine, read with the book lying on its back, as on most books since.
  g.save();
  g.translate(c.width / 2, c.height * 0.5);
  g.rotate(-Math.PI / 2);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `600 64px 'Big Caslon', 'Hoefler Text', Georgia, serif`;
  g.fillStyle = 'rgba(25, 12, 4, 0.8)';
  g.fillText(title.toUpperCase(), 2, 3);
  g.fillStyle = '#d6b464';
  g.fillText(title.toUpperCase(), 0, 0);
  g.restore();
  return c;
};

export interface Boards {
  /** Turn and lift the boards and bend the spine to where their leaves are. Call after `tick()`, before drawing. */
  update: () => void;
}

/** Puts hard covers on the book. Returns null while its pages are not yet laid out. */
export async function addBoards(book: LeafThroughObject, title: string, pageAspect: number): Promise<Boards | null> {
  const engine = (book as unknown as { view?: { engine?: SpreadEngine } }).view?.engine;
  if (!engine?.sheets?.length || typeof engine.applyUniforms !== 'function') return null;
  const front = engine.sheets[0];
  const back = engine.sheets[engine.sheets.length - 1];
  front.__board = back.__board = true;

  // Stiff: whatever LeafThrough would curl a board by, it does not.
  const proto = Object.getPrototypeOf(engine) as SpreadEngine & { __boards?: boolean };
  if (!proto.__boards) {
    proto.__boards = true;
    const apply = proto.applyUniforms;
    proto.applyUniforms = function (this: SpreadEngine, sheet) {
      if (sheet.__board) sheet.curve.arc = sheet.curveTarget.arc = 0;
      apply.call(this, sheet);
      if (sheet.__board) return;
      // Pressed flat by a shut board: the front board shut lies on the leaves still to be read, the back board shut on those read.
      const [first, last] = [this.sheets[0], this.sheets[this.sheets.length - 1]];
      if (!first?.__board || !last?.__board) return;
      const open = (k: number) => THREE.MathUtils.smoothstep(k, 0, 0.35);
      const press = sheet.progress < 0.5 ? open(first.progress) : open(1 - last.progress);
      sheet.uniforms.uStackLift.value *= press;
    };
  }

  const [outsideFront, outsideBack, insideFront, insideBack, spine] = await Promise.all([
    coverFront(title),
    coverBack(),
    turnedIn(endpaper(`${title}:board-front`)),
    turnedIn(endpaper(`${title}:board-back`)),
    spineLeather(title),
  ]);
  const edge = new THREE.MeshStandardMaterial({ color: LEATHER_EDGE, roughness: 0.75 });
  const face = (canvas: HTMLCanvasElement, rough = 0.7) => new THREE.MeshStandardMaterial({ map: texture(canvas), roughness: rough });
  const [W, H] = [1 + OVERHANG, pageAspect + 2 * OVERHANG];
  /** How wide the spine is: the block of leaves shut, and a board on either side. */
  const spineWidth = () => engine.settings.paper.sheetGap * (engine.sheets.length - 1) + 2 * THICK;

  /** A board hinged at its spine edge (x = 0 of its own), reaching out along +x; `up` is which way its outside faces at rest (+1 the front, -1 the back). */
  const board = (outside: HTMLCanvasElement, inside: HTMLCanvasElement, up: 1 | -1) => {
    const geometry = new THREE.BoxGeometry(W, H, THICK).translate(W / 2, 0, (up * THICK) / 2);
    // Faces in BoxGeometry's order: +x, -x, +y, -y, +z, -z.
    const [plus, minus] = up > 0 ? [face(outside), face(inside, 0.85)] : [face(inside, 0.85), face(outside)];
    const mesh = new THREE.Mesh(geometry, [edge, edge, edge, edge, plus, minus]);
    mesh.castShadow = mesh.receiveShadow = true;
    const pivot = new THREE.Group();
    pivot.add(mesh);
    engine.group.add(pivot);
    return pivot;
  };
  const frontBoard = board(outsideFront, insideFront, 1);
  const backBoard = board(outsideBack, insideBack, -1);

  // The spine: leather with a thickness, the height of the boards, along a curve from one board's spine edge to the
  // other's. Each step across it has four corners: outside at the head and the foot, inside at the head and the foot.
  const spineGeometry = new THREE.BufferGeometry();
  const steps = SPINE_STEPS + 1;
  const positions = new Float32Array(steps * 4 * 3);
  const uvs = new Float32Array(steps * 4 * 2);
  const outsideFaces: number[] = [];
  const edgeFaces: number[] = [];
  const v = (i: number, k: number) => i * 4 + k; // k: 0 outside head, 1 outside foot, 2 inside head, 3 inside foot
  for (let i = 0; i < steps; i++) {
    // (Across the band from the front board to the back, and from the foot up: so the title reads right, the book lying on its back.)
    const u = 1 - i / SPINE_STEPS;
    uvs.set([u, 0, u, 1, u, 0, u, 1], i * 8);
    if (i === SPINE_STEPS) continue;
    const quad = (list: number[], a: number, b: number, c: number, d: number) => list.push(a, c, b, b, c, d);
    quad(outsideFaces, v(i, 0), v(i, 1), v(i + 1, 0), v(i + 1, 1));
    quad(edgeFaces, v(i, 3), v(i, 2), v(i + 1, 3), v(i + 1, 2));
    quad(edgeFaces, v(i, 2), v(i, 0), v(i + 1, 2), v(i + 1, 0));
    quad(edgeFaces, v(i, 1), v(i, 3), v(i + 1, 1), v(i + 1, 3));
  }
  spineGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  spineGeometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  spineGeometry.setIndex([...outsideFaces, ...edgeFaces]);
  spineGeometry.addGroup(0, outsideFaces.length, 0);
  spineGeometry.addGroup(outsideFaces.length, edgeFaces.length, 1);
  const spineMaterial = face(spine, 0.72);
  spineMaterial.side = THREE.DoubleSide;
  const spineEdge = edge.clone();
  spineEdge.side = THREE.DoubleSide;
  const spineMesh = new THREE.Mesh(spineGeometry, [spineMaterial, spineEdge]);
  spineMesh.castShadow = spineMesh.receiveShadow = true;
  spineMesh.frustumCulled = false;
  engine.group.add(spineMesh);

  // Their leaves are drawn by the boards now.
  front.mesh.visible = back.mesh.visible = false;

  const Y = new THREE.Vector3(0, 1, 0);
  const angleOf = (sheet: Sheet) => Math.atan2(sheet.uniforms.uFlipRotation.value.y, sheet.uniforms.uFlipRotation.value.x);
  const _a = new THREE.Vector3();
  const _b = new THREE.Vector3();
  const _c = new THREE.Vector3();
  const _n = new THREE.Vector3();
  const _p = new THREE.Vector3();
  const _t = new THREE.Vector3();
  const _side = new THREE.Vector3();
  /** A board's middle, a little in from its inside face: somewhere inside the book. */
  const inward = (pivot: THREE.Group, up: 1 | -1, out: THREE.Vector3) =>
    out.set(W / 2, 0, -up * 0.05).applyAxisAngle(Y, pivot.rotation.y).add(pivot.position);
  const update = () => {
    front.mesh.visible = back.mesh.visible = false;
    const [af, ab] = [angleOf(front), angleOf(back)];
    // How open the book is, 0 shut on either side .. 1 lying open: the boards' spine edges stand apart by the spine's
    // width as it opens, one on either side of the gutter, so the spine lies between them under the leaves.
    const open = THREE.MathUtils.clamp((Math.cos(ab) - Math.cos(af)) / 2, 0, 1);
    const half = (spineWidth() / 2) * open;
    frontBoard.rotation.set(0, -af, 0);
    frontBoard.position.set(-half, 0, front.uniforms.uStackGap.value);
    backBoard.rotation.set(0, -ab, 0);
    backBoard.position.set(half, 0, back.uniforms.uStackGap.value);
    // Each board's outside edge at the spine.
    _a.set(0, 0, -THICK).applyAxisAngle(Y, -ab).add(backBoard.position);
    _b.set(0, 0, THICK).applyAxisAngle(Y, -af).add(frontBoard.position);
    const width = Math.hypot(_b.x - _a.x, _b.z - _a.z);
    // Bowed out across the line from one edge to the other, away from the inside of the book.
    _n.set(-(_b.z - _a.z), 0, _b.x - _a.x).normalize();
    inward(frontBoard, 1, _c).add(inward(backBoard, -1, _t)).multiplyScalar(0.5);
    _t.lerpVectors(_a, _b, 0.5).sub(_c);
    if (_n.dot(_t) < 0) _n.negate();
    // No lower than the table: lying open, the spine is under the book.
    const lowest = Math.min(_a.z, _b.z);
    // Shut, the spine is rounded; lying open it is pulled nearly flat under the gutter, as a real one is.
    let bow = BOW * width * (1 - 0.7 * open);
    if (_n.z < -0.2) bow = Math.min(bow, Math.max(0, (lowest - FLOOR) / -_n.z));
    for (let i = 0; i <= SPINE_STEPS; i++) {
      const t = i / SPINE_STEPS;
      _p.lerpVectors(_a, _b, t).addScaledVector(_n, 4 * t * (1 - t) * bow);
      // Inside the leather, toward the book: along the curve's own inward side.
      const dt = 1 / SPINE_STEPS;
      const t2 = Math.min(1, t + dt);
      const t1 = Math.max(0, t - dt);
      _side.lerpVectors(_a, _b, t2).addScaledVector(_n, 4 * t2 * (1 - t2) * bow).sub(_t.lerpVectors(_a, _b, t1).addScaledVector(_n, 4 * t1 * (1 - t1) * bow));
      _side.set(_side.z, 0, -_side.x).normalize();
      if (_side.dot(_n) > 0) _side.negate();
      const [ix, iz] = [_p.x + _side.x * SPINE_LEATHER, _p.z + _side.z * SPINE_LEATHER];
      positions.set([_p.x, H / 2, _p.z, _p.x, -H / 2, _p.z, ix, H / 2, iz, ix, -H / 2, iz], i * 12);
    }
    spineGeometry.attributes.position.needsUpdate = true;
    spineGeometry.computeVertexNormals();
    spineMesh.visible = width > 0.002;
  };
  update();
  return { update };
}
