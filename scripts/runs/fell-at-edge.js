// npm run play -- run=scripts/runs/fell-at-edge.js   Chops down the tree nearest the cliff's edge, struck from the hill's side so
// it would fall toward the edge, and says where it and its logs ended up (all should be on the top).
const { PLACEHOLDER_TOOLS } = await import('/src/game/equipment.ts');
const { toEdge, edgeZ } = await import('/src/game/hill.ts');
const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { key(code, true); go(1 / 60); key(code, false); };
if (!g.equipment.carried.includes('axe')) { g.equipment.carry(PLACEHOLDER_TOOLS.find((t) => t.id === 'axe')); g.animator.setObstacles(g.equipment.obstacles()); }
for (let k = 0; k < 6 && g.equipment.held !== 'axe'; k++) { tap('KeyQ'); for (let i = 0; i < 400 && g.toolSwitch; i++) go(1 / 60); go(0.3); }
const tree = [...g.level.trees].filter((t) => Math.abs(t.x + 150) < 45).sort((a, b) => toEdge(a.x, a.z) - toEdge(b.x, b.z))[0];
const slope = edgeZ(tree.x + 0.5) - edgeZ(tree.x - 0.5);
const [nx, nz] = [-slope / Math.hypot(slope, 1), 1 / Math.hypot(slope, 1)];
const before = g.level.usables.length;
g.teleport(tree.x - nx * (tree.radius + 0.75), 0, tree.z - nz * (tree.radius + 0.75));
g.setCamera(Math.atan2(-nx, -nz), 0.25, 5);
go(0.3);
key('KeyW', true); go(0.12); key('KeyW', false); go(0.4);
for (let i = 0; i < 40 && tree.blocker.y1 > 1; i++) { tap('KeyJ'); go(0.9); }
go(6);
window.view = [tree.x - nx * 9 + nz * 6, 7, tree.z - nz * 9 - nx * 6, tree.x + nx * 3, 0, tree.z + nz * 3];
await shot('felled');
// The trunk is the newest thing in the level: its box, and how far its far corners are from the edge.
const trunk = g.level.group.children[g.level.group.children.length - 1];
const box = new (g.camera.position.constructor === Object ? Object : (await import('/node_modules/three/build/three.module.js')).Box3)().setFromObject(trunk);
const corners = [[box.min.x, box.min.z], [box.min.x, box.max.z], [box.max.x, box.min.z], [box.max.x, box.max.z]].map(([x, z]) => +toEdge(x, z).toFixed(1));
const logs = g.level.usables.slice(before).map((u) => ({ at: [+u.x.toFixed(1), +u.z.toFixed(1)], toEdge: +toEdge(u.x, u.z).toFixed(1), y: +(u.object?.position.y ?? 0).toFixed(1) }));
const V3 = g.camera.position.constructor;
trunk.updateWorldMatrix(true, false);
const up = new V3(0, 1, 0).transformDirection(trunk.matrixWorld);
const base = new V3().setFromMatrixPosition(trunk.matrixWorld);
const tip = base.clone().addScaledVector(up, 8);
return { lyingAlong: [+up.x.toFixed(2), +up.y.toFixed(2), +up.z.toFixed(2)], edgeOut: [+nx.toFixed(2), +nz.toFixed(2)], tip8m: +toEdge(tip.x, tip.z).toFixed(1), base: +toEdge(base.x, base.z).toFixed(1), tree: [tree.x, tree.z, +toEdge(tree.x, tree.z).toFixed(1)], felled: tree.blocker.y1 < 1, logs };
