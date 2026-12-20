/** n8ao ships no types: only what picture.ts uses of it. */
declare module 'n8ao' {
  import type * as THREE from 'three';
  export class N8AOPass {
    constructor(scene: THREE.Scene, camera: THREE.Camera, width?: number, height?: number);
    configuration: Record<string, unknown>;
    autoDetectTransparency: boolean;
    beautyRenderTarget: THREE.WebGLRenderTarget;
    renderToScreen: boolean;
    setSize(width: number, height: number): void;
    render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget | null, readBuffer: THREE.WebGLRenderTarget | null, deltaTime: number, maskActive: boolean): void;
  }
}
