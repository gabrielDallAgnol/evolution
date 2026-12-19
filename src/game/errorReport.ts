/// <reference types="vite/client" />
/**
 * The game reports its own errors and freezes, while it is being developed (`npm run dev`), to a file an agent
 * can read: `scratch/browser-errors.log`, one JSON line each (written by the `report` plugin in vite.config.ts).
 * It works in any browser, with no extension and nobody watching. In a built game it does nothing.
 *
 * - **Errors**: anything thrown and not caught, a promise that fails with no one to hear it, and console.error
 *   (three.js reports a shader that does not compile there). The same message is sent once a minute at most.
 * - **Freezes**: a watchdog in a worker, which runs on when the page's own thread is stuck, hears a beat from
 *   every frame. Past FROZEN_MS with no beat, and the page not hidden, it reports a freeze with the last beat's
 *   state; when the beats come back it says how long the freeze lasted. A freeze with no error before it is a
 *   loop that does not end; with an error before it, the error stopped the game.
 * - **Slow frames**: a frame of over SLOW_MS (that is not a hidden tab coming back) is reported with the state.
 * - **Frame times**: every FRAMES_EVERY_MS while the page is seen, the middle, the 90th in a hundred and the longest
 *   frame of that time, and how many took over 50 ms: how smooth play is on a device no one can measure from here
 *   (a phone). The state then says what the frame drew (docs/playing-on-a-phone.md).
 *
 * Each report carries what the game says it is doing (`setReportState`): the task and its phase, where the hero
 * is, what he holds and carries. See docs/error-reports.md.
 */
// (Also in the build `npm run phone` makes, with `--mode phone`: the phone's errors come to the Mac too.)
const ON = (import.meta.env.DEV || import.meta.env.MODE === 'phone') && typeof window !== 'undefined' && typeof Worker !== 'undefined';
const FROZEN_MS = 3000;
const SLOW_MS = 400;
const SAME_AGAIN_MS = 60_000;
const FRAMES_EVERY_MS = 10_000;

type State = Record<string, unknown>;
let stateOf: () => State = () => ({});
const sentAt = new Map<string, number>();
const page = typeof location !== 'undefined' ? `${location.pathname}${location.search}` : '';
const browser = typeof navigator !== 'undefined' ? (/Version\/[\d.]+.*Safari/.test(navigator.userAgent) ? 'Safari' : /Chrome\//.test(navigator.userAgent) ? 'Chrome' : /Firefox\//.test(navigator.userAgent) ? 'Firefox' : navigator.userAgent) : '';

function state(): State {
  try {
    return stateOf();
  } catch (e) {
    return { stateFailed: String(e) };
  }
}

function send(kind: string, detail: Record<string, unknown>, key = ''): void {
  if (!ON) return;
  const id = `${kind}:${key}`;
  const now = Date.now();
  if (key && now - (sentAt.get(id) ?? -Infinity) < SAME_AGAIN_MS) return;
  sentAt.set(id, now);
  const body = JSON.stringify({ at: new Date().toISOString(), kind, page, browser, ...detail, state: state() });
  // sendBeacon survives the page being closed or reloaded right after.
  if (!navigator.sendBeacon?.('/__report', body)) void fetch('/__report', { method: 'POST', body, keepalive: true }).catch(() => {});
}

/** Report something that went wrong, from code that caught it but wants it seen. */
export function reportError(where: string, error: unknown): void {
  const e = error as { message?: string; stack?: string } | undefined;
  send('error', { where, message: e?.message ?? String(error), stack: e?.stack }, `${where}:${e?.message ?? String(error)}`);
}

/**
 * A use that did not come off in play (a log not taken), with the game's numbers for why: the checks cannot always
 * play as the owner does, and this brings the case that failed to whoever looks (docs/baked-uses.md).
 */
export function reportMiss(what: string, detail: Record<string, unknown>): void {
  send('use missed', { what, ...detail });
}

/** Something measured in the owner's own browser that whoever reads the log should have (what each part of a frame costs). */
export function reportMeasure(what: string, detail: Record<string, unknown>): void {
  send('measure', { what, ...detail });
}

/** What the game is doing now, for every report. Called only when a report is sent. */
export function setReportState(fn: () => State): void {
  stateOf = fn;
}

let worker: Worker | null = null;
let lastBeat = 0;
let lastState = 0;
let gaps: number[] = [];
let gapsFrom = 0;

/** Call once a frame from the game's loop. */
export function beat(): void {
  if (!ON) return;
  const now = performance.now();
  const gap = now - lastBeat;
  if (lastBeat && gap > SLOW_MS && gap < FROZEN_MS && document.visibilityState === 'visible') send('slow frame', { ms: Math.round(gap) }, 'slow');
  if (lastBeat && gap < FROZEN_MS) gaps.push(gap);
  if (!gapsFrom || !lastBeat) gapsFrom = now;
  if (now - gapsFrom > FRAMES_EVERY_MS && gaps.length > 10) {
    const sorted = [...gaps].sort((a, b) => a - b);
    const at = (q: number) => +sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))].toFixed(1);
    send('frames', { frames: gaps.length, perSecond: +((gaps.length * 1000) / (now - gapsFrom)).toFixed(1), middleMs: at(0.5), p90Ms: at(0.9), longestMs: at(1), over50ms: gaps.filter((g) => g > 50).length });
    gaps = [];
    gapsFrom = now;
  }
  lastBeat = now;
  // The state is copied for the watchdog four times a second: a frozen page cannot answer it.
  let snapshot: State | undefined;
  if (now - lastState > 250) {
    lastState = now;
    snapshot = state();
  }
  worker?.postMessage({ beat: Date.now(), state: snapshot });
}

const WATCHDOG = `
let last = 0, state = {}, hidden = false, frozen = 0, page = '', browser = '', to = '';
onmessage = (m) => {
  const d = m.data;
  if (d.page !== undefined) { page = d.page; browser = d.browser; to = d.to; return; }
  if (d.hidden !== undefined) { hidden = d.hidden; last = Date.now(); return; }
  if (d.state) state = d.state;
  if (frozen) {
    const ms = Date.now() - frozen;
    post({ kind: 'freeze over', ms, state });
    frozen = 0;
  }
  last = d.beat;
};
// (A worker made from a blob has no address of its own to go from: the page's is given.)
const post = (r) => fetch(to, { method: 'POST', body: JSON.stringify({ at: new Date().toISOString(), page, browser, ...r }) }).catch(() => {});
setInterval(() => {
  if (!last || hidden || frozen) return;
  const ms = Date.now() - last;
  if (ms > ${FROZEN_MS}) { frozen = last; post({ kind: 'freeze', ms, note: 'no frame for this long, page visible: the last state the game gave is below', state }); }
}, 500);
`;

if (ON) {
  window.addEventListener('error', (e) => send('error', { message: e.message, source: `${e.filename}:${e.lineno}:${e.colno}`, stack: (e.error as Error | undefined)?.stack }, e.message));
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as { message?: string; stack?: string } | undefined;
    send('unhandled promise', { message: r?.message ?? String(e.reason), stack: r?.stack }, r?.message ?? String(e.reason));
  });
  const consoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    consoleError(...args);
    const message = args.map((a) => (a instanceof Error ? a.message : typeof a === 'string' ? a : (() => { try { return JSON.stringify(a); } catch { return String(a); } })())).join(' ').slice(0, 2000);
    send('console.error', { message, stack: args.find((a): a is Error => a instanceof Error)?.stack }, message.slice(0, 200));
  };
  try {
    worker = new Worker(URL.createObjectURL(new Blob([WATCHDOG], { type: 'text/javascript' })));
    worker.postMessage({ page, browser, to: `${location.origin}/__report` });
    document.addEventListener('visibilitychange', () => {
      worker?.postMessage({ hidden: document.visibilityState !== 'visible' });
      lastBeat = 0; // a hidden tab coming back is not a slow frame
    });
  } catch {
    worker = null;
  }
  send('loaded', {});
}
