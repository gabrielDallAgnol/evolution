import * as THREE from 'three';

/**
 * The soft light round a thing he carries folded up at his shoulder (the house, a room), so that a toy of a hand's
 * breadth or two reads at the game's own camera distance (docs/size-gift.md, "Toys that can be seen"). A ring of
 * light with a clear middle: the toy itself is not washed out, and it has an edge against dark woods and against
 * the sky alike. One sprite, one draw, and not drawn at all while nothing is carried.
 */
let shared: THREE.Texture | null = null;
function halo(): THREE.Texture {
  if (shared) return shared;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.16)');
  g.addColorStop(0.46, 'rgba(255,255,255,0.3)');
  g.addColorStop(0.66, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.8, 'rgba(255,255,255,0.32)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  shared = new THREE.CanvasTexture(c);
  shared.colorSpace = THREE.SRGBColorSpace;
  return shared;
}

export interface PocketGlow {
  sprite: THREE.Sprite;
  /** Each frame: round this place, this wide across, and how much of it shows (0 none: not drawn). `time` makes it breathe. */
  set(at: THREE.Vector3, across: number, shown: number, time: number): void;
}

export function pocketGlow(scene: THREE.Object3D, name: string, colour = 0xfff0c0): PocketGlow {
  const material = new THREE.SpriteMaterial({ map: halo(), color: colour, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
  const sprite = new THREE.Sprite(material);
  sprite.name = name;
  sprite.visible = false;
  sprite.renderOrder = 3;
  scene.add(sprite);
  return {
    sprite,
    set(at, across, shown, time) {
      sprite.visible = shown > 0.01;
      if (!sprite.visible) return;
      sprite.position.copy(at);
      const wide = across * (1 + 0.05 * Math.sin(time * 2.6));
      sprite.scale.set(wide, wide, 1);
      material.opacity = 0.78 * shown;
    },
  };
}
