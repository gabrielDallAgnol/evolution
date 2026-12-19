/**
 * Sounds made the way they come about, as plain lists of numbers: water is bubbles, each a short note that rises; wood rings at
 * several pitches that do not belong together; grass and gravel are many small rustles over a soft thud.
 * A burst of filtered noise is none of these, and is heard as static (see docs/sounds.md).
 *
 * Every sound is made in a few versions, so that no two steps are the same. A real recording can
 * take the place of any of them in audio.ts.
 */

export const RATE = 44100;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Even over octaves, as ears hear pitches. */
const pitch = (a: number, b: number) => a * (b / a) ** Math.random();

class Clip {
  readonly x: Float32Array;

  /** `round`: what runs past the end comes in again at the beginning, for a sound that goes on and on. */
  constructor(seconds: number, private readonly round = false) {
    this.x = new Float32Array(Math.ceil(seconds * RATE));
  }

  private add(at: number, v: number): void {
    if (this.round) this.x[at % this.x.length] += v;
    else if (at < this.x.length) this.x[at] += v;
  }

  /** Something struck that sounds at one pitch and dies away. `rise`: how much higher it is by the time it has. */
  ring(at: number, f: number, fades: number, loud: number, rise = 0, soft = 0.0015): this {
    const first = Math.round(at * RATE);
    const n = Math.round(Math.min(fades * 7, 1.2) * RATE);
    let phase = Math.random() * 0.5;
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      phase += (2 * Math.PI * f * (1 + rise * Math.min(1, t / (fades * 3)))) / RATE;
      this.add(first + i, loud * Math.sin(phase) * Math.exp(-t / fades) * Math.min(1, t / soft));
    }
    return this;
  }

  /** Bubbles closing: small ones are high, short and quiet. */
  bubbles(from: number, to: number, count: number, low: number, high: number, loud: number): this {
    for (let i = 0; i < count; i++) {
      const f = pitch(low, high);
      // Most come at once, and the last straggle.
      const at = from + (to - from) * Math.random() ** 1.7;
      this.ring(at, f, 0.004 + 9 / f, loud * rand(0.25, 1) * (low / f) ** 0.55, rand(0.08, 0.5), 0.002);
    }
    return this;
  }

  /**
   * Air or rubbing: noise between two pitches, which may move, under a shape over time (`u` runs 0..1).
   * Its edges are gentle, so it has a body and not a hiss.
   */
  rush(at: number, seconds: number, low: (u: number) => number, high: (u: number) => number, loud: number, shape: (u: number) => number): this {
    const first = Math.round(at * RATE);
    const n = Math.round(seconds * RATE);
    let [a, b, c, d] = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const kh = 1 - Math.exp((-2 * Math.PI * high(u)) / RATE);
      const kl = 1 - Math.exp((-2 * Math.PI * low(u)) / RATE);
      a += kh * (Math.random() * 2 - 1 - a);
      b += kh * (a - b);
      c += kl * (b - c);
      d += kl * (b - c - d);
      // (The narrower the band, the less is left of the noise: made up for.)
      this.add(first + i, loud * (b - c - d) * shape(u) * Math.sqrt(RATE / (high(u) * 5)));
    }
    return this;
  }

  /** A soft blow: noise with the top taken off, that dies away. */
  thud(at: number, top: number, fades: number, loud: number, soft = 0.003): this {
    return this.rush(at, fades * 6, () => 35, () => top, loud, (u) => Math.exp(-u * 6) * Math.min(1, (u * fades * 6) / soft));
  }

  /** Many small scrapes: grass, grit, splinters. */
  grains(from: number, to: number, count: number, low: number, high: number, loud: number, fades = 0.004): this {
    for (let i = 0; i < count; i++) {
      // Thickest in the middle.
      const at = from + (to - from) * ((Math.random() + Math.random()) / 2);
      const f = pitch(low, high);
      this.rush(at, fades * 6, () => f * 0.6, () => f * 1.5, loud * rand(0.2, 1), (u) => Math.exp(-u * 6) * Math.min(1, u * 14));
    }
    return this;
  }

  /** As loud as it can be without breaking, with a soft end. */
  done(): Float32Array {
    const most = this.x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
    const n = this.x.length;
    const tail = this.round ? 0 : Math.round(0.01 * RATE);
    for (let i = 0; i < n; i++) this.x[i] *= (0.9 / most) * (n - i < tail ? (n - i) / tail : 1);
    return this.x;
  }
}

const bell = (u: number) => Math.sin(Math.PI * u ** 0.8) ** 2;
/** Wood struck: pitches that do not belong together, the higher the shorter. */
const wood = (c: Clip, at: number, pitches: number[], fades: number, loud: number) => {
  const shift = rand(0.93, 1.07);
  pitches.forEach((f, i) => c.ring(at, f * shift * rand(0.985, 1.015), fades / (1 + i * 0.75), (loud * rand(0.75, 1)) / (1 + i * 0.45)));
  return c;
};

export const FOLEY = {
  // ----- Feet -----
  // (A sole is soft and the ground gives: the weight is a low, slow press with no edge to it, and what is heard
  // is the grass or the grit under it. Two hard low thuds, heel then toe, sounded like knocking on a door.)
  stepGrass: () =>
    new Clip(0.3)
      .thud(0, 140, 0.035, 0.4, 0.02)
      .rush(0.01, 0.16, () => 500, () => 1300, 0.36, (u) => Math.sin(Math.PI * Math.min(1, u * 1.4)) ** 2 * (1 - u))
      .grains(0.02, 0.17, 14, 600, 1800, 0.12, 0.006),
  stepPath: () =>
    new Clip(0.26)
      .thud(0, 170, 0.03, 0.45, 0.016)
      .grains(0.01, 0.13, 26, 600, 2000, 0.3, 0.005)
      .rush(0.01, 0.08, () => 1100, () => 2400, 0.12, (u) => Math.exp(-u * 4)),
  stepWood: () => wood(new Clip(0.3).thud(0, 420, 0.014, 0.6), 0, [132, 291, 474, 810], 0.05, 0.5),
  stepStone: () => new Clip(0.2).thud(0, 500, 0.01, 0.8).grains(0, 0.08, 14, 1400, 4200, 0.35, 0.003),
  /** A foot put into shallow water, the splash, and drops falling back. */
  stepWater: () =>
    new Clip(0.62)
      .rush(0, 0.18, () => 250, (u) => 1600 - 900 * u, 0.5, (u) => Math.exp(-u * 3) * Math.min(1, u * 20))
      .bubbles(0.01, 0.22, 18, 300, 1200, 0.3)
      .bubbles(0.1, 0.46, 7, 900, 2000, 0.08),
  /** A leg pushing through deeper water: lower, longer, and hardly a splash. */
  wade: () =>
    new Clip(0.85)
      .rush(0, 0.6, () => 90, (u) => 420 + 380 * bell(u), 0.5, bell)
      .bubbles(0.06, 0.5, 24, 210, 900, 0.36)
      .bubbles(0.25, 0.7, 8, 900, 2400, 0.12),
  /** Soaked ground giving way under a sole. */
  squelch: () => new Clip(0.26).thud(0, 520, 0.02, 0.35, 0.008).bubbles(0.01, 0.13, 9, 300, 1100, 0.4),
  skid: () => new Clip(0.42).rush(0, 0.34, () => 220, (u) => 1500 - 700 * u, 0.45, (u) => bell(u ** 0.6)).grains(0, 0.32, 46, 800, 3000, 0.36, 0.006),
  roll: () => new Clip(0.6).thud(0.02, 230, 0.04, 1).thud(0.24, 190, 0.05, 0.9).grains(0, 0.48, 40, 600, 2400, 0.26, 0.007),

  // ----- Swings -----
  swingHand: () => new Clip(0.26).rush(0, 0.24, (u) => 160 + 180 * bell(u), (u) => 420 + 850 * bell(u), 1, bell),
  swingTool: () => new Clip(0.4).rush(0, 0.36, (u) => 110 + 170 * bell(u), (u) => 320 + 900 * bell(u), 1, bell),

  // ----- Blows -----
  /** Knuckles on a trunk: flesh, and the wood behind it. */
  fistWood: () => wood(new Clip(0.4).thud(0, 900, 0.011, 1.1, 0.001), 0.001, [124, 262, 417, 655, 980], 0.05, 0.55).grains(0.004, 0.09, 9, 1600, 4200, 0.16, 0.004),
  axeWood: () => wood(new Clip(0.6).rush(0, 0.05, () => 700, () => 4800, 1.1, (u) => Math.exp(-u * 7)).thud(0, 420, 0.025, 1), 0.001, [148, 327, 612, 1043, 1718], 0.075, 0.6).grains(0.02, 0.26, 22, 1300, 4600, 0.24, 0.005),
  hammerWood: () => wood(new Clip(0.35).rush(0, 0.025, () => 900, () => 5200, 0.7, (u) => Math.exp(-u * 7)), 0.0005, [276, 634, 1195, 2080], 0.045, 0.7),
  /** A blow on something soft and alive. */
  blow: () => new Clip(0.34).thud(0, 330, 0.034, 1.3, 0.001).rush(0, 0.05, () => 500, () => 2300, 0.7, (u) => Math.exp(-u * 6)).ring(0, 96, 0.045, 0.5, -0.35),
  /** On a slime: a slap, and it wobbles. */
  blowWet: () => new Clip(0.5).rush(0, 0.05, () => 350, () => 1900, 0.8, (u) => Math.exp(-u * 6)).thud(0, 300, 0.03, 0.8, 0.001).bubbles(0.015, 0.2, 10, 240, 900, 0.45).ring(0.03, 170, 0.07, 0.35, 0.5),
  crack: () => {
    const c = new Clip(0.8);
    for (let i = 0, at = 0; i < 7; i++, at += rand(0.02, 0.1)) {
      wood(c, at, [rand(380, 700), rand(900, 1500), rand(1800, 2900)], 0.02, rand(0.3, 0.8));
      c.rush(at, 0.02, () => 900, () => 5000, rand(0.4, 1), (u) => Math.exp(-u * 6));
    }
    return c.grains(0, 0.6, 30, 900, 3800, 0.25);
  },
  pick: () => new Clip(0.5).rush(0, 0.02, () => 1500, () => 7000, 0.6, (u) => Math.exp(-u * 6)).ring(0, rand(1350, 1500), 0.05, 0.4).ring(0, rand(2350, 2600), 0.035, 0.3).ring(0, rand(3900, 4300), 0.02, 0.2).grains(0.01, 0.15, 14, 1500, 4500, 0.25),

  // ----- Going on and on -----
  /** A stream over stones. */
  stream: () => {
    // A low, steady babble, with the odd bright drop. (It was 620 bright plinks up to 2 kHz, all near as loud:
    // a stream of sharp peaks. Now the body is the water's rush, most bubbles are low and quiet, and they swell in.)
    const c = new Clip(7, true);
    for (let i = 0; i < 380; i++) {
      const f = pitch(180, 1100);
      c.ring(rand(0, 7), f, 0.01 + 14 / f, rand(0.05, 1) ** 2.2 * (180 / f) ** 0.7, rand(0.05, 0.35), 0.012);
    }
    for (let i = 0; i < 14; i++) c.ring(rand(0, 7), pitch(1200, 1900), 0.02, rand(0.05, 0.12), 0.3, 0.008);
    // The rush swells and settles slowly, as water does over stones.
    return c.rush(0, 7, () => 120, () => 650, 0.5, (u) => 0.75 + 0.25 * Math.sin(u * Math.PI * 2 * 3) * Math.sin(u * Math.PI * 2 * 5 + 1));
  },
  /** Drops on leaves and ground close by. */
  patter: () => {
    const c = new Clip(6, true);
    for (let i = 0; i < 900; i++) {
      const f = pitch(900, 4200);
      c.rush(rand(0, 6), 0.014, () => f * 0.6, () => f * 1.5, rand(0.05, 1) ** 2, (u) => Math.exp(-u * 6) * Math.min(1, u * 10));
    }
    return c;
  },
  /** The falls, heard from the top: a deep roar where the water lands far below, and the near water churning over the lip. */
  falls: () => {
    const c = new Clip(8, true);
    // (The swells are whole numbers of turns in the 8 seconds, so that the loop has no seam.)
    const swell = (u: number) => 0.8 + 0.12 * Math.sin(u * Math.PI * 2 * 3) + 0.08 * Math.sin(u * Math.PI * 2 * 7 + 1);
    c.rush(0, 8, () => 40, () => 420, 0.55, swell);
    c.rush(0, 8, () => 260, () => 1300, 0.12, (u) => swell(u + 0.3));
    for (let i = 0; i < 700; i++) {
      const f = pitch(140, 900);
      c.ring(rand(0, 8), f, 0.01 + 14 / f, rand(0.1, 1) * (140 / f) ** 0.6 * 0.6, rand(0.05, 0.4), 0.004);
    }
    return c;
  },
  /** The village's church bell, heard from the cliff: a struck bell's partials (hum, prime, tierce, quint, nominal), the high ones gone first. */
  bell: () => {
    const c = new Clip(9);
    for (let k = 0; k < 3; k++) {
      const at = k * 2.6;
      const f = 392 * rand(0.997, 1.003);
      for (const [ratio, loud, fades] of [[0.5, 0.5, 2.6], [1, 0.8, 1.9], [1.19, 0.5, 1.3], [1.5, 0.3, 1.0], [2, 0.35, 0.8], [2.51, 0.15, 0.5]]) {
        c.ring(at, f * ratio, fades, loud * (1 - 0.15 * k), 0, 0.004);
      }
    }
    return c;
  },
  /** Wind over the edge: air with no pitch of its own, rising and falling in long gusts, with a breathy whistle at the top of each. */
  wind: () => {
    const c = new Clip(12, true);
    const gust = (u: number) => 0.35 + 0.35 * Math.sin(u * Math.PI * 2 * 2 - 1) ** 2 + 0.3 * Math.max(0, Math.sin(u * Math.PI * 2 * 3 + 0.5)) ** 3;
    c.rush(0, 12, () => 70, (u) => 380 + 520 * gust(u), 0.7, gust);
    c.rush(0, 12, (u) => 700 + 300 * gust(u), (u) => 1000 + 600 * gust(u), 0.05, (u) => gust(u) ** 3);
    return c;
  },
} satisfies Record<string, () => Clip>;

export type FoleyName = keyof typeof FOLEY;

/** How many versions there are of a sound. Those that go on and on need only one. */
const VERSIONS = 6;
const made = new Map<FoleyName, Float32Array[]>();
export const versions = (name: FoleyName): number => (['stream', 'patter', 'falls', 'wind'].includes(name) ? 1 : VERSIONS);
/** The sounds made ahead so far, with how long each took: the performance report names those made in a long frame. */
export const madeAheadLog: Array<{ name: string; ms: number; at: number }> = [];

/**
 * Make every version of every sound ahead, so that none is made in the middle of play: made the first time it was
 * played, the first steps after the title stalled 1.5 s on a Mac (docs/loading.md). Footsteps first. Resolves with the
 * milliseconds of work it took. (Not for the checks: the sounds use Math.random.)
 */
export async function makeAhead(): Promise<number> {
  const names = (Object.keys(FOLEY) as FoleyName[]).sort((a, b) => Number(/step/i.test(b)) - Number(/step/i.test(a)));
  // In a worker, so that none stops the game while it is made (foleyWorker.ts); here, one at a time, where a browser
  // will not have a worker.
  const inWorker = await new Promise<number | null>((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./foleyWorker.ts', import.meta.url), { type: 'module' });
    } catch {
      resolve(null);
      return;
    }
    let busy = 0;
    worker.onerror = () => {
      worker.terminate();
      resolve(null);
    };
    worker.onmessage = (e: MessageEvent<{ done?: true; name: FoleyName; v: number; data: Float32Array; ms: number }>) => {
      if (e.data.done) {
        worker.terminate();
        resolve(busy);
        return;
      }
      const { name, v, data, ms } = e.data;
      let list = made.get(name);
      if (!list) made.set(name, (list = []));
      list[v] ??= data;
      busy += ms;
      // (`at` -1: made away from the game's thread, so never the cause of a long frame.)
      madeAheadLog.push({ name: `${name} ${v} (worker)`, ms, at: -1 });
    };
    worker.postMessage({ names });
  });
  if (inWorker !== null) return inWorker;
  let busy = 0;
  for (const name of names) {
    for (let v = 0; v < versions(name); v++) {
      if (made.get(name)?.[v]) continue;
      const from = performance.now();
      foley(name, v);
      const ms = performance.now() - from;
      madeAheadLog.push({ name: `${name} ${v}`, ms: Math.round(ms), at: Math.round(from) });
      busy += ms;
      await new Promise((r) => setTimeout(r, 16));
    }
  }
  return Math.round(busy);
}

/** One version of a sound, made the first time it is asked for. */
export function foley(name: FoleyName, version: number): Float32Array {
  let list = made.get(name);
  if (!list) made.set(name, (list = []));
  return (list[version] ??= FOLEY[name]().done());
}
