// Three.js for a run= file that needs more of it than the game hands over: `const THREE = await import('/scripts/runs/three.js')`.
// The same copy the game uses, wherever Vite keeps it (npm run play keeps its own, .vite-play or .vite-play-<port>, so
// a path into node_modules/.vite is there only on a machine where `npm run dev` has been run).
export * from 'three';
export { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
