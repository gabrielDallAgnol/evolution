declare module 'three/examples/jsm/libs/meshopt_simplifier.module.js' {
  export const MeshoptSimplifier: {
    supported: boolean;
    ready: Promise<void>;
    /** Returns the new index and how far the surface moved. */
    simplify(index: Uint32Array, positions: Float32Array, stride: number, targetCount: number, targetError: number, flags?: string[]): [Uint32Array, number];
  };
}
