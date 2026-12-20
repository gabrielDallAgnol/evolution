import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Where the game, while it is developed, reports its errors, freezes and slow frames (src/game/errorReport.ts):
 * one JSON line each in scratch/browser-errors.log (`npm run play` uses scratch/play-errors.log), for whoever is looking into it. See docs/error-reports.md.
 */
const LOG = path.resolve(__dirname, process.env.REPORT_LOG ?? 'scratch/browser-errors.log');
function report(): Plugin {
  const take = (server: { middlewares: { use: (path: string, fn: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void) => void } }) => {
      server.middlewares.use('/__report', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        let body = '';
        req.on('data', (chunk: Buffer) => {
          if (body.length < 64_000) body += chunk.toString();
        });
        req.on('end', () => {
          let line: string;
          try {
            line = JSON.stringify(JSON.parse(body));
          } catch {
            line = JSON.stringify({ at: new Date().toISOString(), kind: 'unreadable report', body: body.slice(0, 2000) });
          }
          fs.mkdirSync(path.dirname(LOG), { recursive: true });
          fs.appendFileSync(LOG, `${line}\n`);
          res.statusCode = 204;
          res.end();
        });
      });
  };
  // (Also under `vite preview`, which `npm run phone` serves the built game with: docs/playing-on-a-phone.md.)
  return { name: 'report', configureServer: take, configurePreviewServer: take };
}

/**
 * Keep out of a build what the game never fetches: the drawings models were made from (assets/reference, 50 MB), and
 * the source of every model and picture that has a packed copy (scripts/assets.mjs; `?packed=0` is for `npm run dev`).
 * A phone that keeps the game's files (docs/playing-on-a-phone.md) keeps half as much.
 */
function leanBuild(): Plugin {
  let out = '';
  return {
    name: 'lean-build',
    apply: 'build',
    configResolved(config) {
      out = path.resolve(config.root, config.build.outDir, 'assets');
    },
    closeBundle() {
      const size = (dir: string): number =>
        fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? size(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0) : 0;
      const before = size(out);
      fs.rmSync(path.join(out, 'reference'), { recursive: true, force: true });
      const index = path.join(out, '_packed', 'index.json');
      if (fs.existsSync(index)) for (const [rel, copy] of Object.entries(JSON.parse(fs.readFileSync(index, 'utf8')).files as Record<string, { to: string | null }>)) if (copy.to) fs.rmSync(path.join(out, rel), { force: true });
      console.log(`lean build: assets ${(before / 1048576).toFixed(1)} -> ${(size(out) / 1048576).toFixed(1)} MB`);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [report(), leanBuild()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    allowedHosts: true,
  },
});
