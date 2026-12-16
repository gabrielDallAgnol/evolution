// Film the stage's scenes (docs/hero-moves.md) to scratch/films, one scene each time this file is run in a page, in order:
// npm run play -- "?stage" size=1280x720 run=scripts/runs/film-moves.js run=scripts/runs/film-moves.js ... (eight times for all)
// (One a step: all of them at once is over 100 MB handed back from the page in one go, and that stalls.)
for (let i = 0; i < 200 && !window.__STAGE__; i++) await new Promise((r) => setTimeout(r, 100));
const S = window.__STAGE__;
window.filmed = window.filmed ?? 0;
const name = S.scenes[window.filmed++];
if (!name) return 'every scene is filmed';
const f = await S.film(name, 1280, 720, 30);
saves[`scratch/films/${name}.${f.type.includes('mp4') ? 'mp4' : 'webm'}`] = f.data;
return `${name}: ${f.type}, ${f.frames} frames, ${f.late} late`;
