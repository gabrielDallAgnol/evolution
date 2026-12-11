import * as THREE from 'three';
import type { ImportedGlbCharacter } from './glbLoader';
import type { HeroRig3D } from './heroBuilder';

/**
 * Where the built-in hero's weapons and shield sit on a pipeline GLB's socket empties
 * (tools/blender/assemble_master.py puts them on the bone heads). Values are in the socket's
 * own frame as three.js sees it after glTF export, which is rotated relative to the Blender
 * bone, so they were solved from the rest (T-)pose rather than guessed:
 *  - weapon: a real fist grip, 7.5 cm past the wrist and 3 cm toward the palm. The handle
 *    crosses the palm and the blade leaves on the thumb side, with a 30° hammer-grip diagonal
 *    toward the fingers and a 20° tilt toward the palm side. Scored over all 10 clips (24 poses each)
 *    against the head and torso: clear in the idle and in 232 of 240 poses (brief contact in
 *    two slashes and the roll). The big chibi head is why a straight thumb-side grip fails.
 *  - shield: 10 cm down the left forearm from the elbow, 6 cm off the back of the forearm,
 *    painted face (+Z) outward, straps against the arm.
 * Re-solve them if the skeleton or the T-pose changes.
 */
export const GLB_GEAR_MOUNTS = {
  weapon: {
    socket: 'socket_right_hand',
    position: new THREE.Vector3(0.0198, -0.0301, -0.075),
    rotation: new THREE.Euler(-2.6364, -1.3741, 0.0164),
  },
  shield: {
    socket: 'socket_left_forearm',
    position: new THREE.Vector3(0.051, 0.0315, -0.1),
    rotation: new THREE.Euler(-Math.PI / 2, 1.0173, 0),
  },
} as const;

interface Home {
  parent: THREE.Object3D;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: THREE.Vector3;
}

const worldScale = new THREE.Vector3();

function remember(obj: THREE.Object3D): Home {
  return {
    parent: obj.parent!,
    position: obj.position.clone(),
    quaternion: obj.quaternion.clone(),
    scale: obj.scale.clone(),
  };
}

function restore(obj: THREE.Object3D, home: Home) {
  home.parent.add(obj);
  obj.position.copy(home.position);
  obj.quaternion.copy(home.quaternion);
  obj.scale.copy(home.scale);
}

/**
 * Moves the built-in hero's weapon socket (all weapon meshes plus the slash-trail markers)
 * and shield onto an imported GLB's sockets, and back again. Vest, hood and cloak are shaped
 * for the built-in body, so they stay with it (hidden while a GLB hero is active).
 */
export class GearMount {
  private homes = new Map<THREE.Object3D, Home>();

  constructor(private hero: HeroRig3D) {}

  mount(glb: ImportedGlbCharacter): boolean {
    this.unmount();
    const pairs: Array<[THREE.Object3D, (typeof GLB_GEAR_MOUNTS)[keyof typeof GLB_GEAR_MOUNTS]]> = [
      [this.hero.weaponSocket, GLB_GEAR_MOUNTS.weapon],
      [this.hero.shieldMesh, GLB_GEAR_MOUNTS.shield],
    ];
    let mounted = false;
    glb.root.updateMatrixWorld(true);
    for (const [obj, spec] of pairs) {
      const socket = glb.sockets[spec.socket];
      if (!socket) continue;
      this.homes.set(obj, remember(obj));
      socket.add(obj);
      // Cancel the GLB's import scale so gear keeps its real size (in metres).
      socket.getWorldScale(worldScale);
      obj.scale.set(1 / worldScale.x, 1 / worldScale.y, 1 / worldScale.z);
      obj.position.copy(spec.position).divide(worldScale);
      obj.quaternion.setFromEuler(spec.rotation);
      mounted = true;
    }
    return mounted;
  }

  unmount() {
    for (const [obj, home] of this.homes) restore(obj, home);
    this.homes.clear();
  }
}
