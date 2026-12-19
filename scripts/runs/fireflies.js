// npm run play -- "?fair&hour=22" run=scripts/runs/fireflies.js   Fireflies at night by the pool and the falls (scratch/shots/fireflies_*.jpg).
const { OUTCROP } = await import('/src/game/world/outcropPlace.ts');
g.teleport(-160, 0, 9); g.setCamera(Math.PI * 0.95, 0.15, 6); go(2);
await shot('fireflies_pool');
g.teleport(OUTCROP.x + 0.5, 0, OUTCROP.z + 9); g.setCamera(0, 0.12, 5); go(2);
await shot('fireflies_falls');
return g.features.fireflies?.count;
