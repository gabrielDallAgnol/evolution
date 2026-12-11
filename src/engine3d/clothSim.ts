import * as THREE from 'three';
import { createToonMaterial, getHeroTextures } from './toonMaterial';

interface ClothConstraint {
  a: number;
  b: number;
  rest: number;
}

/**
 * Real-time 3D Verlet cloth simulation for the hero's ragged cloak.
 * Pinned dynamically to the chest bone's world transform with capsule collision
 * so the cape billows, trails, and drapes organically with zero body clipping.
 */
export class VerletClothCape {
  readonly mesh: THREE.Mesh;
  private readonly cols = 7;
  private readonly rows = 8;
  private readonly widthTop = 0.44;
  private readonly widthBottom = 0.78;
  private readonly length = 0.88;

  private readonly pos: THREE.Vector3[] = [];
  private readonly prev: THREE.Vector3[] = [];
  private readonly pinLocal: THREE.Vector3[] = [];
  private readonly constraints: ClothConstraint[] = [];
  private readonly geometry: THREE.BufferGeometry;

  private readonly tmpV = new THREE.Vector3();
  private readonly tmpDiff = new THREE.Vector3();
  private readonly tmpCapsuleA = new THREE.Vector3();
  private readonly tmpCapsuleB = new THREE.Vector3();
  private readonly tmpProj = new THREE.Vector3();
  private initialized = false;
  private windTime = 0;

  constructor() {
    const tex = getHeroTextures();
    const count = this.cols * this.rows;
    const positions = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);

    for (let r = 0; r < this.rows; r++) {
      const v = r / (this.rows - 1);
      const w = THREE.MathUtils.lerp(this.widthTop, this.widthBottom, v);
      for (let c = 0; c < this.cols; c++) {
        const u = c / (this.cols - 1);
        const idx = r * this.cols + c;
        // Curved arch around shoulders at top row
        const x = (u - 0.5) * w;
        const archZ = -0.17 - Math.cos((u - 0.5) * Math.PI) * 0.06;
        const y = 0.14 - v * this.length;
        const z = archZ - v * 0.14;

        const p = new THREE.Vector3(x, y, z);
        this.pos.push(p.clone());
        this.prev.push(p.clone());
        if (r === 0) {
          this.pinLocal.push(new THREE.Vector3(x, 0.14, archZ));
        }

        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = z;
        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = 1 - v;
      }
    }

    // Build triangulated double-sided cloth mesh
    const indices: number[] = [];
    for (let r = 0; r < this.rows - 1; r++) {
      for (let c = 0; c < this.cols - 1; c++) {
        const a = r * this.cols + c;
        const b = a + 1;
        const d = (r + 1) * this.cols + c;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }

    // Structural + shear + skip-1 bend constraints
    const addLink = (i: number, j: number) => {
      this.constraints.push({
        a: i,
        b: j,
        rest: this.pos[i].distanceTo(this.pos[j]),
      });
    };
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        if (c + 1 < this.cols) addLink(i, i + 1);
        if (r + 1 < this.rows) addLink(i, i + this.cols);
        if (r + 1 < this.rows && c + 1 < this.cols) {
          addLink(i, i + this.cols + 1);
          addLink(i + 1, i + this.cols);
        }
        if (r + 2 < this.rows) addLink(i, i + this.cols * 2);
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);
    this.geometry.computeVertexNormals();

    const mat = createToonMaterial({
      map: tex.burlapCloak,
      alphaMap: tex.cloakAlpha,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      rimColor: 0xe0a458,
      rimStrength: 0.12,
    });

    this.mesh = new THREE.Mesh(this.geometry, mat);
    this.mesh.name = 'hero_cloak_cloth';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  reset(chestBone: THREE.Bone): void {
    chestBone.updateWorldMatrix(true, false);
    const matW = chestBone.matrixWorld;
    for (let r = 0; r < this.rows; r++) {
      const v = r / (this.rows - 1);
      const w = THREE.MathUtils.lerp(this.widthTop, this.widthBottom, v);
      for (let c = 0; c < this.cols; c++) {
        const u = c / (this.cols - 1);
        const idx = r * this.cols + c;
        const x = (u - 0.5) * w;
        const archZ = -0.19 - Math.cos((u - 0.5) * Math.PI) * 0.07;
        const local = new THREE.Vector3(x, 0.12 - v * this.length, archZ - v * 0.18);
        local.applyMatrix4(matW);
        this.pos[idx].copy(local);
        this.prev[idx].copy(local);
      }
    }
    this.initialized = true;
    this.syncGeometry();
  }

  update(
    dt: number,
    chestBone: THREE.Bone,
    pelvisBone: THREE.Bone,
    extraWindWorld: THREE.Vector3
  ): void {
    if (!this.mesh.visible) return;
    if (!this.initialized) {
      this.reset(chestBone);
      return;
    }

    const stepDt = Math.min(dt, 0.022);
    this.windTime += stepDt;

    chestBone.updateWorldMatrix(true, false);
    pelvisBone.updateWorldMatrix(true, false);
    const chestMat = chestBone.matrixWorld;

    // Project chest back vector strictly onto horizontal XZ plane so cape NEVER blows upward into the sky during Block/Crouch!
    const chestBack = new THREE.Vector3(0, 0, -1).transformDirection(chestMat);
    chestBack.y = 0;
    if (chestBack.lengthSq() < 0.001) chestBack.set(0, 0, -1);
    else chestBack.normalize();

    // Update pinned top row directly from chest world transform
    for (let c = 0; c < this.cols; c++) {
      this.tmpV.copy(this.pinLocal[c]).applyMatrix4(chestMat);
      if (this.tmpV.distanceToSquared(this.pos[c]) > 1.8) {
        this.reset(chestBone);
        return;
      }
      this.pos[c].copy(this.tmpV);
      this.prev[c].copy(this.tmpV);
    }

    // Verlet integration with strong gravity + horizontal breeze + velocity drag
    const damping = 0.91;
    const dtSq = stepDt * stepDt;
    for (let r = 1; r < this.rows; r++) {
      const rowWeight = r / (this.rows - 1);
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        const p = this.pos[idx];
        const pr = this.prev[idx];

        const vx = (p.x - pr.x) * damping;
        const vy = (p.y - pr.y) * damping;
        const vz = (p.z - pr.z) * damping;
        pr.copy(p);

        const flutter =
          Math.sin(this.windTime * 4.2 + c * 0.75 + r * 0.55) * 1.15 * rowWeight +
          Math.cos(this.windTime * 2.5 + c * 1.1) * 0.5 * rowWeight;

        const ax = extraWindWorld.x * (0.55 + rowWeight * 0.6) + chestBack.x * (3.2 + flutter);
        const ay = -15.5;
        const az = extraWindWorld.z * (0.55 + rowWeight * 0.6) + chestBack.z * (3.2 + flutter);

        p.x += vx + ax * dtSq;
        p.y += vy + ay * dtSq;
        p.z += vz + az * dtSq;
      }
    }

    // Multi-sphere body collision (chest + pelvis + lower hips) keeps cape cleanly behind torso during twists & combos!
    this.tmpCapsuleA.set(0, 0.08, 0.03).applyMatrix4(chestMat);
    this.tmpCapsuleB.set(0, -0.22, 0.03).applyMatrix4(pelvisBone.matrixWorld);
    const capsuleRadius = 0.30;

    // Constraint relaxation iterations
    for (let iter = 0; iter < 6; iter++) {
      for (const link of this.constraints) {
        const pa = this.pos[link.a];
        const pb = this.pos[link.b];
        this.tmpDiff.subVectors(pb, pa);
        const d = this.tmpDiff.length();
        if (d < 0.0001) continue;
        const diff = (d - link.rest) / d;
        const pinA = link.a < this.cols;
        const pinB = link.b < this.cols;
        if (!pinA && !pinB) {
          pa.addScaledVector(this.tmpDiff, diff * 0.5);
          pb.addScaledVector(this.tmpDiff, -diff * 0.5);
        } else if (pinA && !pinB) {
          pb.addScaledVector(this.tmpDiff, -diff);
        } else if (!pinA && pinB) {
          pa.addScaledVector(this.tmpDiff, diff);
        }
      }

      // Repel cloth cleanly outside torso/pelvis capsule + keep cape on back side + above floor
      for (let i = this.cols; i < this.pos.length; i++) {
        const p = this.pos[i];
        const ab = this.tmpDiff.subVectors(this.tmpCapsuleB, this.tmpCapsuleA);
        const abLenSq = Math.max(0.0001, ab.lengthSq());
        const t = THREE.MathUtils.clamp(
          this.tmpV.subVectors(p, this.tmpCapsuleA).dot(ab) / abLenSq,
          0,
          1
        );
        this.tmpProj.copy(this.tmpCapsuleA).addScaledVector(ab, t);
        const toP = this.tmpV.subVectors(p, this.tmpProj);
        const dist = toP.length();
        if (dist < capsuleRadius && dist > 0.0001) {
          p.addScaledVector(toP, (capsuleRadius - dist) / dist);
        }
        // Prevent cape from ever wrapping past the front plane of the chest during fast spins!
        const forwardDot =
          (p.x - this.tmpProj.x) * (-chestBack.x) + (p.z - this.tmpProj.z) * (-chestBack.z);
        if (forwardDot > -0.06) {
          const push = forwardDot + 0.06;
          p.x += chestBack.x * push;
          p.z += chestBack.z * push;
        }
        if (p.y < 0.08) p.y = 0.08;
      }
    }

    this.syncGeometry();
  }

  private syncGeometry(): void {
    const attr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.pos.length; i++) {
      const p = this.pos[i];
      attr.setXYZ(i, p.x, p.y, p.z);
    }
    attr.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}
