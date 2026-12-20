import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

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

/**
 * The phone's build (`npm run phone`, `--mode phone`) can be put on the home screen and then starts with no network:
 * a manifest, and a service worker that keeps every file the build holds, whatever its kind (the packed textures and
 * their decoder too). A new build takes the old one's place on the start after the one that fetched it. A service
 * worker only runs from https or localhost: over plain http on Wi-Fi the game plays as before and keeps nothing.
 * See docs/playing-on-a-phone.md.
 */
const installable = () =>
  VitePWA({
    registerType: 'autoUpdate',
    includeAssets: [],
    manifest: {
      name: 'The Spire',
      short_name: 'The Spire',
      description: 'A hero, an old house and the woods round it.',
      display: 'fullscreen',
      orientation: 'landscape',
      background_color: '#0d0f14',
      theme_color: '#0d0f14',
      start_url: './',
      scope: './',
      icons: [
        { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*'],
      // Hair styles only `?hair=` asks for (30 MB) are not fetched to install; one that is tried is kept from then on.
      globIgnores: ['assets/hero/hair/!(hero_base_vroid_male.*)', 'assets/cloth/**'],
      runtimeCaching: [{ urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname.includes('/assets/'), handler: 'StaleWhileRevalidate', options: { cacheName: 'tried' } }],
      maximumFileSizeToCacheInBytes: 64 * 1048576,
      cleanupOutdatedCaches: true,
      navigateFallback: 'index.html',
      // (`?touch`, `?quality=low` and the rest are the same page and the same files.)
      ignoreURLParametersMatching: [/.*/],
    },
  });

/**
 * A phone keeps the game only when it comes over https (or from localhost). With a certificate the phone trusts in
 * scratch/cert/ (key.pem and cert.pem: docs/playing-on-a-phone.md says how), `npm run phone` serves over https.
 */
const CERT = path.resolve(__dirname, 'scratch/cert');
// (Only the phone's own server: `npm run preview` and the install check stay on plain http at localhost.)
const https = process.argv.some((a) => a.includes('dist-phone')) && fs.existsSync(path.join(CERT, 'key.pem')) && fs.existsSync(path.join(CERT, 'cert.pem')) ? { key: fs.readFileSync(path.join(CERT, 'key.pem')), cert: fs.readFileSync(path.join(CERT, 'cert.pem')) } : undefined;

export default defineConfig(({ mode }) => ({
  base: './',
  // When this build was made: on the performance report's first line, and `__BUILD__` in the page.
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 19)) },
  plugins: [report(), leanBuild(), ...(mode === 'phone' ? [installable()] : [])],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    allowedHosts: true,
  },
  preview: { https, allowedHosts: true },
}));
