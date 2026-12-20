// Is the phone's build installable, and does it do what an installed game must? (`npm run check:pwa`)
// Builds it (as `npm run phone` does) into scratch/dist-pwa, serves it on localhost, and in a fresh Chrome:
//   1. opens it and waits until its files are kept; 2. stops the server and opens it again: it must start, with
//   nothing asked of the network that fails; 3. builds again and serves: the first start is the old build, the
//   second the new; and what the browser had saved (the house, the hero's look) is still there after all of it.
// Prints how long each start took. See docs/playing-on-a-phone.md.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = process.env.PWA_PORT ?? '5243';
const OUT = 'scratch/dist-pwa';
const URL_ = `http://localhost:${PORT}/`;
const CHROME = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((f) => f && fs.existsSync(f));
if (!CHROME) throw new Error('No Chrome found. Set CHROME to where it is.');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const build = () => {
  const r = spawnSync('node_modules/.bin/vite', ['build', '--mode', 'phone', '--outDir', OUT, '--emptyOutDir'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`build failed:\n${r.stdout}\n${r.stderr}`);
  return (r.stdout.match(/precache\s+(.*)/) ?? [])[1] ?? '?';
};
let server = null;
const serve = async () => {
  server = spawn('node_modules/.bin/vite', ['preview', '--outDir', OUT, '--host', '127.0.0.1', '--port', PORT, '--strictPort'], { stdio: 'ignore', env: { ...process.env, REPORT_LOG: 'scratch/play-errors.log' } });
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(URL_)).ok) return;
    } catch {}
    await sleep(250);
  }
  throw new Error('the preview server did not start');
};
const stop = async () => {
  server?.kill();
  server = null;
  for (let i = 0; i < 40; i++) {
    try {
      await fetch(URL_);
    } catch {
      return;
    }
    await sleep(250);
  }
  throw new Error('the preview server did not stop');
};

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'spire-pwa-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=844,390', '--no-first-run', '--mute-audio', '--disable-blink-features=AutomationControlled', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const port = await new Promise((resolve, reject) => {
  let said = '';
  chrome.stderr.on('data', (d) => {
    said += d;
    const m = said.match(/ws:\/\/127\.0\.0\.1:(\d+)/);
    if (m) resolve(m[1]);
  });
  setTimeout(() => reject(new Error(`Chrome did not start: ${said}`)), 20000).unref();
});
const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (socket.onopen = r));
let id = 0;
const waiting = new Map();
let failed = [];
const urls = new Map();
socket.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) {
    waiting.get(m.id)(m);
    waiting.delete(m.id);
  } else if (m.method === 'Network.requestWillBeSent') urls.set(m.params.requestId, m.params.request.url);
  else if (m.method === 'Network.loadingFailed' && !m.params.canceled) failed.push(`${urls.get(m.params.requestId) ?? '?'} (${m.params.errorText})`);
};
const send = (method, params = {}) => new Promise((r) => {
  waiting.set(++id, r);
  socket.send(JSON.stringify({ id, method, params }));
});
const ask = async (expression) => {
  const r = await Promise.race([send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }), sleep(20000).then(() => null)]);
  return r?.result?.result?.value;
};
await send('Network.enable');
await send('Page.enable');
// (A browser with no hero made shows the creation screen and waits there: this one is given a hero, as if made before.)
await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { if (!localStorage.getItem('spire.hero.v1')) localStorage.setItem('spire.hero.v1', '{"outfit":"hero_start"}'); } catch {}` });

/** Open the game and wait for its loading screen to go; how long, which build, and what failed to arrive. */
const start = async (query = '') => {
  failed = [];
  const from = Date.now();
  await send('Page.navigate', { url: URL_ + query });
  let ready = null;
  while (!ready && Date.now() - from < 180_000) {
    await sleep(250);
    ready = await ask('window.__LOAD__ ? Math.round(window.__LOAD__.marks.shaders) : null').catch(() => null);
  }
  const state = JSON.parse((await ask(`JSON.stringify({ build: document.documentElement.dataset.build, kept: !!navigator.serviceWorker.controller, saved: localStorage.getItem('pwa-check') })`)) ?? '{}');
  // (The report beacon is not the game's file; without a server it has nowhere to go.)
  return { ready, ...state, failed: failed.filter((f) => !f.includes('__report')) };
};
/** Wait until the service worker in charge has every file: the count in the caches stops growing. */
const kept = async () => {
  if (!(await ask('navigator.serviceWorker.ready.then(() => 1)'))) throw new Error('no service worker took charge: is the page from localhost or https?');
  let last = -1;
  let same = 0;
  for (let i = 0; i < 600 && same < 6; i++) {
    await sleep(500);
    const n = await ask(`(async () => { let n = 0; for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).length; return n; })()`);
    same = n === last && n > 0 ? same + 1 : 0;
    last = n;
  }
  const mb = await ask('navigator.storage.estimate().then((e) => Math.round(e.usage / 1048576))');
  return { files: last, mb };
};

let bad = 0;
const say = (ok, text) => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok    ' : 'FAILED'}  ${text}`);
};
try {
  console.log(`building the phone's game into ${OUT}: ${build()}`);
  await serve();
  const first = await start();
  await ask(`localStorage.setItem('pwa-check', 'the saved house')`);
  const store = await kept();
  console.log(`  first start, nothing kept: ready at ${first.ready == null ? 'never' : (first.ready / 1000).toFixed(1) + ' s'} (build ${first.build}); then ${store.files} files kept, ${store.mb} MB on the device`);
  say(first.ready != null, 'it starts from the server');

  await stop();
  const offline = await start('?touch');
  say(offline.ready != null && offline.kept, `with the server stopped it starts from what it kept: ready at ${offline.ready == null ? 'never' : (offline.ready / 1000).toFixed(1) + ' s'}`);
  say(offline.failed.length === 0, `nothing it asked for was missing${offline.failed.length ? `: ${offline.failed.slice(0, 6).join(', ')}${offline.failed.length > 6 ? ` and ${offline.failed.length - 6} more` : ''}` : ''}`);
  say(offline.saved === 'the saved house', 'what was saved is still there');

  await sleep(1100); // (the build's stamp is to the second)
  build();
  await serve();
  const one = await start();
  await kept();
  await sleep(1500);
  const two = await start();
  say(one.build === first.build, `after a new build, the first start is still the old one (${one.build})`);
  say(two.build !== first.build && two.kept, `the second start is the new one (${two.build})`);
  say(two.saved === 'the saved house', 'what was saved is still there after the new build');
  say(two.failed.length === 0, `nothing was missing on the new build${two.failed.length ? `: ${two.failed.slice(0, 6).join(', ')}` : ''}`);
} finally {
  server?.kill();
  chrome.kill();
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(bad ? `${bad} FAILED` : 'The phone build installs, starts with no network, and takes a new build on the second start.');
process.exit(bad ? 1 : 0);
