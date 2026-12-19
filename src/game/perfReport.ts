/**
 * A report of how the game runs on this device, as text to copy and send (docs/playing-on-a-phone.md).
 *
 * The pause screen has a "Copy report" button; `__PERF__.text()` gives the same from the console. It holds the
 * device and its graphics chip, how long loading took, frame times in windows of 10 s (frames a second, the middle,
 * the 90th in a hundred, the longest), every frame over 100 ms with what the game was doing and how many shaders
 * were made during it (a stall from making shaders shows as `+N shaders`), and errors. Kept in memory only.
 */
import type * as THREE from 'three';
import { QUALITY } from './quality';

const WINDOW_MS = 10_000;

/** Things worth knowing that are not frames: how long the browser took to start its sound, and the like. */
const notes: string[] = [];
const started = performance.now();
export function perfNote(text: string): void {
  if (notes.length < 30) notes.push(`${((performance.now() - started) / 1000).toFixed(1)} s  ${text}`);
}

const LONG_MS = 100;
const KEEP_WINDOWS = 60;
const KEEP_LONG = 60;
const KEEP_ERRORS = 20;

interface Window {
  at: number;
  frames: number;
  perSecond: number;
  middle: number;
  /** The middle frame's own work on the processor, in ms; the rest of a frame is the graphics chip, or waiting. */
  work: number;
  p90: number;
  longest: number;
  over50: number;
  drawCalls: number;
  triangles: number;
  pixels: string;
  sharpness: number;
  screen: string;
}

export class PerfReport {
  private readonly start = performance.now();
  private gaps: number[] = [];
  private work: number[] = [];
  private from = 0;
  private windows: Window[] = [];
  private long: string[] = [];
  private errors: string[] = [];
  private shaders = 0;
  private gpu = '';
  /** See-through, two-sided materials drawn in two passes, found in the scene: each is looked up twice a frame. */
  private twoPass = new Set<string>();
  private scene: THREE.Object3D | null = null;

  /** The scene to look through every 10 s for materials drawn in two passes. */
  watch(scene: THREE.Object3D): void {
    this.scene = scene;
  }

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    /** What the game is doing; given a long frame's start and end (performance.now), also what was done in it. */
    private readonly status: (from?: number, to?: number) => { screen: string; sharpness: number; doing: string },
  ) {
    try {
      const gl = renderer.getContext();
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      this.gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    } catch {
      this.gpu = '?';
    }
    window.addEventListener('error', (e) => this.error(`${e.message} at ${e.filename?.split('/').pop()}:${e.lineno}`));
    window.addEventListener('unhandledrejection', (e) => this.error(`promise: ${(e.reason as Error)?.message ?? String(e.reason)}`));
  }

  private seconds = (now = performance.now()) => ((now - this.start) / 1000).toFixed(1);

  error(message: string): void {
    if (this.errors.length < KEEP_ERRORS) this.errors.push(`${this.seconds()} s  ${message.slice(0, 300)}`);
  }

  /** Once a frame, with how long since the last one (a hidden tab coming back is left out by the caller). */
  /** `work` is the game's own work in this frame, `draw` the part of it spent handing the picture over. */
  frame(took: number, work = 0, draw = 0): void {
    const now = performance.now();
    const shadersNow = this.renderer.info.programs?.length ?? 0;
    const made = shadersNow - this.shaders;
    this.shaders = shadersNow;
    if (took > LONG_MS && this.long.length < KEEP_LONG) {
      const s = this.status(now - took, now);
      // (What the game's own work does not account for is the browser's: an event, its sound, collecting rubbish, the driver.)
      this.long.push(`${this.seconds(now)} s  ${Math.round(took)} ms  ${s.screen}${made > 0 ? `  +${made} shaders` : ''}${s.doing ? `  ${s.doing}` : ''}  [game ${Math.round(work)} ms, of it drawing ${Math.round(draw)}]`);
    }
    this.gaps.push(took);
    this.work.push(work);
    if (!this.from) this.from = now;
    if (now - this.from >= WINDOW_MS) {
      const sorted = [...this.gaps].sort((a, b) => a - b);
      const q = (p: number) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]);
      const r = this.renderer.info.render;
      const s = this.status();
      const workSorted = [...this.work].sort((a, b) => a - b);
      this.windows.push({
        work: Math.round(workSorted[Math.floor(workSorted.length / 2)] ?? 0),
        at: Math.round((now - this.start) / 1000),
        frames: sorted.length,
        perSecond: Math.round((sorted.length * 1000) / (now - this.from)),
        middle: q(0.5),
        p90: q(0.9),
        longest: q(1),
        over50: sorted.filter((g) => g > 50).length,
        drawCalls: r.calls,
        triangles: r.triangles,
        pixels: `${this.renderer.domElement.width}x${this.renderer.domElement.height}`,
        sharpness: s.sharpness,
        screen: s.screen,
      });
      if (this.windows.length > KEEP_WINDOWS) this.windows.shift();
      this.scene?.traverse((o) => {
        const ms = (o as THREE.Mesh).material;
        for (const m of Array.isArray(ms) ? ms : ms ? [ms] : []) {
          if (m.transparent && m.side === 2 && !m.forceSinglePass && this.twoPass.size < 20) {
            let p: THREE.Object3D | null = o;
            const path: string[] = [];
            while (p && path.length < 3) {
              if (p.name) path.unshift(p.name);
              p = p.parent;
            }
            this.twoPass.add(`${m.type} ${m.name || ''} in ${path.join('/') || o.type}`.replace('  ', ' '));
          }
        }
      });
      this.gaps = [];
      this.work = [];
      this.from = now;
    }
  }

  text(): string {
    const load = (window as unknown as { __LOAD__?: { marks: Record<string, number>; files: number; megabytes: number; twice: string[] } }).__LOAD__;
    const lines = [
      `THE SPIRE PERFORMANCE REPORT  ${new Date().toISOString()}  ${location.host}${location.pathname}${location.search}`,
      `device: ${navigator.userAgent}`,
      `screen ${screen.width}x${screen.height}, window ${innerWidth}x${innerHeight}, pixel ratio ${devicePixelRatio}, cores ${navigator.hardwareConcurrency ?? '?'}`,
      `graphics: ${this.gpu}; shaders made ${this.shaders}; quality ${QUALITY.name} (?quality=high or low to choose)`,
      load
        ? `loading: ready at ${(load.marks.shaders / 1000).toFixed(1)} s (code ${(load.marks.script / 1000).toFixed(1)}, woods ${(load.marks.woods / 1000).toFixed(1)}, hero ${(load.marks.hero / 1000).toFixed(1)}, files ${(load.marks.files / 1000).toFixed(1)}); ${load.files} files, ${load.megabytes} MB${load.twice.length ? `; twice: ${load.twice.join(', ')}` : ''}`
        : 'loading: not finished',
      '',
      'every 10 s: at  fps  middle/p90/longest ms  processor ms (middle)  frames>50ms  draws  triangles  pixels  sharpness  screen',
      ...this.windows.map((w) => `${String(w.at).padStart(5)} s  ${String(w.perSecond).padStart(3)}  ${w.middle}/${w.p90}/${w.longest}  cpu ${w.work}  ${w.over50}  ${w.drawCalls}  ${w.triangles}  ${w.pixels}  ${w.sharpness}  ${w.screen}`),
      '',
      `frames over ${LONG_MS} ms (${this.long.length}${this.long.length >= KEEP_LONG ? ', first ones only' : ''}):`,
      ...(this.long.length ? this.long : ['none']),
      '',
      `see-through two-sided materials drawn in two passes (set forceSinglePass): ${this.twoPass.size ? [...this.twoPass].join('; ') : 'none'}`,
      '',
      'notes:',
      ...(notes.length ? notes : ['none']),
      '',
      'errors:',
      ...(this.errors.length ? this.errors : ['none']),
    ];
    return lines.join('\n');
  }
}

/** The pause screen's button: copies the report, and shows it to select by hand where copying is refused. */
export function addReportButton(pauseScreen: HTMLElement, report: PerfReport): void {
  const button = document.createElement('button');
  button.id = 'perf-copy';
  button.textContent = 'Copy report';
  const box = document.createElement('textarea');
  box.id = 'perf-text';
  box.readOnly = true;
  box.classList.add('hidden');
  pauseScreen.append(button, box);
  // (The pause screen resumes the game on a click: these must not.)
  for (const el of [button, box]) {
    el.addEventListener('click', (e) => e.stopPropagation());
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
  }
  button.addEventListener('click', async () => {
    const text = report.text();
    box.value = text;
    box.classList.remove('hidden');
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied: paste it to Claude';
    } catch {
      box.focus();
      box.select();
      button.textContent = 'Select the text below and copy it';
    }
  });
}
