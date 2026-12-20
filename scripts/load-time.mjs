// How long the game takes to start from nothing, and where the time goes (docs/loading.md).
//   npm run load-time -- [url] [fast] [shots]
// A fresh Chrome with no cache, at home Wi-Fi speed (40 Mbit/s, 20 ms) unless `fast`. Prints the game's own marks
// (__LOAD__: script, woods, hero, files, shaders, in ms from the start), the files and megabytes, the slowest files
// and any fetched twice. `shots` saves scratch/load-<ms>.jpg part-way through, to see the loading screen.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const url = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5182/';
const fast = args.includes('fast');
const shots = args.includes('shots');
const CHROME = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((f) => f && fs.existsSync(f));
if (!CHROME) throw new Error('No Chrome found. Set CHROME to where it is.');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'spire-load-'));
// (Not seen as automated, so the loading screen stays up as it does for a player.)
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
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (socket.onopen = r));
let id = 0;
const waiting = new Map();
let requests = 0;
let wire = 0;
socket.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) {
    waiting.get(m.id)(m);
    waiting.delete(m.id);
  } else if (m.method === 'Network.requestWillBeSent') requests++;
  else if (m.method === 'Network.loadingFinished') wire += m.params.encodedDataLength;
};
const send = (method, params = {}) => new Promise((r) => {
  waiting.set(++id, r);
  socket.send(JSON.stringify({ id, method, params }));
});
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.enable');
// (A browser with no hero made shows the creation screen and waits there: this one is given a hero, as if made before.)
await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { if (!localStorage.getItem('spire.hero.v1')) localStorage.setItem('spire.hero.v1', '{"outfit":"hero_start"}'); } catch {}` });
if (!fast) await send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: 5e6, uploadThroughput: 2e6 });
const start = Date.now();
await send('Page.navigate', { url });
if (shots) {
  fs.mkdirSync('scratch', { recursive: true });
  for (const at of [400, 1500, 3500]) {
    await new Promise((r) => setTimeout(r, Math.max(0, at - (Date.now() - start))));
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
    fs.writeFileSync(`scratch/load-${at}.jpg`, Buffer.from(shot.result.data, 'base64'));
  }
}
let load = null;
while (!load && Date.now() - start < 300_000) {
  await new Promise((r) => setTimeout(r, 250));
  const r = await send('Runtime.evaluate', { expression: 'JSON.stringify(window.__LOAD__ ?? null)', returnByValue: true });
  load = JSON.parse(r.result?.result?.value ?? 'null');
}
chrome.kill();
fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
if (!load) throw new Error('The game did not finish loading in 5 minutes.');
const s = (ms) => `${(ms / 1000).toFixed(1)} s`;
console.log(`${url}  ${fast ? 'no network limit' : 'at 40 Mbit/s'}`);
console.log(`  ready (loading screen gone) at ${s(load.marks.shaders)}`);
console.log(`  code running ${s(load.marks.script)} · woods ${s(load.marks.woods)} · hero ${s(load.marks.hero)} · files in ${s(load.marks.files)} · shaders made ${s(load.marks.shaders)}`);
console.log(`  ${requests} requests, ${(wire / 1e6).toFixed(1)} MB over the wire; models ${load.files} files, ${load.megabytes} MB`);
console.log(`  slowest: ${load.slowest.slice(0, 5).map((f) => `${f.path} ${(f.bytes / 1e6).toFixed(1)} MB ${f.ms} ms`).join(', ')}`);
if (load.twice.length) console.log(`  FETCHED MORE THAN ONCE: ${load.twice.join(', ')}`);
if (shots) console.log('  pictures: scratch/load-400.jpg, load-1500.jpg, load-3500.jpg');
process.exit(0);
