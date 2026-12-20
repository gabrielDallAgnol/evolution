/**
 * A report of how the game runs on this device, as text to copy and send (docs/playing-on-a-phone.md).
 *
 * The pause screen has a "Copy report" button; `__PERF__.text()` gives the same from the console. It holds the
 * device and its graphics chip, how long loading took, frame times in windows of 10 s (frames a second, the middle,
 * the 90th in a hundred, the longest), every frame over 100 ms with what the game was doing and how many shaders
 * were made during it (a stall from making shaders shows as `+N shaders`), and errors. Kept in memory only.
 */
import type * as THREE from 'three';
import { reportMeasure } from './errorReport';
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

  /** What each part of the scene cost, as measured here (`measureParts`), newest last. */
  private parts: string[] = [];

  /**
   * What each part of the scene costs this device, where he stands and looks now: a frame is drawn a few times
   * whole, then with each part hidden, the graphics chip made to finish each before the clock is read. A Mac's chip
   * is not a phone's, so this is run on the phone itself (the pause screen's "Measure parts"). `draw` draws one
   * frame as play does. Takes some seconds; `say` is told how far it is. The lines go into the report's text.
   */
  async measureParts(draw: () => void, say: (text: string) => void = () => {}): Promise<string[]> {
    const scene = this.scene;
    if (!scene || this.measuring) return this.parts;
    this.measuring = true;
    const renderer = this.renderer;
    const gl = renderer.getContext();
    const px = new Uint8Array(4);
    const pause = () => new Promise((r) => setTimeout(r, 0));
    /** The middle of a few frames: all of it, and the part before the chip is waited for (the processor's). */
    const cost = (n = 9) => {
      const all: number[] = [];
      const hand: number[] = [];
      for (let i = 0; i < n; i++) {
        const a = performance.now();
        draw();
        const b = performance.now();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        all.push(performance.now() - a);
        hand.push(b - a);
      }
      const mid = (v: number[]) => [...v].sort((x, y) => x - y)[n >> 1];
      return { all: mid(all), hand: mid(hand) };
    };
    // The parts: what the level holds, by name (the five songbirds as one), the forest's own three, and the rest.
    const groups = new Map<string, THREE.Object3D[]>();
    const add = (name: string, o: THREE.Object3D) => groups.set(name, [...(groups.get(name) ?? []), o]);
    const level = scene.children.find((o) => o.name === 'Level');
    for (const o of [...(level?.children ?? []), ...scene.children.filter((c) => c !== level && !(c as THREE.Light).isLight)]) {
      if (!o.visible) continue;
      if (o.name === 'Forest') for (const c of o.children) c.visible && add(c.name.startsWith('Forest_') ? c.name : 'Forest (trees)', c);
      else add(o.name || 'unnamed', o);
    }
    const sun = scene.children.find((o) => (o as THREE.DirectionalLight).isDirectionalLight && o.castShadow);
    try {
      cost(4);
      await pause();
      const whole = cost(15);
      const rows: Array<{ name: string; all: number; hand: number }> = [];
      // (The whole frame is timed again between each two parts and a part set against the two beside it: a frame's
      // time drifts by more than most parts cost, as the chip warms or another program works.)
      let before = whole;
      const without = async (name: string, hide: () => void, show: () => void) => {
        say(`Measuring ${name}…`);
        await pause();
        hide();
        let c = before;
        try {
          cost(2);
          c = cost();
        } finally {
          show();
        }
        cost(2);
        const after = cost(7);
        rows.push({ name, all: (before.all + after.all) / 2 - c.all, hand: (before.hand + after.hand) / 2 - c.hand });
        before = after;
      };
      for (const [name, list] of groups) await without(name, () => list.forEach((o) => (o.visible = false)), () => list.forEach((o) => (o.visible = true)));
      if (sun) await without('shadows', () => (sun.castShadow = false), () => (sun.castShadow = true));
      // Half the pixels: what it saves is the work done for each point of the picture.
      const ratio = renderer.getPixelRatio();
      await without('half the pixels', () => renderer.setPixelRatio(ratio * Math.SQRT1_2), () => renderer.setPixelRatio(ratio));
      const again = before;
      rows.sort((a, b) => b.all - a.all);
      const s = this.status();
      const r = renderer.info.render;
      const one = (v: number) => v.toFixed(1).padStart(6);
      this.parts.push(
        `at ${this.seconds()} s, ${s.screen}, ${renderer.domElement.width}x${renderer.domElement.height}: a frame ${whole.all.toFixed(1)} ms to draw (the processor handing it over ${whole.hand.toFixed(1)}); again at the end ${again.all.toFixed(1)}; ${r.calls} draws, ${r.triangles} triangles`,
        '  saved by hiding it: ms in all, of them the processor\'s, share, part (under the difference between the two whole frames, not to be trusted)',
        ...rows.filter((x) => Math.abs(x.all) >= 0.3).map((x) => `  ${one(x.all)} ${one(x.hand)}  ${String(Math.round((x.all / whole.all) * 100)).padStart(3)}%  ${x.name}`),
      );
      if (this.parts.length > 120) this.parts.splice(0, this.parts.length - 120);
    } finally {
      this.measuring = false;
    }
    return this.parts;
  }
  private measuring = false;

  text(): string {
    const load = (window as unknown as { __LOAD__?: { marks: Record<string, number>; files: number; megabytes: number; twice: string[] } }).__LOAD__;
    const lines = [
      `THE SPIRE PERFORMANCE REPORT  ${new Date().toISOString()}  ${location.host}${location.pathname}${location.search}  build ${__BUILD__}${navigator.serviceWorker?.controller ? ' (kept on this device)' : ''}`,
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
      'what each part costs (the pause screen\'s "Measure parts"):',
      ...(this.parts.length ? this.parts : ['not measured']),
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
export function addReportButton(pauseScreen: HTMLElement, report: PerfReport, draw?: () => void): void {
  const button = document.createElement('button');
  button.id = 'perf-copy';
  button.textContent = 'Copy report';
  const box = document.createElement('textarea');
  box.id = 'perf-text';
  box.readOnly = true;
  box.classList.add('hidden');
  // "Measure parts": what each part of the scene costs this device, here (measureParts). Its lines join the report.
  const measure = document.createElement('button');
  measure.id = 'perf-measure';
  measure.textContent = 'Measure parts';
  pauseScreen.append(button, ...(draw ? [measure] : []), box);
  measure.addEventListener('click', async () => {
    if (!draw) return;
    const lines = await report.measureParts(draw, (text) => (measure.textContent = text));
    measure.textContent = 'Measured: now copy the report';
    box.value = lines.join('\n');
    box.classList.remove('hidden');
    reportMeasure('parts', { lines });
  });
  // (The pause screen resumes the game on a click: these must not.)
  for (const el of [button, measure, box]) {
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
