import * as THREE from 'three';
import { depthAt } from './land';
import type { RainMap } from './rainMap';

/**
 * How wet each thing that moves about is. It soaks in the rain it stands in, from the top down; it is wet up to where it has
 * waded; and it dries under cover, faster by a fire. What it is made of decides the rest. What stands still
 * has no number: it reads the rain map where it stands (see waterLight.ts).
 */

export interface Stuff {
  /** Seconds in heavy rain until it is soaked, and under cover until it is dry. */
  soaks: number;
  dries: number;
  /** How much darker it is when soaked, and how much of a shine it has, 0..1. */
  darker: number;
  shine: number;
  /** Water runs off it for a while once it is out of the rain. */
  drips: boolean;
}

/** What things are made of. Something new is one line here, or one of these. */
export const STUFF = {
  cloth: { soaks: 28, dries: 130, darker: 0.5, shine: 0.16, drips: true },
  fur: { soaks: 40, dries: 90, darker: 0.34, shine: 0.22, drips: true },
  /** Rain runs off a bird, and it shakes off the rest. */
  feather: { soaks: 90, dries: 45, darker: 0.2, shine: 0.16, drips: false },
  /** Always wet. */
  scales: { soaks: 1, dries: 600, darker: 0, shine: 0.3, drips: false },
  /** A slime is water already: it only shines. */
  jelly: { soaks: 4, dries: 20, darker: 0, shine: 0.3, drips: false },
} satisfies Record<string, Stuff>;

interface Wet {
  /** By rain, and by wading: how much, and up to what height. */
  rain: number;
  dip: number;
  line: number;
  open: number;
  look: number;
  drop: number;
}

export class Wetness {
  private readonly all = new Map<THREE.Object3D, Wet>();

  /** `drip`: a drop lets go of something at this place. */
  constructor(private readonly map: RainMap, private readonly drip: (x: number, y: number, z: number) => void) {}

  /** Everything looked after, which is what the rain map leaves out. */
  get things(): Iterable<THREE.Object3D> {
    return this.all.keys();
  }

  of(thing: THREE.Object3D): Readonly<Wet> | undefined {
    return this.all.get(thing);
  }

  /** True while anything is still wet, so that it goes on drying after the rain. */
  get any(): boolean {
    for (const w of this.all.values()) if (w.rain > 0 || w.dip > 0) return true;
    return false;
  }

  /** Every frame, for everything that can get wet. `warmth` (0..1) is how near a fire it is. */
  tend(thing: THREE.Object3D, body: { x: number; y: number; z: number; height: number }, stuff: Stuff, dt: number, rain: number, warmth = 0): void {
    let w = this.all.get(thing);
    if (!w) this.all.set(thing, (w = { rain: 0, dip: 0, line: 0, open: 1, look: 0, drop: 0 }));
    const deep = depthAt(body.x, body.z);
    w.open = rain > 0 ? this.map.openAt(body.x, body.y + body.height * 0.95, body.z) : 1;
    const falling = rain * w.open;
    const drying = dt * (1 + 7 * warmth) / stuff.dries;
    w.rain = falling > 0.05 ? Math.min(1, w.rain + (falling * dt) / stuff.soaks) : Math.max(0, w.rain - drying);
    if (deep > 0.05 && body.y < 0.05) {
      w.dip = Math.min(1, w.dip + dt / 0.6);
      // Cloth draws the water up a little above the waterline.
      w.line = Math.max(w.line, deep + 0.05);
    } else {
      w.dip = Math.max(0, w.dip - drying);
      if (w.dip === 0) w.line = 0;
    }

    const wettest = Math.max(w.rain, w.dip);
    if (stuff.drips && wettest > 0.3 && deep < 0.05) {
      w.drop -= dt * (wettest - 0.25) * 9;
      if (w.drop < 0) {
        w.drop = 0.4 + Math.random() * 1.2;
        const top = w.rain >= w.dip ? body.height * 0.75 : w.line;
        this.drip(body.x + (Math.random() - 0.5) * 0.32, body.y + top * (0.35 + Math.random() * 0.65), body.z + (Math.random() - 0.5) * 0.32);
      }
    }

    w.look -= dt;
    if (w.look > 0) return;
    w.look = 0.15;
    const { rain: soaked, dip, line } = w;
    thing.traverse((o) => {
      const u = ((o as THREE.Mesh).material as THREE.Material | undefined)?.userData?.rimUniforms as { uSoak?: { value: THREE.Vector4 }; uDip?: { value: THREE.Vector2 }; uStuff?: { value: THREE.Vector2 } } | undefined;
      if (!u?.uSoak || !u.uDip || !u.uStuff) return;
      u.uSoak.value.set(soaked, body.y, body.height, 1);
      u.uDip.value.set(dip, line);
      u.uStuff.value.set(stuff.darker, stuff.shine);
    });
  }
}

/**
 * Mark the bare skin of a skinned body, by the bones that pull it, so that cloth darkens in the rain and a face does not.
 * `bare` is tested against the bones' names.
 */
export function markSkin(root: THREE.Object3D, bare: RegExp): void {
  root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || mesh.geometry.hasAttribute('bare')) return;
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    const skin = mesh.skeleton.bones.map((b) => bare.test(b.name));
    const out = new Float32Array(skinIndex.count);
    for (let i = 0; i < out.length; i++) for (let k = 0; k < 4; k++) if (skin[skinIndex.getComponent(i, k)]) out[i] += skinWeight.getComponent(i, k);
    mesh.geometry.setAttribute('bare', new THREE.BufferAttribute(out, 1));
  });
}
