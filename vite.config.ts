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

export default defineConfig({
  base: './',
  plugins: [report()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    allowedHosts: true,
  },
});
