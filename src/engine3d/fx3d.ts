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
  private readonly maxPoints = 96;
  /** Colours of the trail's outer and inner edge, when the game sets them; otherwise they come from the weapon. */
  tint: { tip: THREE.Color; base: THREE.Color } | null = null;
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
      // (One pass: drawn as two, back then front, three.js marks the material changed twice a frame and looks its
      // shader up again each time. Added light comes out the same in any order. docs/playing-on-a-phone.md)
      forceSinglePass: true,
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
    const maxAge = this.tint ? 0.13 : 0.16;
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

  /**
   * A smooth curve through where the blade was each frame. A fast swing turns a long way between
   * two frames; joined straight, the trail is all corners.
   */
  private smoothed(): RibbonSample[] {
    const raw = this.samples;
    if (!this.tint || raw.length < 3) return raw;
    const steps = Math.min(9, Math.floor((this.maxPoints - 1) / (raw.length - 1)));
    const at = (i: number) => raw[THREE.MathUtils.clamp(i, 0, raw.length - 1)];
    const through = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, t: number) => {
      const axis = (k: 'x' | 'y' | 'z') =>
        0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      return new THREE.Vector3(axis('x'), axis('y'), axis('z'));
    };
    const out: RibbonSample[] = [];
    for (let i = 0; i < raw.length - 1; i++) {
      const [p, q, r, s] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        const base = through(p.base, q.base, r.base, s.base, t);
        // The blade keeps its length on the way round.
        const tip = through(p.tip, q.tip, r.tip, s.tip, t).sub(base);
        tip.setLength(THREE.MathUtils.lerp(q.tip.distanceTo(q.base), r.tip.distanceTo(r.base), t)).add(base);
        out.push({ tip, base, age: THREE.MathUtils.lerp(q.age, r.age, t), alpha: THREE.MathUtils.lerp(q.alpha, r.alpha, t) });
      }
    }
    out.push(raw[raw.length - 1]);
    return out;
  }

  private rebuildGeometry(weapon: WeaponType, maxAge: number): void {
    const samples = this.smoothed();
    const n = samples.length;
    if (n < 2 || (weapon === 'none' && !this.tint)) {
      this.geometry.setDrawRange(0, 0);
      return;
    }

    const tipColor = this.tint?.tip ?? new THREE.Color(
      weapon === 'staff' ? 0x67ffea : weapon === 'dagger' ? 0x93c5fd : 0xffdf80
    );
    const baseColor = this.tint?.base ?? new THREE.Color(
      weapon === 'staff' ? 0x0ea5e9 : weapon === 'dagger' ? 0x2563eb : 0xea580c
    );

    for (let i = 0; i < n; i++) {
      const s = samples[i];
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
  mesh: THREE.Mesh | THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
  kind: 'dust' | 'spark' | 'ring' | 'bit';
  spin?: THREE.Vector3;
  /** For a bit: how fast it can fall. A leaf floats, a chip drops. */
  drift?: number;
}

let puff: THREE.CanvasTexture | null = null;
/** A small painted cloud: a few overlapping soft rounds, lit from above. */
function puffTexture(): THREE.CanvasTexture {
  if (puff) return puff;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  for (const [x, y, r, a] of [[32, 34, 22, 0.75], [22, 36, 14, 0.6], [43, 37, 14, 0.6], [30, 25, 14, 0.6], [39, 27, 11, 0.5]]) {
    const grad = g.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r);
    grad.addColorStop(0, `rgba(255,255,255,${a})`);
    grad.addColorStop(0.6, `rgba(240,240,240,${a * 0.6})`);
    grad.addColorStop(1, 'rgba(225,225,225,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  puff = new THREE.CanvasTexture(c);
  puff.colorSpace = THREE.SRGBColorSpace;
  return puff;
}

/**
 * Lightweight 3D stylized particle pool (dust puffs, metallic slash sparks, arcane bell rings).
 */
export class Particles3D {
  readonly group = new THREE.Group();
  private readonly items: ParticleItem[] = [];
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.045, 0);
  private readonly chipGeo = new THREE.BoxGeometry(0.07, 0.018, 0.035);
  private readonly leafGeo = new THREE.CircleGeometry(0.055, 5).scale(1, 0.6, 1);
  private readonly ringGeo = new THREE.TorusGeometry(0.18, 0.018, 6, 20);

  /** Soft puffs that roll out along the ground, grow and thin away. */
  spawnDust(x: number, y: number, z: number, count = 4, strength = 1, color = 0xb5a482): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({ map: puffTexture(), color, transparent: true, opacity: 0, depthWrite: false, rotation: Math.random() * 6.3 });
      const m = new THREE.Sprite(mat);
      m.position.set(x + (Math.random() - 0.5) * 0.2, y + 0.09 + Math.random() * 0.05, z + (Math.random() - 0.5) * 0.2);
      const sc = (0.16 + Math.random() * 0.14) * strength;
      m.scale.setScalar(sc);
      this.group.add(m);
      this.items.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 1.3 * strength,
        vy: (0.15 + Math.random() * 0.45) * strength,
        vz: (Math.random() - 0.5) * 1.3 * strength,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        baseScale: sc,
        kind: 'dust',
      });
    }
  }

  /**
   * One of each kind of particle, never drawn and never thrown away, for the game to make their shaders ahead and keep
   * them: each particle's material is thrown away when it fades, and with the last of a kind gone three.js deleted its
   * shader, to make it again at the next (src/game/warmup.ts).
   */
  keepers(): THREE.Object3D[] {
    const basic = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o });
    return [
      new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), transparent: true, opacity: 0, depthWrite: false })),
      new THREE.Mesh(this.sparkGeo, basic({ blending: THREE.AdditiveBlending })),
      new THREE.Mesh(this.dropGeo, basic({})),
      new THREE.Mesh(this.chipGeo, basic({ side: THREE.DoubleSide, forceSinglePass: true, depthWrite: true })),
      new THREE.Mesh(this.leafGeo, basic({ side: THREE.DoubleSide, forceSinglePass: true, depthWrite: true })),
      new THREE.Mesh(this.ringGeo, basic({ blending: THREE.AdditiveBlending })),
    ];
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

  private readonly dropGeo = new THREE.SphereGeometry(0.014, 5, 4);

  /** One drop that lets go and falls to the ground. */
  spawnDrip(x: number, y: number, z: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: 0xcfdde4, transparent: true, opacity: 0.75, depthWrite: false });
    const m = new THREE.Mesh(this.dropGeo, mat);
    m.position.set(x, y, z);
    m.renderOrder = 4;
    this.group.add(m);
    this.items.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: Math.sqrt((2 * Math.max(y, 0.05)) / 8.5), baseScale: 0.75, kind: 'spark' });
  }

  /** Drops of water thrown up and out, that fall back. */
  spawnSpray(x: number, y: number, z: number, count: number, strength = 1): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xdfeaee, transparent: true, opacity: 0.8, depthWrite: false });
      const m = new THREE.Mesh(this.dropGeo, mat);
      const a = Math.random() * Math.PI * 2;
      const out = 0.06 + Math.random() * 0.08;
      m.position.set(x + Math.cos(a) * out, y, z + Math.sin(a) * out);
      m.renderOrder = 4;
      const sc = 0.5 + Math.random() * 0.9;
      m.scale.setScalar(sc);
      this.group.add(m);
      const push = (0.3 + Math.random() * 0.7) * strength;
      const up = (0.8 + Math.random() * 1.3) * Math.sqrt(strength);
      this.items.push({ mesh: m, vx: Math.cos(a) * push, vy: up, vz: Math.sin(a) * push, life: 0, maxLife: (2 * up) / 8.5 + 0.02, baseScale: sc, kind: 'spark' });
    }
  }

  /** Solid bits that tumble to the ground and lie there a moment: wood chips, or leaves that float down. */
  spawnBits(pos: THREE.Vector3, count: number, colors: number[], kind: 'chip' | 'leaf', spread = 0.1): void {
    for (let i = 0; i < count; i++) {
      const leaf = kind === 'leaf';
      // (One pass: see the ribbon above. Drawn as two, every chip and leaf in the air had its shader looked up twice a frame.)
      const mat = new THREE.MeshBasicMaterial({ color: colors[Math.floor(Math.random() * colors.length)], side: THREE.DoubleSide, transparent: true, forceSinglePass: true });
      mat.color.multiplyScalar(0.75 + Math.random() * 0.35);
      const m = new THREE.Mesh(leaf ? this.leafGeo : this.chipGeo, mat);
      m.position.set(pos.x + (Math.random() - 0.5) * 2 * spread, Math.max(0.1, pos.y + (Math.random() - 0.5) * 1.4 * spread), pos.z + (Math.random() - 0.5) * 2 * spread);
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const sc = 0.7 + Math.random() * 0.8;
      m.scale.setScalar(sc);
      this.group.add(m);
      const push = leaf ? 1.6 : 3.2;
      this.items.push({
        mesh: m,
        vx: (Math.random() - 0.5) * push,
        vy: leaf ? Math.random() * 1.2 : 1 + Math.random() * 2.2,
        vz: (Math.random() - 0.5) * push,
        life: 0,
        maxLife: (leaf ? 2.2 : 0.9) + Math.random() * 0.8,
        baseScale: sc,
        kind: 'bit',
        spin: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12),
        drift: leaf ? 0.9 : 20,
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
      } else if (it.kind === 'bit') {
        const p = it.mesh.position;
        if (p.y > 0.02) {
          it.vy = Math.max(it.vy - 9.8 * dt, -it.drift!);
          p.x += it.vx * dt;
          p.y = Math.max(0.02, p.y + it.vy * dt);
          p.z += it.vz * dt;
          it.mesh.rotation.x += it.spin!.x * dt;
          it.mesh.rotation.y += it.spin!.y * dt;
          it.mesh.rotation.z += it.spin!.z * dt;
        } else {
          it.mesh.rotation.x = Math.PI / 2;
        }
        mat.opacity = Math.min(1, (1 - t) * 4);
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
        it.vy *= Math.exp(-2.5 * dt);
        it.mesh.scale.setScalar(it.baseScale * (0.8 + 1.9 * Math.sqrt(t)));
        mat.opacity = Math.min(1, t * 12) * (1 - t) * (1 - t) * 0.5;
      }
    }
  }
}
