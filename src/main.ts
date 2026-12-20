import './styles.css';
import * as THREE from 'three';
import { clamp } from './engine/math';
import type { AnimState, WeaponType } from './engine/types';
import { ANIM_CLIPS_3D, HeroController3D } from './engine3d/animator3d';
import { Particles3D, SlashRibbon3D } from './engine3d/fx3d';
import { GearMount } from './engine3d/gearMount';
import { loadAndToonifyGlb, type ImportedGlbCharacter } from './engine3d/glbLoader';
import { buildHeroRig3D } from './engine3d/heroBuilder';
import { createDungeonStage } from './engine3d/stage3d';
import { savedLook } from './game/hero/heroLook';

// When this build was made, for whoever asks which one a phone is running (docs/playing-on-a-phone.md).
document.documentElement.dataset.build = __BUILD__;

type WorkspaceMode = 'arena' | 'studio';
type RenderStyle = 'hades' | 'deadcells';

function bootstrap3D() {
  const stageWrap = document.getElementById('stage-wrap')!;
  const canvas = document.getElementById('stage') as HTMLCanvasElement;
  const fpsBadge = document.getElementById('fps-badge')!;
  const timelineBar = document.getElementById('timeline-bar')!;
  const arenaHud = document.getElementById('arena-hud')!;
  const comboBadge = document.getElementById('combo-badge')!;
  const dropOverlay = document.getElementById('drop-overlay')!;
  const timelineSlider = document.getElementById('timeline-slider') as HTMLInputElement;
  const timelineReadout = document.getElementById('timeline-readout')!;
  const btnPlay = document.getElementById('btn-play')!;
  const activeStateLabel = document.getElementById('active-state-label')!;
  const styleLabel = document.getElementById('style-label')!;
  const zoomSlider = document.getElementById('zoom-slider') as HTMLInputElement;
  const zoomVal = document.getElementById('zoom-val')!;
  const toastEl = document.getElementById('toast')!;
  const glbInput = document.getElementById('glb-file-input') as HTMLInputElement;
  const btnResetHero = document.getElementById('btn-reset-hero')!;
  const glbClipsWrap = document.getElementById('glb-clips-wrap')!;
  const glbClipsGrid = document.getElementById('glb-clips-grid')!;
  const dbgStepped = document.getElementById('dbg-stepped') as HTMLInputElement;
  const optTurntable = document.getElementById('opt-turntable') as HTMLInputElement;

  const showToast = (msg: string) => {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    window.setTimeout(() => toastEl.classList.add('hidden'), 2600);
  };

  // ===== THREE.JS WEBGL2 RENDERER & DUNGEON STAGE =====
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const stage = createDungeonStage();
  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 60);

  // Build Continuous Skinned 3D Hero + Cloth Cape + FX
  const hero = buildHeroRig3D();
  const slashRibbon = new SlashRibbon3D();
  const particles = new Particles3D();
  const controller = new HeroController3D(hero, slashRibbon, particles);
  controller.setState('idle', true, 0.01);

  stage.scene.add(hero.group);
  stage.scene.add(hero.clothCape.mesh);
  stage.scene.add(hero.skeletonHelper);
  stage.scene.add(slashRibbon.mesh);
  stage.scene.add(particles.group);

  // Optional imported external .GLB / Mixamo character
  let importedGlb: ImportedGlbCharacter | null = null;
  // Weapons and shield follow whichever hero is active (built-in rig or the GLB's sockets).
  const gear = new GearMount(hero);
  const removeImportedGlb = () => {
    if (!importedGlb) return;
    gear.unmount(); // before dispose(): the GLB disposes every mesh it contains
    stage.scene.remove(importedGlb.root);
    importedGlb.dispose();
    importedGlb = null;
  };

  let mode: WorkspaceMode = 'arena';
  let renderStyle: RenderStyle = 'hades';
  let zoom = 1.05;
  let orbitAzimuth = 0; // camera orbit offset in radians
  let orbitPitch = 0.36; // classic Hades / isometric elevation angle!
  let turntable = false;

  // Playable arena inputs
  const keys = new Set<string>();
  let mouseBlock = false;
  let isDraggingOrbit = false;
  let lastDragX = 0;
  let lastDragY = 0;
  let comboFlashTimer = 0;

  // ===== HIGH-DPI & DEAD CELLS PIXEL-CRISP RESIZE =====
  const applyRendererResolution = () => {
    const rect = stageWrap.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(320, Math.floor(rect.height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    if (renderStyle === 'deadcells') {
      // Dead Cells crisp low-res render target scaled cleanly with nearest-neighbor pixel look!
      const pixelScale = 0.44;
      renderer.setPixelRatio(1);
      renderer.setSize(Math.floor(w * pixelScale), Math.floor(h * pixelScale), false);
      canvas.classList.add('pixel-crisp');
    } else {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      canvas.classList.remove('pixel-crisp');
    }
  };
  applyRendererResolution();
  window.addEventListener('resize', applyRendererResolution);

  // ===== UI SYNCHRONIZATION =====
  const syncUI = () => {
    document.querySelectorAll<HTMLButtonElement>('#anim-grid .chip').forEach((b) => {
      b.classList.toggle('active', b.dataset.anim === controller.state);
    });
    activeStateLabel.textContent =
      controller.state === 'attack'
        ? `Combo ${controller.comboStep + 1}/3`
        : ANIM_CLIPS_3D[controller.state].label;

    document.querySelectorAll<HTMLButtonElement>('#weapon-grid .chip').forEach((b) => {
      b.classList.toggle('active', b.dataset.weapon === controller.equipment.weapon);
    });

    (document.getElementById('gear-shield') as HTMLInputElement).checked =
      controller.equipment.shield;
    (document.getElementById('gear-vest') as HTMLInputElement).checked =
      controller.equipment.vest;
    (document.getElementById('gear-cloak') as HTMLInputElement).checked =
      controller.equipment.cloak;
    (document.getElementById('gear-hood') as HTMLInputElement).checked =
      controller.equipment.hood;

    btnPlay.textContent = controller.playing ? '❚❚' : '▶';
    dbgStepped.checked = controller.steppedFps > 0;
  };

  // Mode switcher (Playable Arena vs Studio Inspector)
  const setMode = (next: WorkspaceMode) => {
    mode = next;
    document.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach((b) =>
      b.classList.toggle('active', b.dataset.mode === next)
    );
    timelineBar.classList.toggle('hidden', mode === 'arena');
    arenaHud.classList.toggle('hidden', mode !== 'arena');
    if (mode === 'arena') {
      controller.playing = true;
      turntable = false;
      optTurntable.checked = false;
      orbitAzimuth = 0;
      controller.setState('idle', false, 0.12);
    } else {
      controller.pos.set(0, 0, 0);
      controller.vel.set(0, 0, 0);
      controller.hero.clothCape.reset(controller.hero.bones.chest);
    }
    syncUI();
  };

  document.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode as WorkspaceMode));
  });

  // Render Style Switcher (Hades Smooth 60 FPS vs Dead Cells Crisp Stepped 14 FPS)
  const setRenderStyle = (style: RenderStyle) => {
    renderStyle = style;
    document.querySelectorAll<HTMLButtonElement>('#style-grid .chip').forEach((b) =>
      b.classList.toggle('active', b.dataset.style === style)
    );
    styleLabel.textContent = style === 'deadcells' ? 'Dead Cells · 14 FPS' : 'Hades · 60 FPS';
    controller.steppedFps = style === 'deadcells' ? 14 : 0;
    applyRendererResolution();
    syncUI();
  };
  document.querySelectorAll<HTMLButtonElement>('#style-grid .chip').forEach((btn) => {
    btn.addEventListener('click', () => setRenderStyle(btn.dataset.style as RenderStyle));
  });

  // Animation state chips
  document.querySelectorAll<HTMLButtonElement>('#anim-grid .chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.anim as AnimState;
      controller.setState(next, true, 0.1);
      syncUI();
    });
  });

  // Quick 3/4 Angle chips
  document.querySelectorAll<HTMLButtonElement>('#angle-grid .chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      controller.targetYaw = Number(btn.dataset.yaw);
      orbitAzimuth = 0;
      document.querySelectorAll('#angle-grid .chip').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  optTurntable.addEventListener('change', () => {
    turntable = optTurntable.checked;
  });

  const applyActiveEquipment = () => {
    hero.applyEquipment(controller.equipment);
    // The built-in Verlet cape belongs to the procedural rig; keep it hidden while an imported GLB hero is active.
    if (importedGlb) hero.clothCape.mesh.visible = false;
  };

  // Weapon selector
  document.querySelectorAll<HTMLButtonElement>('#weapon-grid .chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      controller.equipment.weapon = btn.dataset.weapon as WeaponType;
      applyActiveEquipment();
      syncUI();
    });
  });

  // Gear checkboxes
  const bindGear = (id: string, key: 'shield' | 'vest' | 'cloak' | 'hood') => {
    const el = document.getElementById(id) as HTMLInputElement;
    el.addEventListener('change', () => {
      controller.equipment[key] = el.checked;
      applyActiveEquipment();
    });
  };
  bindGear('gear-shield', 'shield');
  bindGear('gear-vest', 'vest');
  bindGear('gear-cloak', 'cloak');
  bindGear('gear-hood', 'hood');

  // Equipment presets
  const presets: Record<string, typeof controller.equipment> = {
    drifter: { weapon: 'none', shield: false, vest: false, cloak: false, hood: false },
    scout: { weapon: 'sword', shield: true, vest: true, cloak: false, hood: false },
    mystic: { weapon: 'staff', shield: false, vest: false, cloak: true, hood: true },
    full: { weapon: 'sword', shield: true, vest: true, cloak: true, hood: true },
  };
  document.querySelectorAll<HTMLButtonElement>('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = presets[btn.dataset.preset!];
      if (p) {
        controller.equipment = { ...p };
        applyActiveEquipment();
        syncUI();
      }
    });
  });

  // Debug toggles
  (document.getElementById('dbg-bones') as HTMLInputElement).addEventListener('change', (e) => {
    hero.skeletonHelper.visible = (e.target as HTMLInputElement).checked;
  });
  dbgStepped.addEventListener('change', () => {
    controller.steppedFps = dbgStepped.checked ? 14 : 0;
  });

  // Timeline controls
  btnPlay.addEventListener('click', () => {
    controller.playing = !controller.playing;
    syncUI();
  });
  document.getElementById('btn-step-back')!.addEventListener('click', () => {
    controller.playing = false;
    controller.setNormalizedTime((controller.time - 0.05 + 1) % 1);
    syncUI();
  });
  document.getElementById('btn-step-fwd')!.addEventListener('click', () => {
    controller.playing = false;
    controller.setNormalizedTime((controller.time + 0.05) % 1);
    syncUI();
  });
  timelineSlider.addEventListener('input', () => {
    controller.playing = false;
    controller.setNormalizedTime(Number(timelineSlider.value) / 1000);
    syncUI();
  });
  document.querySelectorAll<HTMLButtonElement>('.speed-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      controller.speed = Number(btn.dataset.speed);
      document.querySelectorAll('.speed-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });
  zoomSlider.addEventListener('input', () => {
    zoom = Number(zoomSlider.value) / 100;
    zoomVal.textContent = `${zoom.toFixed(2)}×`;
  });

  // ===== DRAG & DROP .GLB / MIXAMO AUTO-TOON PIPELINE =====
  const handleGlbFile = async (file: File) => {
    try {
      showToast(`Loading & toon-shading ${file.name}…`);
      removeImportedGlb();
      importedGlb = await loadAndToonifyGlb(file);
      stage.scene.add(importedGlb.root);
      gear.mount(importedGlb);
      hero.group.visible = false;
      hero.clothCape.mesh.visible = false;
      btnResetHero.classList.remove('hidden');

      glbClipsGrid.innerHTML = '';
      if (importedGlb.clips.length > 0) {
        glbClipsWrap.classList.remove('hidden');
        importedGlb.clips.forEach((clip, idx) => {
          const b = document.createElement('button');
          b.className = `chip${idx === 0 ? ' active' : ''}`;
          b.textContent = clip.name || `Clip ${idx + 1}`;
          b.addEventListener('click', () => {
            importedGlb?.playClip(idx);
            glbClipsGrid.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === b));
          });
          glbClipsGrid.appendChild(b);
        });
      } else {
        glbClipsWrap.classList.add('hidden');
      }
      showToast(`Imported ${file.name} with Cel-Shader & Ink Outlines!`);
    } catch (err) {
      console.error(err);
      showToast(`Failed to load GLB: ${String(err)}`);
    }
  };

  glbInput.addEventListener('change', () => {
    const file = glbInput.files?.[0];
    if (file) void handleGlbFile(file);
  });

  btnResetHero.addEventListener('click', () => {
    removeImportedGlb();
    hero.group.visible = true;
    hero.applyEquipment(controller.equipment);
    btnResetHero.classList.add('hidden');
    glbClipsWrap.classList.add('hidden');
    showToast('Switched back to Built-in Skinned 3D Hero');
  });

  stageWrap.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropOverlay.classList.remove('hidden');
  });
  stageWrap.addEventListener('dragleave', () => dropOverlay.classList.add('hidden'));
  stageWrap.addEventListener('drop', (e) => {
    e.preventDefault();
    dropOverlay.classList.add('hidden');
    const file = e.dataTransfer?.files?.[0];
    if (file && /\.(glb|gltf)$/i.test(file.name)) {
      void handleGlbFile(file);
    } else {
      showToast('Please drop a .glb or .gltf 3D model file');
    }
  });

  // ===== KEYBOARD & MOUSE CONTROLS (PLAYABLE ARENA + 360° ORBIT) =====
  const triggerComboAttack = () => {
    controller.setState('attack', true, 0.06);
    comboBadge.textContent =
      controller.comboStep === 2 ? 'FINISHER SLAM!' : `COMBO HIT ${controller.comboStep + 1}`;
    comboBadge.classList.remove('hidden');
    comboFlashTimer = 0.65;
    syncUI();
  };

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (mode === 'studio') {
      if (e.code === 'Space') {
        e.preventDefault();
        controller.playing = !controller.playing;
        syncUI();
      }
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      controller.setState('jump', false, 0.07);
      syncUI();
    } else if (e.code === 'KeyJ') {
      triggerComboAttack();
    } else if (e.code === 'KeyE' || e.code === 'KeyC') {
      controller.setState('dodge', true, 0.05);
      syncUI();
    } else if (e.code === 'KeyH') {
      controller.setState('hit', true, 0.05);
      syncUI();
    }
  });

  window.addEventListener('keyup', (e) => keys.delete(e.code));

  canvas.addEventListener('mousedown', (e) => {
    if (mode === 'studio') {
      isDraggingOrbit = true;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      return;
    }
    if (e.button === 0) {
      triggerComboAttack();
    } else if (e.button === 2) {
      mouseBlock = true;
    }
  });

  window.addEventListener('mousemove', (e) => {
    if (!isDraggingOrbit) return;
    const dx = e.clientX - lastDragX;
    const dy = e.clientY - lastDragY;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
    orbitAzimuth -= dx * 0.0085;
    orbitPitch = clamp(orbitPitch + dy * 0.005, 0.08, 0.92);
  });

  window.addEventListener('mouseup', (e) => {
    isDraggingOrbit = false;
    if (e.button === 2) mouseBlock = false;
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoom = clamp(zoom - e.deltaY * 0.0008, 0.65, 1.65);
    zoomSlider.value = String(Math.round(zoom * 100));
    zoomVal.textContent = `${zoom.toFixed(2)}×`;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Expose debug handle for automated browser QA
  (window as unknown as Record<string, unknown>).__ENGINE3D__ = {
    controller,
    setMode,
    setRenderStyle,
    setOrbit: (az: number, pitch = 0.36) => {
      orbitAzimuth = az;
      orbitPitch = pitch;
    },
    setZoom: (z: number) => {
      zoom = z;
      zoomSlider.value = String(Math.round(z * 100));
      zoomVal.textContent = `${zoom.toFixed(2)}×`;
    },
    syncUI,
  };

  // ===== MAIN LOOP =====
  let lastTs = performance.now();
  let fpsAccum = 0;
  let fpsFrames = 0;

  const tick = (now: number) => {
    const dt = Math.min((now - lastTs) / 1000, 0.05);
    lastTs = now;

    fpsAccum += dt;
    fpsFrames++;
    if (fpsAccum >= 0.4) {
      fpsBadge.textContent = `${Math.round(fpsFrames / fpsAccum)} FPS`;
      fpsAccum = 0;
      fpsFrames = 0;
    }

    if (comboFlashTimer > 0) {
      comboFlashTimer -= dt;
      if (comboFlashTimer <= 0) comboBadge.classList.add('hidden');
    }

    let floorScrollX = 0;
    let floorScrollZ = 0;

    if (mode === 'arena') {
      const lockedAction =
        controller.state === 'attack' ||
        controller.state === 'jump' ||
        controller.state === 'dodge' ||
        controller.state === 'hit';

      let ix = 0;
      let iz = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) iz -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) iz += 1;

      const moving = ix !== 0 || iz !== 0;
      const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const blocking = mouseBlock || keys.has('KeyK');

      if (!lockedAction) {
        if (blocking) {
          controller.setState('block', false, 0.1);
        } else if (moving) {
          controller.setState(sprinting ? 'run' : 'walk', false, 0.11);
        } else {
          controller.setState('idle', false, 0.14);
        }
        syncUI();
      }

      const len = Math.hypot(ix, iz) || 1;
      if (moving && controller.state !== 'hit') {
        controller.targetYaw = Math.atan2(ix, iz);
      }

      if (controller.state === 'dodge') {
        const dashSpd = 5.2;
        controller.vel.set(Math.sin(controller.yaw) * dashSpd, 0, Math.cos(controller.yaw) * dashSpd);
      } else if (controller.state === 'attack' && controller.time > 0.24 && controller.time < 0.52) {
        const lungeSpd = controller.comboStep === 2 ? 2.6 : 1.8;
        controller.vel.set(Math.sin(controller.yaw) * lungeSpd, 0, Math.cos(controller.yaw) * lungeSpd);
      } else if (!blocking && moving && controller.state !== 'hit') {
        const moveSpd = sprinting ? 4.35 : 2.25;
        controller.vel.set((ix / len) * moveSpd, 0, (iz / len) * moveSpd);
      } else {
        controller.vel.multiplyScalar(Math.exp(-14 * dt));
      }

      controller.pos.addScaledVector(controller.vel, dt);
      controller.pos.x = clamp(controller.pos.x, -4.5, 4.5);
      controller.pos.z = clamp(controller.pos.z, -4.5, 4.5);

      controller.update(dt, true);
    } else {
      if (turntable) {
        orbitAzimuth += dt * 0.85;
      }
      if (controller.playing) {
        const spd =
          controller.state === 'run' ? 4.2 : controller.state === 'walk' ? 2.2 : controller.state === 'dodge' ? 4.8 : 0;
        if (spd > 0) {
          floorScrollX = Math.sin(controller.yaw) * spd * controller.speed;
          floorScrollZ = Math.cos(controller.yaw) * spd * controller.speed;
        }
      }
      controller.update(dt, false);
      timelineSlider.value = String(Math.round(controller.time * 1000));
      timelineReadout.textContent = `${Math.round(controller.time * 100)}%`;
    }

    // Update optional imported .GLB character transform & animation mixer
    if (importedGlb) {
      importedGlb.root.position.copy(controller.pos);
      importedGlb.root.rotation.y = controller.yaw;
      if (importedGlb.hasPipelineClips) {
        // Pipeline GLB (Mixamo or cut-out route): clips follow WASD / combo / roll / block / jump.
        importedGlb.syncToController(controller.state, controller.comboStep, controller.time, dt * controller.speed);
      } else if (controller.playing) {
        importedGlb.mixer.update(dt * controller.speed);
      }
    }

    // Smooth Hades / Dead Cells isometric camera tracking + combat impact micro-shake!
    const camDist = 4.65 / zoom;
    const shakeX = controller.cameraShake > 0 ? (Math.random() - 0.5) * controller.cameraShake * 0.22 : 0;
    const shakeY = controller.cameraShake > 0 ? (Math.random() - 0.5) * controller.cameraShake * 0.22 : 0;
    const targetX = controller.pos.x;
    const targetY = 0.88;
    const targetZ = controller.pos.z;

    const desiredCamX = targetX + Math.sin(orbitAzimuth) * Math.cos(orbitPitch) * camDist + shakeX;
    const desiredCamY = targetY + Math.sin(orbitPitch) * camDist + shakeY;
    const desiredCamZ = targetZ + Math.cos(orbitAzimuth) * Math.cos(orbitPitch) * camDist;

    camera.position.lerp(new THREE.Vector3(desiredCamX, desiredCamY, desiredCamZ), 1 - Math.exp(-12 * dt));
    camera.lookAt(targetX + shakeX * 0.5, targetY + shakeY * 0.5, targetZ);

    stage.update(dt, controller.pos, floorScrollX, floorScrollZ);
    renderer.render(stage.scene, camera);
    requestAnimationFrame(tick);
  };

  syncUI();
  requestAnimationFrame(tick);

  // Start with the pipeline hero (tools/blender -> public/assets/hero/hero_master.glb);
  // the built-in procedural hero stays one click away ("Built-in Hero").
  void (async () => {
    try {
      const { fetchAsset } = await import('./game/assets');
      const buffer = await fetchAsset('hero/hero_master.glb');
      if (!buffer) return; // no shipped hero: keep the built-in one
      await handleGlbFile(new File([buffer], 'hero_master.glb'));
    } catch (err) {
      console.warn('Default hero_master.glb not loaded', err);
    }
  })();
}

// The game is the default; the character studio (for checking assets) lives at ?studio.
// Only the game waits behind the loading screen (game.ts takes it away); the studio and the labs take it away now.
const route = new URLSearchParams(location.search);
if (['studio', 'book', 'sounds', 'stage', 'pose', 'creature', 'rock', 'cloth'].some((k) => route.has(k))) document.getElementById('loading')?.remove();

if (new URLSearchParams(location.search).has('studio')) {
  document.body.classList.add('studio');
  bootstrap3D();
} else if (new URLSearchParams(location.search).has('book')) {
  void import('./game/labs/bookLab').then((m) => m.startBookLab());
} else if (new URLSearchParams(location.search).has('sounds')) {
  void import('./game/labs/soundLab').then((m) => m.startSoundLab());
} else if (new URLSearchParams(location.search).has('stage')) {
  void import('./game/labs/moveStage').then((m) => m.startMoveStage());
} else if (new URLSearchParams(location.search).has('pose')) {
  void import('./game/labs/poseLab').then((m) => m.startPoseLab());
} else if (new URLSearchParams(location.search).has('rock')) {
  void import('./game/labs/rockLab').then((m) => m.startRockLab(new URLSearchParams(location.search).get('rock') || null));
} else if (new URLSearchParams(location.search).has('cloth')) {
  // A trial of three-drape (NeDO cloth in WebGPU): docs/cloth.md. Its code and weights are fetched only here.
  void import('./game/labs/clothLab').then((m) => m.startClothLab(new URLSearchParams(location.search).get('cloth') || null));
} else if (new URLSearchParams(location.search).has('creature')) {
  void import('./game/labs/creatureLab').then((m) => m.startCreatureLab(new URLSearchParams(location.search).get('creature') || 'slime'));
} else if (makingHero()) {
  void import('./game/hero/creationScreen').then((m) => m.startCreation());
} else {
  void import('./game/game')
    .then((m) => m.startGame())
    .catch((err) => console.error('Failed to start game:', err));
}

/**
 * The creation screen comes first at `?create`, and before play when no hero has been made yet (or `?fresh` starts a new
 * game). Never before a check or a lab, nor in `npm run play` (its pages carry `still`): see docs/character-creation.md.
 */
function makingHero(): boolean {
  const q = new URLSearchParams(location.search);
  if (q.has('create')) return true;
  if (['lab', 'look', 'verify', 'moves', 'trials', 'still', 'soak', 'water', 'armed'].some((s) => q.has(s))) return false;
  if (q.has('fresh')) return true;
  return savedLook() === null;
}
