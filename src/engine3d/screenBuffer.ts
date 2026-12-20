import * as THREE from 'three';

/**
 * The frame may be drawn to the screen or into a buffer that stands for it (picture.ts draws the world into one, and
 * says so by marking it as three marks a headset's buffer). Things that act only on the main picture, and not on a
 * mirror or a map, ask here.
 */
export function isMainPicture(renderer: THREE.WebGLRenderer): boolean {
  const target = renderer.getRenderTarget() as (THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }) | null;
  return target === null || target.isXRRenderTarget === true;
}

/**
 * Copy what has been drawn of the main picture so far into `texture`, in the middle of drawing it (the water sees the
 * bed through itself this way). The screen hands it over as it is. A buffer with smoothed edges cannot be read from
 * directly: its many-sampled half is first brought down into its plain half, and that is read.
 */
export function copyDrawnSoFar(renderer: THREE.WebGLRenderer, texture: THREE.FramebufferTexture): void {
  const target = renderer.getRenderTarget();
  const made = target ? (renderer.properties.get(target) as { __webglMultisampledFramebuffer?: WebGLFramebuffer; __webglFramebuffer?: WebGLFramebuffer }) : null;
  if (!target || !made?.__webglMultisampledFramebuffer || !made.__webglFramebuffer) {
    renderer.copyFramebufferToTexture(texture);
    return;
  }
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const [many, plain] = [made.__webglMultisampledFramebuffer, made.__webglFramebuffer];
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, many);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, plain);
  gl.blitFramebuffer(0, 0, target.width, target.height, 0, 0, target.width, target.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, plain);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, many);
  renderer.copyFramebufferToTexture(texture);
  // (As three left it and believes it to be.)
  gl.bindFramebuffer(gl.FRAMEBUFFER, many);
}
