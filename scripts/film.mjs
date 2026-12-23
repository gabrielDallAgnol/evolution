#!/usr/bin/env node
/**
 * A change filmed for someone on a phone: the same scene of the real game before and after, one over the other, at
 * full speed and then slowly, as an MP4 any phone plays. See docs/filming-changes.md.
 *
 *   npm run film -- stop thrown before=main          (scenes: scripts/runs/film.js)
 *   npm run film -- stop                             (only as it is now)
 *
 * `before=` is a commit or a folder with the game in it; a commit is laid out under scratch/film-trees/ and kept.
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const words = process.argv.slice(2);
const opt = Object.fromEntries(words.filter((w) => w.includes('=')).map((w) => [w.slice(0, w.indexOf('=')), w.slice(w.indexOf('=') + 1)]));
const scenes = words.filter((w) => !w.includes('='));
if (!scenes.length) { console.log('npm run film -- <scene> ... [before=<commit or folder>] [size=640x420] [slow=0.35] [rate=30] [with=trials]'); process.exit(1); }
const here = process.cwd();
const [w, h] = (opt.size ?? '640x420').split('x').map(Number);
const slow = Number(opt.slow ?? 0.35);
const RATE = Number(opt.rate ?? 30); // (60 for something over in a few frames: twice as long to draw)
const FONT = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/System/Library/Fonts/Supplemental/Arial Bold.ttf'].find((f) => fs.existsSync(f));
// (Some builds of ffmpeg cannot write on a picture: the game's page writes BEFORE and NOW then, and SLOW is left out.)
const WRITES = / drawtext /.test(execFileSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();

let before = null;
if (opt.before) {
  if (fs.existsSync(path.join(opt.before, 'src/game'))) before = path.resolve(opt.before);
  else {
    const sha = git('rev-parse', '--short', `${opt.before}^{commit}`);
    before = path.join(here, 'scratch', 'film-trees', sha);
    if (!fs.existsSync(before)) {
      git('worktree', 'add', '--detach', before, sha);
      fs.symlinkSync(path.join(here, 'node_modules'), path.join(before, 'node_modules'));
    }
  }
}
/** The scene drawn in one version of the game: its pictures, in that version's scratch/shots. */
const shoot = (tree, as, scene, port) => new Promise((done, fail) => {
  const child = spawn('node', [path.join(here, 'scripts/play.mjs'), `?${opt.with ?? 'fair'}&blind&packed=0&quality=${opt.quality ?? 'low'}&post=0&fps=0&rate=${RATE}&film=${scene}&as=${as}${WRITES ? '' : '&label'}`, `run=${path.join(here, 'scripts/runs/film.js')}`, `size=${w}x${h}`], { cwd: tree, env: { ...process.env, PLAY_PORT: String(port) }, stdio: ['ignore', 'ignore', 'pipe'] });
  let said = '';
  child.stderr.on('data', (d) => (said += d));
  child.on('exit', (code) => (code ? fail(new Error(`${as} ${scene}: ${said}`)) : done(path.join(tree, 'scratch/shots', `film_${as}_${scene}_%04d.jpg`))));
});
const port = Number(process.env.PLAY_PORT) || 5250;
fs.mkdirSync('scratch/films', { recursive: true });
for (const scene of scenes) {
  for (const tree of [before, here].filter(Boolean)) {
    const dir = path.join(tree, 'scratch/shots');
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (/^film_(before|now)_/.test(f) && f.includes(`_${scene}_`)) fs.rmSync(path.join(dir, f));
  }
  const parts = await Promise.all([before && shoot(before, 'before', scene, port), shoot(here, 'now', scene, port + 1)].filter(Boolean));
  const says = before ? ['BEFORE', 'NOW'] : ['NOW'];
  const word = (text, x, y) => (FONT && WRITES ? `,drawtext=fontfile='${FONT}':text='${text}':x=${x}:y=${y}:fontsize=30:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=10` : '');
  const stack = parts.map((_, i) => `[${i}:v]format=yuv420p${word(says[i], 20, 20)}[p${i}]`).join(';') + `;${parts.map((_, i) => `[p${i}]`).join('')}${parts.length > 1 ? 'vstack' : 'null'}[a]`;
  // (Full speed twice over would be missed on a phone: once at speed, once slowly.)
  const out = `scratch/films/${scene}.mp4`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...parts.flatMap((p) => ['-framerate', String(RATE), '-i', p]), '-filter_complex', `${stack};[a]split[x][y];[y]setpts=PTS/${slow}${word(`SLOW ${slow}x`, 'w-tw-20', 20)}[z];[x][z]concat=n=2,fps=${RATE}[v]`, '-map', '[v]', '-c:v', 'libx264', '-preset', 'veryfast', '-threads', '2', '-profile:v', 'high', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['ignore', 'inherit', 'inherit'] });
  console.log(out);
}
