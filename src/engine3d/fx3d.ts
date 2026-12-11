import * as THREE from 'three';
import type { WeaponType } from '../engine/types';

interface RibbonSample {
  tip: THREE.Vector3;
  base: THREE.Vector3;
  age: number;
  alpha: number;
}

/**
 * Glowing 3D curved weapon slash smear ribbon (Hades / Dead Cells style).
 * Samples real world-space weapon tip & base positions into an additive vertex-colored strip.
 */
export class SlashRibbon3D {
  readonly mesh: THREE.Mesh;
  private readonly maxPoints = 28;
  private readonly samples: RibbonSample[] = [];
  private readonly geometry: THREE.BufferGeometry;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly material: THREE.MeshBasicMaterial;

  constructor() {
    this.positions = new Float32Array(this.maxPoints * 2 * 3);
    this.colors = new Float32Array(this.maxPoints * 2 * 3);

    const indices: number[] = [];
    for (let i = 0; i < this.maxPoints - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setIndex(indices);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
  }

  clear(): void {
    this.samples.length = 0;
    this.geometry.setDrawRange(0, 0);
  }

  pushSample(tip: THREE.Vector3, base: THREE.Vector3, alpha: number): void {
    this.samples.push({
      tip: tip.clone(),
      base: base.clone(),
      age: 0,
      alpha,
    });
    if (this.samples.length > this.maxPoints) {
      this.samples.shift();
    }
  }

  update(dt: number, weapon: WeaponType): void {
    const maxAge = 0.16;
    for (let i = this.samples.length - 1; i >= 0; i--) {
      this.samples[i].age += dt;
      if (this.samples[i].age >= maxAge) {
        this.samples.splice(i, 1);
      }
    }
    this.rebuildGeometry(weapon, maxAge);
  }

  setSamplesDirect(samples: Array<{ tip: THREE.Vector3; base: THREE.Vector3; alpha: number; age: number }>, weapon: WeaponType): void {
    this.samples.length = 0;
    for (const s of samples.slice(-this.maxPoints)) {
      this.samples.push({
        tip: s.tip.clone(),
        base: s.base.clone(),
        alpha: s.alpha,
        age: s.age,
      });
    }
    this.rebuildGeometry(weapon, 0.16);
  }

  private rebuildGeometry(weapon: WeaponType, maxAge: number): void {
    const n = this.samples.length;
    if (n < 2 || weapon === 'none') {
      this.geometry.setDrawRange(0, 0);
      return;
    }

    const tipColor = new THREE.Color(
      weapon === 'staff' ? 0x67ffea : weapon === 'dagger' ? 0x93c5fd : 0xffdf80
    );
    const baseColor = new THREE.Color(
      weapon === 'staff' ? 0x0ea5e9 : weapon === 'dagger' ? 0x2563eb : 0xea580c
    );

    for (let i = 0; i < n; i++) {
      const s = this.samples[i];
      const life = THREE.MathUtils.clamp(1 - s.age / maxAge, 0, 1);
      const frac = Math.pow(i / (n - 1), 0.75);
      const intensity = life * frac * s.alpha * 1.15;

      const idx0 = i * 2 * 3;
      this.positions[idx0] = s.base.x;
      this.positions[idx0 + 1] = s.base.y;
      this.positions[idx0 + 2] = s.base.z;

      this.positions[idx0 + 3] = s.tip.x;
      this.positions[idx0 + 4] = s.tip.y;
      this.positions[idx0 + 5] = s.tip.z;

      this.colors[idx0] = baseColor.r * intensity * 0.18;
      this.colors[idx0 + 1] = baseColor.g * intensity * 0.18;
      this.colors[idx0 + 2] = baseColor.b * intensity * 0.18;

      this.colors[idx0 + 3] = tipColor.r * intensity;
      this.colors[idx0 + 4] = tipColor.g * intensity;
      this.colors[idx0 + 5] = tipColor.b * intensity;
    }

    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    this.geometry.setDrawRange(0, (n - 1) * 6);
  }
}

interface ParticleItem {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
  kind: 'dust' | 'spark' | 'ring';
}

/**
 * Lightweight 3D stylized particle pool (dust puffs, metallic slash sparks, arcane bell rings).
 */
export class Particles3D {
  readonly group = new THREE.Group();
  private readonly items: ParticleItem[] = [];
  private readonly dustGeo = new THREE.DodecahedronGeometry(0.08, 0);
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.045, 0);
  private readonly ringGeo = new THREE.TorusGeometry(0.18, 0.018, 6, 20);

  spawnDust(x: number, y: number, z: number, count = 4, strength = 1): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd6c7ad,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.dustGeo, mat);
      m.position.set(
        x + (Math.random() - 0.5) * 0.22,
        y + 0.05 + Math.random() * 0.06,
        z + (Math.random() - 0.5) * 0.22
      );
      const sc = (0.65 + Math.random() * 0.7) * strength;
      m.scale.setScalar(sc);
      this.group.add(m);
      this.items.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 1.4 * strength,
        vy: (0.4 + Math.random() * 0.9) * strength,
        vz: (Math.random() - 0.5) * 1.4 * strength,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.2,
        baseScale: sc,
        kind: 'dust',
      });
    }
  }

  spawnSparks(pos: THREE.Vector3, count = 8, colorHex = 0xffe49e): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.sparkGeo, mat);
      m.position.copy(pos);
      const sc = 0.7 + Math.random() * 0.8;
      m.scale.setScalar(sc);
      this.group.add(m);
      this.items.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 4.2,
        vy: 0.8 + Math.random() * 2.8,
        vz: (Math.random() - 0.5) * 4.2,
        life: 0,
        maxLife: 0.25 + Math.random() * 0.16,
        baseScale: sc,
        kind: 'spark',
      });
    }
  }

  spawnShockRing(x: number, y: number, z: number, colorHex = 0x62e3c8): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const m = new THREE.Mesh(this.ringGeo, mat);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y + 0.06, z);
    this.group.add(m);
    this.items.push({
      mesh: m,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.36,
      baseScale: 1,
      kind: 'ring',
    });
  }

  update(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life += dt;
      if (it.life >= it.maxLife) {
        this.group.remove(it.mesh);
        (it.mesh.material as THREE.Material).dispose();
        this.items.splice(i, 1);
        continue;
      }

      const t = it.life / it.maxLife;
      const mat = it.mesh.material as THREE.MeshBasicMaterial;
      if (it.kind === 'ring') {
        it.mesh.scale.setScalar(0.6 + t * 4.2);
        mat.opacity = (1 - t) * 0.8;
      } else if (it.kind === 'spark') {
        it.mesh.position.x += it.vx * dt;
        it.mesh.position.y += it.vy * dt;
        it.mesh.position.z += it.vz * dt;
        it.vy -= 8.5 * dt;
        it.mesh.scale.setScalar(it.baseScale * (1 - t * 0.8));
        mat.opacity = 1 - t;
      } else {
        it.mesh.position.x += it.vx * dt;
        it.mesh.position.y += it.vy * dt;
        it.mesh.position.z += it.vz * dt;
        it.vx *= Math.exp(-4 * dt);
        it.vz *= Math.exp(-4 * dt);
        it.mesh.scale.setScalar(it.baseScale * (0.7 + t * 1.1));
        mat.opacity = (1 - t) * 0.45;
      }
    }
  }
}
