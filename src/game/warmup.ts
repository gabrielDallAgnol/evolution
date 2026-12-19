import * as THREE from 'three';

/**
 * Things that appear only later in play (dust, chips, sparks, a notch in a tree), one of each kind of material, kept
 * here and never drawn, so that the loading screen makes their shaders (game.ts compiles this group) and they are never
 * thrown away: three.js deletes a shader once no material uses it, and the next puff of dust made it again, a stall
 * of a few hundred milliseconds on a phone each time he set off (docs/playing-on-a-phone.md).
 */
export const toWarm = new THREE.Group();
toWarm.name = 'To_Warm';
