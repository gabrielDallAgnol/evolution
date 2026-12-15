// npm run play -- run=scripts/runs/cliff-edge.js   Runs the hero at the cliff edge from three places; prints how near the lip each stopped
const out = [];
const { toEdge } = await import('/src/game/hill.ts');
for (const [x, z, yaw] of [[-150, 10, 3.14], [-172, 6, 3.14], [-190, 4, 2.6]]) {
  g.teleport(x, 0, z);
  g.setCamera(yaw, 0.25, 6);
  go(0.2);
  hold('KeyW+ShiftLeft', 3);
  hold('KeyA', 1);
  out.push({ from: [x, z], at: [+g.body.x.toFixed(2), +g.body.y.toFixed(2), +g.body.z.toFixed(2)], toEdge: +toEdge(g.body.x, g.body.z).toFixed(2) });
}
return out;
