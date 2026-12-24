#!/usr/bin/env node
/**
 * Play the game from a command, without a window: pictures, timings and the hero's checks.
 *
 *   npm run play -- "?water&rain" at=-160,1.2 look=1.35,0.3,5 hold=KeyW:2 shot=pool
 *   npm run play -- check=verify          (or check=verify:roll,ladder, or check=moves)
 *   npm run play -- check=verify twice    (runs it in two fresh browsers and says what differed)
 *
 * The steps are done in the order given. See docs/playing-from-a-command.md.
 * It serves the files itself, as they are when it starts, so edits made meanwhile do not disturb it.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';

const HELP = `npm run play -- ["?switches"] step step ...

  at=x,z              put the hero here
  look=yaw,up,far     the camera: the way round and up in radians, and how far back
  view=x,y,z,tx,ty,tz the camera anywhere, looking at a point, for the shots that follow (view=off goes back)
  wait=seconds        let time go by
  hold=KeyW:2         hold a key this many seconds (KeyW+ShiftLeft:2 for two keys)
  rain=0..1           this much rain, at once
  shot=name           save a picture as scratch/shots/name.jpg
  screen=name         save the whole page, with its HTML screens (the reader, the book), as scratch/shots/name.jpg
  sheet=prefix        put the shots so far whose names begin with prefix into one picture, prefix_sheet.jpg (in a run= file: await sheet(prefix, cols, crop))
  time=60             milliseconds a frame takes, the middle of nine goes of this many frames
  run=file.js         run a file in the page: g is the game, go(seconds), hold(keys, seconds), await shot(name)
  size=1280x720       the size of the picture (before the first step)
  ?...&blind          (in the switches) draw nothing but the shots: many times faster where there is no graphics chip
  sounds=all          measure the game's sounds (or sounds=water,hit), and save them in scratch/sounds/ with a picture
  check=verify|moves  the hero's checks; verify:word,word for only some. With "twice", compares two runs. "?armed" adds sword and shield, "?rawweights" the weights as they are in the body's file`;

const words = process.argv.slice(2);
if (!words.length || words.includes('--help')) {
  console.log(HELP);
  process.exit(words.length ? 0 : 1);
}
const twice = words.includes('twice');
const switches = words.find((w) => w.startsWith('?')) ?? '?fair';
const steps = words.filter((w) => !w.startsWith('?') && w !== 'twice').map((w) => [w.slice(0, w.indexOf('=')), w.slice(w.indexOf('=') + 1)]);
const KNOWN = ['at', 'look', 'view', 'sheet', 'wait', 'hold', 'rain', 'shot', 'time', 'run', 'size', 'check', 'sounds', 'screen'];
for (const [name] of steps) if (!KNOWN.includes(name)) throw new Error(`no step called "${name}"\n\n${HELP}`);
const size = (steps.find(([name]) => name === 'size')?.[1] ?? '1280x720').split('x').map(Number);

const CHROME = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((f) => f && fs.existsSync(f));
if (!CHROME) throw new Error('No Chrome found. Set CHROME to where it is.');

/** A browser of its own, with nothing kept from before, on one page. */
async function open(url) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'spire-play-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${size.join(',')}`, '--hide-scrollbars', '--no-first-run', '--mute-audio', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : ['--enable-unsafe-swiftshader', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : [])]), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const close = async () => {
    // (Already gone, it says so no more: waiting for that held the command for ever.)
    const gone = chrome.exitCode !== null || chrome.signalCode !== null ? null : new Promise((r) => chrome.once('exit', r));
    chrome.kill();
    await gone;
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Chrome helper may still be releasing the temp profile */ }
  };
  try {
    const port = await new Promise((resolve, reject) => {
      let said = '';
      chrome.stderr.on('data', (d) => {
        said += d;
        const m = said.match(/ws:\/\/127\.0\.0\.1:(\d+)/);
        if (m) resolve(m[1]);
      });
      chrome.once('exit', () => reject(new Error(`Chrome did not start: ${said}`)));
      setTimeout(() => reject(new Error(`Chrome did not start: ${said}`)), 20000).unref();
    });
    const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
    const socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => Object.assign(socket, { onopen: resolve, onerror: reject }));
    const waiting = new Map();
    let stuck = null;
    const errors = [];
    let id = 0;
    socket.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) {
        waiting.get(m.id)(m);
        waiting.delete(m.id);
      } else if (m.method === 'Debugger.paused') stuck?.(m.params.callFrames);
      else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        const said = m.params.args.map((a) => a.value ?? a.description).join(' ');
        if (!said.includes('[vite]')) errors.push(said); // (it misses its live reload, which is off on purpose)
      }
    };
    const send = (method, params = {}) => new Promise((resolve) => {
      waiting.set(++id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
    // PLAY_HANG=20: when the page does not answer for that many seconds, stop it where it is and say where that
    // is (the functions it is in, innermost first): for a game that freezes. See docs/error-reports.md.
    const hangAfter = Number(process.env.PLAY_HANG) || 0;
    const evaluate = async (code) => {
      const asked = send('Runtime.evaluate', { expression: `(async () => {${code}\n})()`, awaitPromise: true, returnByValue: true });
      if (hangAfter) {
        const late = Symbol('late');
        let timer;
        const first = await Promise.race([asked, new Promise((r) => (timer = setTimeout(() => r(late), hangAfter * 1000)))]);
        clearTimeout(timer);
        if (first === late) {
          const frames = await new Promise((resolve) => {
            stuck = resolve;
            send('Debugger.pause');
            setTimeout(() => resolve(null), 15000).unref();
          });
          const where = frames ? frames.slice(0, 14).map((f) => `    ${f.functionName || '(anonymous)'}  ${f.url.replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, '')}:${f.location.lineNumber + 1}`).join('\n') : '    (it would not stop to say)';
          throw new Error(`The page has not answered for ${hangAfter} s. It is in:\n${where}`);
        }
      }
      const { result, error } = await asked;
      if (error) throw new Error(error.message);
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    };
    await send('Runtime.enable');
    if (hangAfter) await send('Debugger.enable'); // (before anything runs: asked for only once it hangs, it waits behind what hangs)
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url });
    /** The whole page as the player sees it, the HTML over the 3D included (the reader, the book), as a JPEG. */
    const capture = async () => (await send('Page.captureScreenshot', { format: 'jpeg', quality: 90 })).result.data;
    return { evaluate, errors, close, capture };
  } catch (error) {
    await close();
    throw error;
  }
}

/** In the page: hands on the game. */
const HANDS = `
  const until = async (ok) => { const end = Date.now() + 180000; while (!ok()) { if (Date.now() > end) throw new Error('the game did not load'); await new Promise((r) => setTimeout(r, 100)); } };
  // (The book lab, ?book, and the rock lab, ?rock, are driven the same way: their __BOOK__ and __ROCK__ step, draw and show like the game.)
  await until(() => window.__BOOK__?.ready || window.__ROCK__?.ready || (window.__GAME__?.heroModel && window.__GAME__.equipment));
  if (window.__BOOK__ || window.__ROCK__) {
    window.g = window.__BOOK__ ?? window.__ROCK__;
    g.manual = true;
  } else {
    const { allLoaded, fixChance } = await import('/src/game/repeatable.ts');
    await allLoaded();
    window.g = window.__GAME__;
    g.manual = true;
    fixChance(1);
    g.setScreen('playing');
    document.getElementById('game-hud').style.display = 'none';
  }
  // (\`?blind\`: time goes by without a picture being drawn, only \`shot\` draws. For measuring where there is no graphics chip.)
  const draws = !new URLSearchParams(location.search).has('blind');
  window.go = (s) => { for (let i = 0; i < Math.round(s * 60); i++) g.step(1 / 60, draws); };
  window.hold = (keys, s) => { const all = (type) => { for (const code of keys.split('+')) window.dispatchEvent(new KeyboardEvent(type, { code, key: code })); }; all('keydown'); go(s); all('keyup'); };
  window.shots = {};
  // A run= file keeps a file with saves[path] = text: only under scratch/, public/assets/hero/clips/ and moves/, and
  // public/assets/reference/.
  window.saves = {};
  window.shot = async (name) => {
    g.step(1 / 60);
    if (window.view) {
      g.camera.position.set(view[0], view[1], view[2]);
      g.camera.lookAt(view[3], view[4], view[5]);
      g.camera.updateMatrixWorld();
      (g.draw ?? (() => g.renderer.render(g.scene, g.camera)))(); // (through the picture's own passes, when it has them: picture.ts)
    }
    window.shots[name] = window.taken[name] = g.renderer.domElement.toDataURL('image/jpeg', 0.9);
  };
  window.taken = {};
  // Every shot so far whose name begins with \`prefix\`, as one picture of cells in order, each cropped to its middle \`crop\`.
  window.sheet = async (prefix, cols = 4, crop = 0.6) => {
    const names = Object.keys(window.taken).filter((n) => n.startsWith(prefix)).sort();
    if (!names.length) return;
    const pictures = await Promise.all(names.map((n) => new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.src = window.taken[n]; })));
    const [w, h] = [pictures[0].width * crop, pictures[0].height * crop];
    const cell = 420 / w;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * cell * Math.min(cols, names.length));
    canvas.height = Math.round(h * cell * Math.ceil(names.length / cols));
    const c = canvas.getContext('2d');
    pictures.forEach((p, k) => {
      const [x, y] = [(k % cols) * w * cell, Math.floor(k / cols) * h * cell];
      c.drawImage(p, (p.width - w) / 2, (p.height - h) / 2, w, h, x, y, w * cell, h * cell);
      c.fillStyle = '#fff'; c.font = '600 15px sans-serif'; c.fillText(names[k].slice(prefix.length) || String(k), x + 6, y + 18);
      c.strokeStyle = '#000'; c.strokeRect(x, y, w * cell, h * cell);
    });
    for (const n of names) delete window.shots[n], delete window.taken[n];
    window.shots[prefix + '_sheet'] = canvas.toDataURL('image/jpeg', 0.88);
  };
  window.time = (frames) => {
    const gl = g.renderer.getContext(), px = new Uint8Array(4), all = [];
    const done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let k = 0; k < 9; k++) { done(); const t = performance.now(); for (let i = 0; i < frames; i++) g.step(1 / 60); done(); all.push((performance.now() - t) / frames); }
    return +all.sort((a, b) => a - b)[4].toFixed(2);
  };
  go(0.5);
`;

/** In a page that is not the game (the pose lab, the stage): only a place to keep files and pictures. */
const LAB_HANDS = `
  window.shots = {};
  window.saves = {};
  window.taken = {};
  window.shot = async (name, canvas = document.querySelector('canvas')) => { window.shots[name] = window.taken[name] = canvas.toDataURL('image/jpeg', 0.9); };
  // Every shot so far whose name begins with \`prefix\`, as one picture of cells in order, each cropped to its middle \`crop\`.
  window.sheet = async (prefix, cols = 4, crop = 0.6) => {
    const names = Object.keys(window.taken).filter((n) => n.startsWith(prefix)).sort();
    if (!names.length) return;
    const pictures = await Promise.all(names.map((n) => new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.src = window.taken[n]; })));
    const [w, h] = [pictures[0].width * crop, pictures[0].height * crop];
    const cell = 420 / w;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * cell * Math.min(cols, names.length));
    canvas.height = Math.round(h * cell * Math.ceil(names.length / cols));
    const c = canvas.getContext('2d');
    pictures.forEach((p, k) => {
      const [x, y] = [(k % cols) * w * cell, Math.floor(k / cols) * h * cell];
      c.drawImage(p, (p.width - w) / 2, (p.height - h) / 2, w, h, x, y, w * cell, h * cell);
      c.fillStyle = '#fff'; c.font = '600 15px sans-serif'; c.fillText(names[k].slice(prefix.length) || String(k), x + 6, y + 18);
      c.strokeStyle = '#000'; c.strokeRect(x, y, w * cell, h * cell);
    });
    for (const n of names) delete window.shots[n], delete window.taken[n];
    window.shots[prefix + '_sheet'] = canvas.toDataURL('image/jpeg', 0.88);
  };
`;
const LAB_PAGE = /^\?(pose|stage|create|size|person)\b/.test(switches);

/** One of the hero's checks, in a browser of its own. */
async function check(base, what) {
  const [name, only = ''] = what.split(':');
  if (name !== 'verify' && name !== 'moves') throw new Error(`no check called "${name}"`);
  const page = await open(`${base}/?${name}=${encodeURIComponent(only)}${['armed', 'rawweights', 'oldposture'].filter((w) => switches.includes(w)).map((w) => `&${w}`).join('')}${['body=\\w+', 'gaitspeed=[\\w:.,]+', 'joins=\\w+'].map((k) => (switches.match(new RegExp(`[?&](${k})`)) ?? ['', ''])[1]).filter(Boolean).map((w) => `&${w}`).join('')}`);
  try {
    const at = `window.__${name.toUpperCase()}__`;
    for (let i = 0; i < 1200; i++) {
      const found = await page.evaluate(`return ${at}?.done ? { rows: ${at}.rows, failed: ${at}.failed } : null`);
      if (found) return { name, ...found };
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error(`the ${name} check did not finish in ten minutes\n${page.errors.join('\n')}`);
  } finally {
    await page.close();
  }
}
const wrong = (r) =>
  [
    r.depthCm > 2 && `${r.part} ${r.depthCm.toFixed(1)} cm inside (${r.into[r.part]}) at ${r.at.toFixed(2)} s`,
    r.throughShield > 2 && `tool ${r.throughShield.toFixed(1)} cm through the shield`,
    r.feetWide > 4 && `feet ${r.feetWide.toFixed(1)} cm wide`,
    r.toolJump > 8 && `tool turns ${r.toolJump.toFixed(0)}° in a frame${r.toolJumpAt !== undefined ? ` at ${r.toolJumpAt.toFixed(2)} s` : ''}`,
    r.handJump > 6 && `${r.handJumped ?? ''} hand jumps ${r.handJump.toFixed(1)} cm${r.handJumpAt !== undefined ? ` at ${r.handJumpAt.toFixed(2)} s` : ''}${r.handJumpDoing ? ` (${r.handJumpDoing})` : ''}`.trim(),
    ...Object.entries(r.joints).filter(([, d]) => d > 5).map(([n, d]) => `${n} ${d.toFixed(0)}° past its range`),
    ...r.missed.map((m) => `missed ${m}`),
    r.worldCm > 2 && `${r.worldPart} ${r.worldCm.toFixed(1)} cm at ${(r.worldAt ?? 0).toFixed(2)} s`,
    r.skinCrushed > 550 && `${r.skinCrushed} skin triangles crushed at ${(r.skinAt ?? 0).toFixed(2)} s`,
  ].filter(Boolean).join('; ');

// Two sessions can play at once: give the second another PLAY_PORT (each port keeps a cache of its own).
const playPort = Number(process.env.PLAY_PORT) || 5190;
// The game's own error reports (src/game/errorReport.ts) from these runs go apart from those of the owner's play.
process.env.REPORT_LOG = 'scratch/play-errors.log';
const server = await createServer({ cacheDir: playPort === 5190 ? 'node_modules/.vite-play' : `node_modules/.vite-play-${playPort}`, server: { host: '127.0.0.1', port: playPort, strictPort: true, hmr: false, ws: false, watch: null }, logLevel: 'error' });
let bad = false;
let page = null;
try {
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  for (const [name, value] of steps) {
    if (name === 'size') continue;
    if (name === 'check') {
      const first = await check(base, value);
      if (first.name === 'verify') {
        console.log(`${first.failed.length} of ${first.rows.length} scenarios have something wrong`);
        for (const r of first.rows) if (first.failed.includes(r.scenario)) console.log(`  ${r.scenario}: ${wrong(r)}`);
        bad ||= first.failed.length > 0;
        if (process.env.PLAY_ROWS) console.log(JSON.stringify(first.rows));
      } else console.table(first.rows.map((r) => ({ move: r.scenario, 'slide cm': +r.slide.toFixed(1), 'usual cm': +r.usual.toFixed(1), 'under cm': +r.under.toFixed(1), 'start m/s²': +r.start.toFixed(0), 'rate %': r.rate === null ? null : +r.rate.toFixed(1) })));
      if (twice) {
        const second = await check(base, value);
        const differ = first.rows.filter((r, i) => JSON.stringify(r) !== JSON.stringify(second.rows[i])).map((r) => r.scenario);
        console.log(differ.length ? `NOT THE SAME TWICE: ${differ.join(', ')}` : 'The same twice, to the last digit.');
        bad ||= differ.length > 0;
      }
      continue;
    }
    if (name === 'sounds') {
      const lab = await open(`${base}/?sounds`);
      try {
        for (let i = 0; i < 100 && !(await lab.evaluate('return !!window.__SOUNDS__')); i++) await new Promise((r) => setTimeout(r, 100));
        const words = JSON.stringify(value);
        const { rows, faults } = await lab.evaluate(`const rows = await __SOUNDS__.measure(${words}); return { rows, faults: rows.flatMap((n) => __SOUNDS__.wrong(n).map((w) => n.sound + ': ' + w)) }`);
        console.table(rows);
        console.log(faults.length ? faults.map((f) => `! ${f}`).join('\n') : 'No sound is broken.');
        bad ||= faults.length > 0;
        const folder = path.join('scratch', 'sounds');
        fs.mkdirSync(folder, { recursive: true });
        for (const [title, data] of await lab.evaluate(`return __SOUNDS__.wavs(${words})`)) fs.writeFileSync(path.join(folder, `${title.replace(/ /g, '_')}.wav`), Buffer.from(data, 'base64'));
        fs.writeFileSync(path.join(folder, 'picture.jpg'), Buffer.from((await lab.evaluate(`return __SOUNDS__.picture(${words})`)).split(',')[1], 'base64'));
        console.log(folder);
        if (lab.errors.length) throw new Error(lab.errors.join('\n'));
      } finally {
        await lab.close();
      }
      continue;
    }
    if (!page) {
      page = await open(LAB_PAGE ? `${base}/${switches}` : `${base}/${switches}&still`); // (nothing moves until it is told to)
      await page.evaluate(LAB_PAGE ? LAB_HANDS : HANDS);
    }
    if (name === 'screen') {
      // (shot= takes the 3D canvas only; this is the page, screens drawn in HTML over it included.)
      await page.evaluate('g.step(1 / 60);');
      const file = path.join('scratch', 'shots', `${value.replace(/[^\w-]/g, '_')}.jpg`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(await page.capture(), 'base64'));
      console.log(file);
      continue;
    }
    const numbers = value.split(',').map(Number);
    if (['at', 'look', 'wait', 'rain', 'time'].includes(name) && numbers.some(Number.isNaN)) throw new Error(`${name}=${value}: that wants numbers`);
    const [keys, long = '1'] = value.split(':');
    const say = await page.evaluate(
      {
        at: () => `g.teleport(${numbers[0]}, 0, ${numbers[1]}); go(0.5);`,
        look: () => `g.setCamera(${numbers.join(',')}); go(0.1);`,
        view: () => (value === 'off' ? 'window.view = null;' : `window.view = [${numbers.join(',')}];`),
        wait: () => `go(${numbers[0]});`,
        hold: () => `hold(${JSON.stringify(keys)}, ${Number(long)});`,
        rain: () => `g.weather.set(${numbers[0]}, true); go(0.1);`,
        time: () => `return time(${numbers[0]});`,
        run: () => fs.readFileSync(value, 'utf8'),
        shot: () => `await shot(${JSON.stringify(value)});`,
        sheet: () => `await sheet(${JSON.stringify(value)});`,
      }[name]()
    );
    const shots = await page.evaluate('const s = window.shots; window.shots = {}; return s;');
    for (const [title, data] of Object.entries(shots)) {
      const file = path.join('scratch', 'shots', `${title.replace(/[^\w-]/g, '_')}.jpg`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
      console.log(file);
    }
    for (const [file, text] of Object.entries(await page.evaluate('const s = window.saves; window.saves = {}; return s;'))) {
      const to = path.normalize(file);
      if (!/^(scratch|public\/assets\/hero\/(clips|moves)|public\/assets\/reference)\//.test(to)) throw new Error(`a run file may not save to ${file}`);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      // (Text that is a data address is kept as the bytes it holds: a film, a picture.)
      fs.writeFileSync(to, text.startsWith('data:') ? Buffer.from(text.slice(text.indexOf(',') + 1), 'base64') : text);
      console.log(to);
    }
    if (name === 'time') console.log(`${say} ms a frame`);
    else if (say !== undefined) console.log(typeof say === 'string' ? say : JSON.stringify(say, null, 1));
  }
  if (page?.errors.length) {
    bad = true;
    console.log(`\nErrors in the page:\n  ${[...new Set(page.errors)].map((e) => e.slice(0, 500)).join('\n  ')}`);
  }
} catch (error) {
  bad = true;
  console.error(error.message);
  if (page?.errors.length) console.error(`Errors in the page:\n  ${[...new Set(page.errors)].map((e) => e.slice(0, 500)).join('\n  ')}`);
} finally {
  await page?.close();
  await server.close();
}
process.exit(bad ? 1 : 0);
