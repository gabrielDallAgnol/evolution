import { foley, RATE, versions, type FoleyName } from './foley';

/**
 * Lightweight procedural Web Audio foley engine for the hero.
 * Produces surface-aware footsteps, tool draw/stow clicks, weighted swing whooshes,
 * chop/mine/hammer impacts, shield clanks, roll cloth whooshes and pickup chimes with
 * zero external audio assets required (until real `.ogg` files replace them in step 6).
 */

export type SurfaceKind = 'grass' | 'path' | 'stone' | 'wood';

/**
 * How loud a sound that goes on and on is just now, 0.55..1: it swells and settles over tens of seconds,
 * each in its own time, so that nothing holds one level for long. (15 December 2026: the steady sounds were
 * tiring to listen to.)
 */
const swell = (t: number, own: number): number => 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 0.21 + own * 1.7)) * (0.5 + 0.5 * Math.sin(t * 0.083 + own * 2.9));

export class HeroAudio {
  private ctx: BaseAudioContext | null = null;
  /** Where every sound goes. */
  private out: AudioNode | null = null;
  /** Seconds from now that the next sounds begin. Only the sound lab sets it, to lay a whole run of them out at once. */
  later = 0;

  private noiseBuf: AudioBuffer | null = null;
  private muted = false;

  get isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  /** The sound's state, for the performance report: none, suspended, running, interrupted, closed. */
  state(): string {
    return this.ctx ? (this.ctx as AudioContext).state : 'none';
  }

  /** Lazily initialize / resume Web Audio on first user interaction. */
  unlock(): void {
    if (this.muted || typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.useContext(new AC());
    }
    if (this.ctx instanceof AudioContext && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  /** Play into this: the speakers, or a recording (see soundLab.ts). */
  useContext(ctx: BaseAudioContext): void {
    this.ctx = ctx;
    this.noiseBuf = this.makeNoiseBuffer(ctx);
    this.out = ctx.destination;
  }

  private ready(): BaseAudioContext | null {
    if (this.muted || !this.ctx || (this.ctx.state !== 'running' && !(this.ctx instanceof OfflineAudioContext))) return null;
    return this.ctx;
  }

  private makeNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
    // (Long enough that rain, which plays it over and over, is not heard to repeat.)
    const length = ctx.sampleRate * 6;
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  private readonly clips = new Map<string, AudioBuffer>();
  private readonly lastVersion = new Map<FoleyName, number>();

  private clip(name: FoleyName, version: number): AudioBuffer {
    const key = `${name} ${version}`;
    let buffer = this.clips.get(key);
    if (!buffer) {
      const x = foley(name, version);
      buffer = this.ctx!.createBuffer(1, x.length, RATE);
      buffer.copyToChannel(x as Float32Array<ArrayBuffer>, 0);
      this.clips.set(key, buffer);
    }
    return buffer;
  }

  /** Play one of the sounds of foley.ts: another version than last time, a little higher or lower, louder or softer. */
  private play(name: FoleyName, gain: number, rate = 1): void {
    const ctx = this.ready();
    if (!ctx || gain < 0.002) return;
    const version = ((this.lastVersion.get(name) ?? Math.floor(Math.random() * 6)) + 1 + Math.floor(Math.random() * (versions(name) - 1))) % versions(name);
    this.lastVersion.set(name, version);
    const src = ctx.createBufferSource();
    src.buffer = this.clip(name, version);
    src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    const amp = ctx.createGain();
    amp.gain.value = gain * (0.85 + Math.random() * 0.3);
    src.connect(amp).connect(this.out!);
    src.start(ctx.currentTime + this.later);
  }

  private playNoise(opts: {
    duration: number;
    gain: number;
    filterType: BiquadFilterType;
    freqStart: number;
    freqEnd?: number;
    q?: number;
    attack?: number;
  }): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuf) return;
    const t = ctx.currentTime + this.later;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.Q.value = opts.q ?? 1.2;
    filter.frequency.setValueAtTime(opts.freqStart, t);
    if (opts.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), t + opts.duration);
    }

    const amp = ctx.createGain();
    const atk = opts.attack ?? 0.008;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(opts.gain, t + atk);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + opts.duration);

    src.connect(filter).connect(amp).connect(this.out!);
    src.start(t, Math.random() * 5);
    src.stop(t + opts.duration + 0.02);
  }

  private playTone(opts: {
    type: OscillatorType;
    freqStart: number;
    freqEnd: number;
    duration: number;
    gain: number;
    attack?: number;
  }): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + this.later;
    const osc = ctx.createOscillator();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), t + opts.duration);

    const amp = ctx.createGain();
    const atk = opts.attack ?? 0.005;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(opts.gain, t + atk);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + opts.duration);

    osc.connect(amp).connect(this.out!);
    osc.start(t);
    osc.stop(t + opts.duration + 0.02);
  }

  footstep(surface: SurfaceKind, speed01: number): void {
    const name = ({ grass: 'stepGrass', path: 'stepPath', wood: 'stepWood', stone: 'stepStone' } as const)[surface];
    // (Far under the birds: the owner stood still to hear them over their own feet. 15 December 2026.)
    this.play(name, (surface === 'grass' ? 0.013 : 0.014) + (surface === 'grass' ? 0.012 : 0.012) * speed01);
  }

  /** Feet digging in to stop. */
  skid(surface: SurfaceKind): void {
    this.play('skid', surface === 'stone' ? 0.045 : 0.035);
  }

  swing(tool: string | null, comboStep = 0): void {
    // (The last of three is the heaviest.)
    this.play(tool ? 'swingTool' : 'swingHand', tool ? 0.06 : 0.032, comboStep === 2 ? 0.86 : 1 + comboStep * 0.06);
  }

  /** Breath let go with a blow; `strain` is 0..1. */
  effort(strain: number): void {
    const jitter = 0.9 + Math.random() * 0.2;
    this.playNoise({ duration: 0.16 + 0.08 * strain, gain: 0.03 + 0.03 * strain, filterType: 'bandpass', freqStart: 980 * jitter, freqEnd: 520 * jitter, q: 2.2, attack: 0.03 });
    this.playNoise({ duration: 0.13, gain: 0.018 + 0.02 * strain, filterType: 'bandpass', freqStart: 2300 * jitter, freqEnd: 1500, q: 3, attack: 0.02 });
  }

  /** A trunk giving way. */
  woodCrack(): void {
    this.play('crack', 0.17);
  }

  /** A tree coming down on the ground. */
  treeFall(): void {
    this.playTone({ type: 'sine', freqStart: 92, freqEnd: 34, duration: 0.5, gain: 0.3 });
    this.playNoise({ duration: 0.55, gain: 0.16, filterType: 'lowpass', freqStart: 900, freqEnd: 180, q: 0.8 });
    this.playNoise({ duration: 0.9, gain: 0.05, filterType: 'highpass', freqStart: 2600, freqEnd: 1500, q: 0.7, attack: 0.05 });
  }

  impact(tool: string | null): void {
    if (tool === 'axe') this.play('axeWood', 0.34);
    else if (tool === 'fist' || tool === null) this.play('fistWood', 0.18);
    else if (tool === 'pick') this.play('pick', 0.14);
    else if (tool === 'hammer') this.play('hammerWood', 0.16);
    else this.play('axeWood', 0.3, 1.25);
  }

  toolEquip(tool: string | null, drawing: boolean): void {
    const jitter = 0.94 + Math.random() * 0.12;
    if (tool === 'sword') {
      // Crisp metallic draw/sheathe ring
      this.playTone({
        type: 'sine',
        freqStart: (drawing ? 1120 : 1480) * jitter,
        freqEnd: (drawing ? 1680 : 960) * jitter,
        duration: 0.16,
        gain: 0.055,
        attack: 0.015,
      });
      this.playNoise({ duration: 0.12, gain: 0.06, filterType: 'highpass', freqStart: 2400, q: 2.2 });
    } else {
      // Leather & wood slide
      this.playNoise({
        duration: 0.11,
        gain: 0.065,
        filterType: 'bandpass',
        freqStart: (drawing ? 680 : 920) * jitter,
        freqEnd: (drawing ? 980 : 540) * jitter,
        q: 1.6,
      });
      this.playTone({ type: 'triangle', freqStart: 165 * jitter, freqEnd: 110, duration: 0.07, gain: 0.045 });
    }
  }

  roll(): void {
    this.play('roll', 0.12);
  }

  blockRaise(): void {
    this.playTone({ type: 'triangle', freqStart: 220, freqEnd: 140, duration: 0.08, gain: 0.065 });
    this.playNoise({ duration: 0.07, gain: 0.05, filterType: 'bandpass', freqStart: 750, q: 1.5 });
  }

  pickup(): void {
    this.playTone({ type: 'sine', freqStart: 520, freqEnd: 780, duration: 0.12, gain: 0.07, attack: 0.006 });
  }

  liftOrDrop(lift: boolean): void {
    this.playTone({
      type: 'triangle',
      freqStart: lift ? 110 : 145,
      freqEnd: lift ? 150 : 62,
      duration: 0.12,
      gain: 0.1,
    });
    this.playNoise({ duration: 0.09, gain: 0.06, filterType: 'lowpass', freqStart: 520 });
  }

  /**
   * The gift of size making a thing bigger (docs/size-gift.md): a soft swell, a note sliding up an octave with a breath
   * of air opening under it, and a small ring where it arrives. `near` 0..1: how close he is to it.
   */
  sizeGrow(near = 1): void {
    if (near < 0.02) return;
    const j = 0.96 + Math.random() * 0.08;
    this.playTone({ type: 'sine', freqStart: 196 * j, freqEnd: 392 * j, duration: 0.3, gain: 0.075 * near, attack: 0.05 });
    this.playTone({ type: 'triangle', freqStart: 294 * j, freqEnd: 588 * j, duration: 0.26, gain: 0.03 * near, attack: 0.07 });
    this.playNoise({ duration: 0.28, gain: 0.035 * near, filterType: 'bandpass', freqStart: 420, freqEnd: 1500, q: 0.9, attack: 0.09 });
    this.later += 0.2;
    this.playTone({ type: 'sine', freqStart: 784 * j, freqEnd: 760 * j, duration: 0.22, gain: 0.04 * near, attack: 0.008 });
    this.later -= 0.2;
  }

  /** The gift making a thing smaller: the same note sliding down and closing, quicker, with a small high pip at its end. */
  sizeShrink(near = 1): void {
    if (near < 0.02) return;
    const j = 0.96 + Math.random() * 0.08;
    this.playTone({ type: 'sine', freqStart: 523 * j, freqEnd: 262 * j, duration: 0.22, gain: 0.07 * near, attack: 0.012 });
    this.playNoise({ duration: 0.2, gain: 0.03 * near, filterType: 'bandpass', freqStart: 1700, freqEnd: 500, q: 0.9, attack: 0.02 });
    this.later += 0.16;
    this.playTone({ type: 'sine', freqStart: 1175 * j, freqEnd: 1320 * j, duration: 0.09, gain: 0.035 * near, attack: 0.004 });
    this.later -= 0.16;
  }

  /** A changed thing snapping back to its size (its hold ran out, or it was past his reach): a short twang, a band let go. */
  sizeSnap(near = 1): void {
    if (near < 0.02) return;
    const j = 0.94 + Math.random() * 0.12;
    this.playTone({ type: 'triangle', freqStart: 660 * j, freqEnd: 247 * j, duration: 0.16, gain: 0.075 * near, attack: 0.003 });
    this.playTone({ type: 'sine', freqStart: 330 * j, freqEnd: 311 * j, duration: 0.24, gain: 0.035 * near, attack: 0.004 });
    this.playNoise({ duration: 0.05, gain: 0.05 * near, filterType: 'bandpass', freqStart: 2400, q: 1.4, attack: 0.002 });
  }

  /** The gift refusing: a dull low buzz that goes nowhere. */
  sizeRefuse(near = 1): void {
    if (near < 0.02) return;
    this.playTone({ type: 'sawtooth', freqStart: 116, freqEnd: 98, duration: 0.2, gain: 0.04 * near, attack: 0.01 });
    this.playTone({ type: 'triangle', freqStart: 174, freqEnd: 147, duration: 0.2, gain: 0.05 * near, attack: 0.01 });
    this.playNoise({ duration: 0.12, gain: 0.03 * near, filterType: 'lowpass', freqStart: 600 });
  }

  hit(): void {
    this.play('blow', 0.36, 0.88);
    this.effort(1);
  }

  /** A slime letting go of the ground. */
  slimeHop(near: number): void {
    if (near < 0.02) return;
    const jitter = 0.9 + Math.random() * 0.2;
    this.playTone({ type: 'sine', freqStart: 190 * jitter, freqEnd: 420 * jitter, duration: 0.13, gain: 0.06 * near, attack: 0.02 });
  }

  /** A slime coming down: a wet, soft slap. */
  slimeLand(weight: number): void {
    if (weight < 0.02) return;
    const jitter = 0.9 + Math.random() * 0.2;
    this.playTone({ type: 'sine', freqStart: 240 * jitter, freqEnd: 80, duration: 0.12, gain: 0.11 * weight });
    this.playNoise({ duration: 0.09, gain: 0.09 * weight, filterType: 'bandpass', freqStart: 620 * jitter, freqEnd: 240, q: 2.4 });
  }

  slimeHurt(): void {
    this.play('blowWet', 0.16);
  }

  /** Paws on grass. */
  rabbitLand(weight: number): void {
    if (weight < 0.02) return;
    const jitter = 0.9 + Math.random() * 0.2;
    this.playNoise({ duration: 0.06, gain: 0.07 * weight, filterType: 'bandpass', freqStart: 900 * jitter, freqEnd: 420, q: 1 });
    this.playTone({ type: 'sine', freqStart: 120 * jitter, freqEnd: 60, duration: 0.05, gain: 0.06 * weight });
  }

  /** A hind foot stamped on the ground. */
  rabbitThump(near: number): void {
    if (near < 0.02) return;
    this.playTone({ type: 'sine', freqStart: 130, freqEnd: 46, duration: 0.13, gain: 0.22 * near });
    this.playNoise({ duration: 0.05, gain: 0.08 * near, filterType: 'lowpass', freqStart: 500 });
  }

  rabbitHurt(): void {
    this.play('blow', 0.28, 1.25);
    const jitter = 0.94 + Math.random() * 0.12;
    this.playTone({ type: 'triangle', freqStart: 1150 * jitter, freqEnd: 820, duration: 0.13, gain: 0.03, attack: 0.02 });
  }

  /** A hoof, with a good deal of weight on it. */
  boarStep(weight: number): void {
    if (weight < 0.02) return;
    const jitter = 0.88 + Math.random() * 0.24;
    this.playTone({ type: 'sine', freqStart: 105 * jitter, freqEnd: 44, duration: 0.09, gain: 0.17 * weight });
    this.playNoise({ duration: 0.06, gain: 0.08 * weight, filterType: 'bandpass', freqStart: 620 * jitter, freqEnd: 300, q: 0.9 });
  }

  /** A blast through the snout, with a grunt under it. */
  boarSnort(near: number): void {
    if (near < 0.02) return;
    const jitter = 0.92 + Math.random() * 0.16;
    this.playNoise({ duration: 0.3, gain: 0.2 * near, filterType: 'bandpass', freqStart: 820 * jitter, freqEnd: 360, q: 1.1, attack: 0.02 });
    this.playTone({ type: 'sawtooth', freqStart: 118 * jitter, freqEnd: 70, duration: 0.26, gain: 0.075 * near, attack: 0.03 });
  }

  boarHurt(): void {
    this.play('blow', 0.34, 0.9);
    this.boarSnort(0.45);
  }

  /** A fish at the surface: 0 a sip at it, 1 all of it coming down. */
  fishSurface(weight: number, near: number): void {
    if (near < 0.02) return;
    if (weight < 0.2) {
      const jitter = 0.9 + Math.random() * 0.2;
      this.playTone({ type: 'sine', freqStart: 380 * jitter, freqEnd: 900 * jitter, duration: 0.07, gain: 0.035 * near, attack: 0.012 });
    } else this.play('stepWater', 0.07 * weight * near, 1.2 - 0.25 * weight);
  }

  /** Small wings opened in a hurry: a flutter that dies away. */
  birdWings(near: number): void {
    if (near < 0.02) return;
    const before = this.later;
    for (let i = 0; i < 7; i++) {
      this.later = before + i * (0.05 + 0.002 * i);
      this.playNoise({ duration: 0.045, gain: 0.075 * near * (1 - i / 8), filterType: 'bandpass', freqStart: 1500 - 70 * i, freqEnd: 700, q: 0.8, attack: 0.012 });
    }
    this.later = before;
  }

  /** A song of a few short whistles. Each bird has its own, which it varies. */
  birdSong(near: number, who = 0): void {
    if (near < 0.02) return;
    const before = this.later;
    const own = 3100 + 260 * (who % 5);
    // (Up or down, how high, how long: a tune to each bird.)
    const tunes = [
      [[1, 1.25, 0.1], [1.2, 1, 0.09], [1.35, 1.5, 0.07], [1.35, 1.5, 0.07], [1.1, 0.85, 0.2]],
      [[1.3, 1.3, 0.14], [1.05, 1.1, 0.14], [1.3, 0.95, 0.24]],
      [[0.95, 1.2, 0.06], [0.95, 1.2, 0.06], [0.95, 1.2, 0.06], [1.4, 1.05, 0.22], [1.2, 1.3, 0.1]],
    ][who % 3];
    let at = 0;
    for (const [from, to, long] of tunes) {
      const lilt = 0.98 + Math.random() * 0.04;
      this.later = before + at;
      this.playTone({ type: 'sine', freqStart: own * from * lilt, freqEnd: own * to * lilt, duration: long, gain: 0.026 * near ** 1.5, attack: 0.015 });
      this.playTone({ type: 'sine', freqStart: own * from * lilt * 2, freqEnd: own * to * lilt * 2, duration: long * 0.7, gain: 0.004 * near ** 1.5, attack: 0.015 });
      at += long + 0.05 + Math.random() * 0.05;
    }
    this.later = before;
  }

  /** A tongue in the water: `size` 0 a bird's, 1 a boar's. */
  lap(near: number, size = 0.4): void {
    if (near < 0.02) return;
    const jitter = 0.88 + Math.random() * 0.24;
    this.playTone({ type: 'sine', freqStart: (620 - 330 * size) * jitter, freqEnd: (980 - 420 * size) * jitter, duration: 0.05 + 0.03 * size, gain: (0.03 + 0.03 * size) * near, attack: 0.01 });
    this.playNoise({ duration: 0.05, gain: 0.03 * near, filterType: 'bandpass', freqStart: 1500 * jitter, freqEnd: 700, q: 1.6 });
  }

  /** A fruit bitten off and chewed: a small crisp pull at the leaves, and two or three wet bites. */
  munch(near: number, size = 0.4): void {
    if (near < 0.02) return;
    const before = this.later;
    this.playNoise({ duration: 0.09, gain: 0.07 * near, filterType: 'highpass', freqStart: 2600, q: 0.6, attack: 0.02 });
    for (let i = 0; i < 3; i++) {
      this.later = before + 0.24 + i * 0.21 + Math.random() * 0.03;
      const jitter = 0.85 + Math.random() * 0.3;
      this.playNoise({ duration: 0.055, gain: (0.05 + 0.05 * size) * near * (1 - 0.2 * i), filterType: 'bandpass', freqStart: (1500 - 700 * size) * jitter, freqEnd: 420, q: 1.5, attack: 0.008 });
    }
    this.later = before;
  }

  /** A swallow. */
  gulp(near: number): void {
    if (near < 0.02) return;
    const jitter = 0.92 + Math.random() * 0.16;
    this.playTone({ type: 'sine', freqStart: 210 * jitter, freqEnd: 120, duration: 0.08, gain: 0.08 * near, attack: 0.015 });
    const before = this.later;
    this.later = before + 0.075;
    this.playTone({ type: 'sine', freqStart: 150 * jitter, freqEnd: 290 * jitter, duration: 0.07, gain: 0.06 * near, attack: 0.01 });
    this.later = before;
  }

  /** A foot going through water: `weight` 0..1, `deep` in metres. */
  splash(weight: number, deep: number): void {
    // (As quiet as the steps on dry ground: see `footstep`.)
    if (deep <= 0.02) this.play('squelch', 0.07 * weight);
    else if (deep > 0.35) this.play('wade', 0.013 + 0.009 * weight);
    else this.play('stepWater', 0.008 + 0.011 * weight, 1.08 - 0.5 * deep);
  }

  private around: { rain: GainNode; patter: GainNode; stream: GainNode } | null = null;

  /** The sounds that go on: rain (0..1), and running water `shore` metres away. Called every frame. */
  weather(rain: number, shore: number, inside = false): void {
    const ctx = this.ctx;
    if (!this.ready() || !ctx || !this.noiseBuf) return;
    if (!this.around) {
      const loop = (buffer: AudioBuffer, top = 20000) => {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = top;
        filter.Q.value = 0.3;
        const amp = ctx.createGain();
        amp.gain.value = 0;
        src.connect(filter).connect(amp).connect(this.out!);
        src.start();
        return amp;
      };
      // (The stream's top taken off as well: its bright drops, heard all the time, were the most tiring part.)
      this.around = { rain: loop(this.noiseBuf, 1300), patter: loop(this.clip('patter', 0)), stream: loop(this.clip('stream', 0), 1600) };
    }
    const t = ctx.currentTime;
    const on = this.muted ? 0 : 1;
    const near = Math.min(1, Math.max(0, 1 - shore / 15)) ** 2;
    this.around.rain.gain.setTargetAtTime(on * (inside ? 0.02 : 0.027) * rain * swell(t, 1), t, 0.3);
    this.around.patter.gain.setTargetAtTime(on * (inside ? 0.008 : 0.04) * rain * swell(t, 2), t, 0.3);
    this.around.stream.gain.setTargetAtTime(on * 0.026 * near * swell(t, 3), t, 0.3);
  }

  /** The church bell in the village, 650 m off: faint, its top taken off by the distance. `near` 0..1. */
  villageBell(near: number): void {
    const ctx = this.ready();
    if (!ctx || near < 0.02) return;
    const src = ctx.createBufferSource();
    src.buffer = this.clip('bell', 0);
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 1400;
    const amp = ctx.createGain();
    amp.gain.value = 0.022 * near;
    src.connect(tone).connect(amp).connect(this.out!);
    src.start(ctx.currentTime + this.later);
  }

  private high: { falls: GainNode; wind: GainNode; windTone: BiquadFilterNode } | null = null;

  /**
   * The sounds of the cliff, every frame: the falls `falls` metres away, heard over the edge, and the
   * wind, `open` 0 in the woods .. 1 at the edge, stronger in rain. See cliff.ts.
   */
  cliff(falls: number, open: number, rain = 0): void {
    const ctx = this.ctx;
    if (!this.ready() || !ctx) return;
    if (!this.high) {
      const loop = (name: FoleyName) => {
        const src = ctx.createBufferSource();
        src.buffer = this.clip(name, 0);
        src.loop = true;
        const tone = ctx.createBiquadFilter();
        tone.type = 'lowpass';
        tone.frequency.value = 20000;
        const amp = ctx.createGain();
        amp.gain.value = 0;
        src.connect(tone).connect(amp).connect(this.out!);
        src.start();
        return { amp, tone };
      };
      const [f, w] = [loop('falls'), loop('wind')];
      this.high = { falls: f.amp, wind: w.amp, windTone: w.tone };
    }
    const t = ctx.currentTime;
    const on = this.muted ? 0 : 1;
    // A big sound carries: heard faintly from the yard, and filling the ears at the lip.
    const near = Math.min(1, 12 / Math.max(12, falls)) ** 1.3;
    this.high.falls.gain.setTargetAtTime(on * 0.042 * near * swell(t, 4), t, 0.4);
    this.high.wind.gain.setTargetAtTime(on * (0.003 + 0.018 * open + 0.012 * rain) * swell(t, 5) ** 2, t, 0.8);
    // Among the trees the wind is only heard high up in them: the top taken off.
    this.high.windTone.frequency.setTargetAtTime(500 + 2500 * open, t, 0.8);
  }
}
