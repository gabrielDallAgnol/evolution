import * as THREE from 'three';
import { getHeroTextures } from './toonMaterial';

export interface DungeonStage3D {
  scene: THREE.Scene;
  floorTex: THREE.CanvasTexture;
  torchLight: THREE.PointLight;
  update: (dt: number, heroPos: THREE.Vector3, scrollSpeedX: number, scrollSpeedZ: number) => void;
}

/**
 * Create atmospheric Dead Cells / Hades dark-fantasy dungeon stage with
 * warm flickering torchlight, cool arcane cyan rim lighting, cast shadows, and drifting dust embers.
 */
export function createDungeonStage(): DungeonStage3D {
  const tex = getHeroTextures();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x11151d);
  scene.fog = new THREE.FogExp2(0x11151d, 0.068);

  // 1. Key directional moonlight / warm skylight with crisp shadow map
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.25);
  keyLight.position.set(3.8, 6.2, 4.4);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 20;
  keyLight.shadow.camera.left = -4.5;
  keyLight.shadow.camera.right = 4.5;
  keyLight.shadow.camera.top = 4.5;
  keyLight.shadow.camera.bottom = -4.5;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  // 2. Warm flickering dungeon torchlight (left-front)
  const torchLight = new THREE.PointLight(0xffa94d, 4.8, 12, 1.5);
  torchLight.position.set(-2.6, 2.3, 2.2);
  scene.add(torchLight);

  // 3. Cool cyan-teal arcane backlight (echoes the mossy stone rat-boss glow & Dead Cells contrast!)
  const rimLight = new THREE.DirectionalLight(0x5eead4, 1.45);
  rimLight.position.set(-3.2, 3.4, -4.5);
  scene.add(rimLight);

  // 4. Soft ambient dungeon fill (warm indigo shadow base — never pitch black)
  const hemi = new THREE.HemisphereLight(0x8899b8, 0x261d1c, 0.95);
  scene.add(hemi);

  // 5. Stone flagstone floor
  const floorGeo = new THREE.PlaneGeometry(28, 28);
  const floorMat = new THREE.MeshStandardMaterial({
    map: tex.dungeonFloor,
    roughness: 0.88,
    metalness: 0.08,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Subtle carved stone arena circle inlay around center
  const ringGeo = new THREE.RingGeometry(1.75, 1.84, 48);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xe0a458,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const arenaRing = new THREE.Mesh(ringGeo, ringMat);
  arenaRing.rotation.x = -Math.PI / 2;
  arenaRing.position.y = 0.005;
  scene.add(arenaRing);

  // 6. Floating atmospheric dungeon ember / dust motes
  const moteCount = 60;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = (Math.random() - 0.5) * 9;
    motePositions[i * 3 + 1] = 0.25 + Math.random() * 3.4;
    motePositions[i * 3 + 2] = (Math.random() - 0.5) * 9;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xfde68a,
    size: 0.045,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  let elapsed = 0;
  const update = (dt: number, heroPos: THREE.Vector3, scrollSpeedX: number, scrollSpeedZ: number) => {
    elapsed += dt;
    // Flickering warm dungeon torch
    torchLight.intensity = 4.6 + Math.sin(elapsed * 7.5) * 0.45 + Math.sin(elapsed * 19.3) * 0.22;
    // Keep shadow frustum centered cleanly on hero
    keyLight.position.set(heroPos.x + 3.8, 6.2, heroPos.z + 4.4);
    keyLight.target.position.copy(heroPos);
    keyLight.target.updateMatrixWorld();

    // Scroll floor texture in Studio Inspector showcase mode (proves zero foot sliding!)
    if (scrollSpeedX !== 0 || scrollSpeedZ !== 0) {
      tex.dungeonFloor.offset.x += scrollSpeedX * dt * 0.285;
      tex.dungeonFloor.offset.y -= scrollSpeedZ * dt * 0.285;
    }

    // Gently float ambient embers upward
    const attr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < moteCount; i++) {
      let y = attr.getY(i) + dt * (0.14 + (i % 5) * 0.03);
      const x = attr.getX(i) + Math.sin(elapsed + i) * dt * 0.08;
      if (y > 3.6) y = 0.15;
      attr.setXY(i, x, y);
    }
    attr.needsUpdate = true;
  };

  return {
    scene,
    floorTex: tex.dungeonFloor,
    torchLight,
    update,
  };
}
