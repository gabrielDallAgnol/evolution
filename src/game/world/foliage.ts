import * as THREE from 'three';

/** Collects triangles with a colour per corner. Leaves are drawn from both sides and lit from above. */
export class Foliage {
  private pos: number[] = [];
  private col: number[] = [];

  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: THREE.Color, cb = ca, cc = ca): void {
    for (const [v, k] of [[a, ca], [b, cb], [c, cc], [a, ca], [c, cc], [b, cb]] as Array<[THREE.Vector3, THREE.Color]>) {
      this.pos.push(v.x, v.y, v.z);
      this.col.push(k.r, k.g, k.b);
    }
  }

  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const up = new Float32Array(this.pos.length);
    for (let i = 1; i < up.length; i += 3) up[i] = 1;
    geo.setAttribute('normal', new THREE.BufferAttribute(up, 3));
    return geo;
  }
}

export const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
